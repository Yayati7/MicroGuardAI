"""Environment-based configuration. No secrets are hard-coded; MISTRAL_API_KEY comes from the environment."""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

_BASE = Path(__file__).resolve().parent.parent


def _bool(name: str, default: bool) -> bool:
    return os.getenv(name, str(default)).strip().lower() in {"1", "true", "yes", "on"}


@dataclass
class Settings:
    mistral_api_key: str = field(default_factory=lambda: os.getenv("MISTRAL_API_KEY", ""))
    mistral_base_url: str = field(default_factory=lambda: os.getenv("MISTRAL_BASE_URL", "https://api.mistral.ai/v1"))
    mistral_model: str = field(default_factory=lambda: os.getenv("MISTRAL_MODEL", "mistral-small-latest"))
    mistral_embed_model: str = field(default_factory=lambda: os.getenv("MISTRAL_EMBED_MODEL", "mistral-embed"))
    llm_timeout_seconds: float = field(default_factory=lambda: float(os.getenv("LLM_TIMEOUT_SECONDS", "90")))
    llm_max_retries: int = field(default_factory=lambda: int(os.getenv("LLM_MAX_RETRIES", "3")))
    # auto -> mistral when a key exists, else the offline hashing embedder
    embedding_provider: str = field(default_factory=lambda: os.getenv("EMBEDDING_PROVIDER", "auto").lower())
    chroma_path: str = field(default_factory=lambda: os.getenv("CHROMA_PATH", str(_BASE / "data" / "chroma")))
    kb_dir: str = field(default_factory=lambda: os.getenv("KB_DIR", str(_BASE / "knowledge_base")))
    auto_ingest: bool = field(default_factory=lambda: _bool("AUTO_INGEST", True))
    internal_token: str = field(default_factory=lambda: os.getenv("GENAI_INTERNAL_TOKEN", ""))
    top_k_per_query: int = field(default_factory=lambda: int(os.getenv("RAG_TOP_K", "4")))
    max_evidence: int = field(default_factory=lambda: int(os.getenv("RAG_MAX_EVIDENCE", "12")))
    chunk_size: int = 1200
    chunk_overlap: int = 150
    max_ingest_bytes: int = 10 * 1024 * 1024

    @property
    def resolved_embedding_provider(self) -> str:
        if self.embedding_provider in {"mistral", "hash"}:
            return self.embedding_provider
        return "mistral" if self.mistral_api_key else "hash"


_settings: Settings | None = None


def get_settings() -> Settings:
    global _settings
    if _settings is None:
        _settings = Settings()
    return _settings


def set_settings(s: Settings | None) -> None:
    """Test hook."""
    global _settings
    _settings = s
