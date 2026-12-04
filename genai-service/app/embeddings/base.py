from __future__ import annotations

from typing import Protocol


class EmbeddingError(RuntimeError):
    pass


class Embedder(Protocol):
    name: str

    def embed_documents(self, texts: list[str]) -> list[list[float]]: ...

    def embed_query(self, text: str) -> list[float]: ...
