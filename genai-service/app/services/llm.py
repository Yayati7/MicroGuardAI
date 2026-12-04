"""Mistral chat client (httpx). Timeouts, bounded retries with backoff, JSON mode."""
from __future__ import annotations

import logging
import time
from typing import Protocol

import httpx

from app.config import Settings

log = logging.getLogger("genai.llm")


class LLMError(RuntimeError):
    """Base class for LLM failures."""


class LLMNotConfigured(LLMError):
    pass


class LLMUnavailable(LLMError):
    """Timeouts, network errors, 429/5xx after all retries."""


class LLMClient(Protocol):
    model: str

    def complete_json(self, system: str, user: str, *, max_tokens: int = 4000, temperature: float = 0.2) -> str: ...


class MistralClient:
    def __init__(self, s: Settings, client: httpx.Client | None = None, sleep=time.sleep):
        self.model = s.mistral_model
        self._key = s.mistral_api_key
        self._url = s.mistral_base_url.rstrip("/") + "/chat/completions"
        self._retries = max(1, s.llm_max_retries)
        self._client = client or httpx.Client(timeout=httpx.Timeout(s.llm_timeout_seconds, connect=10))
        self._sleep = sleep

    def complete_json(self, system: str, user: str, *, max_tokens: int = 4000, temperature: float = 0.2) -> str:
        if not self._key:
            raise LLMNotConfigured("MISTRAL_API_KEY is not configured")
        body = {
            "model": self.model, "temperature": temperature, "max_tokens": max_tokens,
            "response_format": {"type": "json_object"},
            "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
        }
        last: Exception | None = None
        for attempt in range(self._retries):
            try:
                r = self._client.post(self._url, json=body, headers={"Authorization": f"Bearer {self._key}"})
                if r.status_code in (429, 500, 502, 503, 504):
                    raise LLMUnavailable(f"Mistral returned HTTP {r.status_code}")
                if r.status_code in (401, 403):
                    raise LLMNotConfigured("Mistral rejected the API key")
                r.raise_for_status()
                return r.json()["choices"][0]["message"]["content"]
            except LLMNotConfigured:
                raise
            except (httpx.TimeoutException, httpx.TransportError, LLMUnavailable) as e:
                last = e
                log.warning("LLM attempt %s/%s failed: %s", attempt + 1, self._retries, type(e).__name__)
                if attempt + 1 < self._retries:
                    self._sleep(min(8.0, 1.0 * (2 ** attempt)))
            except (httpx.HTTPStatusError, KeyError, IndexError, ValueError) as e:
                raise LLMUnavailable(f"unexpected LLM response: {type(e).__name__}") from e
        raise LLMUnavailable(f"LLM unavailable after {self._retries} attempts: {last}")


class LLMOutputError(LLMError):
    """The model answered, but not with valid, schema-conforming JSON (even after one repair attempt)."""
