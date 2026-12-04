from __future__ import annotations

import time

import httpx

from app.embeddings.base import EmbeddingError


class MistralEmbedder:
    name = "mistral"

    def __init__(self, api_key: str, base_url: str, model: str, timeout: float = 60, batch: int = 32,
                 client: httpx.Client | None = None):
        if not api_key:
            raise EmbeddingError("MISTRAL_API_KEY is not set")
        self.model, self.batch = model, batch
        self._url = base_url.rstrip("/") + "/embeddings"
        self._headers = {"Authorization": f"Bearer {api_key}"}
        self._client = client or httpx.Client(timeout=timeout)

    def _call(self, inputs: list[str]) -> list[list[float]]:
        last: Exception | None = None
        for attempt in range(3):
            try:
                r = self._client.post(self._url, headers=self._headers, json={"model": self.model, "input": inputs})
                if r.status_code in (429, 500, 502, 503, 504):
                    raise EmbeddingError(f"embedding API status {r.status_code}")
                r.raise_for_status()
                data = sorted(r.json()["data"], key=lambda d: d["index"])
                return [d["embedding"] for d in data]
            except (httpx.HTTPError, EmbeddingError, KeyError, ValueError) as e:
                last = e
                time.sleep(0.5 * (2 ** attempt))
        raise EmbeddingError(f"embedding request failed: {last}")

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        out: list[list[float]] = []
        for i in range(0, len(texts), self.batch):
            out.extend(self._call(texts[i:i + self.batch]))
        return out

    def embed_query(self, text: str) -> list[float]:
        return self._call([text])[0]
