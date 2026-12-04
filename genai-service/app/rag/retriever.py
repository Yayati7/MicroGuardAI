"""Multi-query retrieval with merge/dedupe and stable evidence ids (E1..En)."""
from __future__ import annotations

import logging
from dataclasses import dataclass

from app.embeddings.base import Embedder
from app.rag.models import Hit
from app.rag.vector_store import VectorStore
from app.schemas.common import Reference

log = logging.getLogger("genai.retriever")


@dataclass
class Evidence:
    id: str  # "E1"
    hit: Hit

    def to_reference(self, excerpt_chars: int = 280) -> Reference:
        c = self.hit.chunk
        ex = " ".join(c.text.split())[:excerpt_chars]
        return Reference(evidence_id=self.id, chunk_id=c.id, source=c.source, title=c.title, section=c.section,
                         url=c.url, excerpt=ex, score=round(self.hit.score, 3))


class Retriever:
    def __init__(self, store: VectorStore, embedder: Embedder):
        self.store, self.embedder = store, embedder

    def search(self, query: str, k: int = 5) -> list[Hit]:
        return self.store.query(self.embedder.embed_query(query), k)

    def retrieve(self, queries: list[str], per_query: int = 4, max_total: int = 12) -> list[Evidence]:
        best: dict[str, Hit] = {}
        for q in queries:
            if not q.strip():
                continue
            for h in self.search(q, per_query):
                cur = best.get(h.chunk.id)
                if cur is None or h.score > cur.score:
                    best[h.chunk.id] = h
        ranked = sorted(best.values(), key=lambda h: h.score, reverse=True)[:max_total]
        return [Evidence(f"E{i}", h) for i, h in enumerate(ranked, start=1)]
