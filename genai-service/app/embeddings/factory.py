from __future__ import annotations

from app.config import Settings
from app.embeddings.base import Embedder
from app.embeddings.hashing import HashingEmbedder
from app.embeddings.mistral import MistralEmbedder


def build_embedder(s: Settings) -> Embedder:
    if s.resolved_embedding_provider == "mistral":
        return MistralEmbedder(s.mistral_api_key, s.mistral_base_url, s.mistral_embed_model)
    return HashingEmbedder()
