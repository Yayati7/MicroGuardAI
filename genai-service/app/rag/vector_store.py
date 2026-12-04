"""Vector-store abstraction. ChromaDB is the only implementation (FAISS could be added behind this interface)."""
from __future__ import annotations

from typing import Protocol

from app.rag.models import Chunk, Hit


class VectorStoreError(RuntimeError):
    pass


class VectorStore(Protocol):
    def existing_ids(self, ids: list[str]) -> set[str]: ...
    def add(self, chunks: list[Chunk], embeddings: list[list[float]]) -> None: ...
    def query(self, embedding: list[float], k: int) -> list[Hit]: ...
    def count(self) -> int: ...


class ChromaStore:
    def __init__(self, path: str, provider: str, client=None):
        try:
            import chromadb

            self._client = client or chromadb.PersistentClient(path=path)
            # provider is part of the name so embeddings of different dimensions are never mixed
            self._col = self._client.get_or_create_collection(
                name=f"microguard_kb_{provider}", metadata={"hnsw:space": "cosine"})
        except Exception as e:  # pragma: no cover - environment dependent
            raise VectorStoreError(f"vector store unavailable: {e}") from e

    def existing_ids(self, ids: list[str]) -> set[str]:
        found: set[str] = set()
        for i in range(0, len(ids), 500):
            found.update(self._col.get(ids=ids[i:i + 500], include=[])["ids"])
        return found

    def add(self, chunks: list[Chunk], embeddings: list[list[float]]) -> None:
        for i in range(0, len(chunks), 128):
            part = chunks[i:i + 128]
            self._col.upsert(ids=[c.id for c in part], documents=[c.text for c in part],
                             metadatas=[c.metadata() for c in part], embeddings=embeddings[i:i + 128])

    def query(self, embedding: list[float], k: int) -> list[Hit]:
        n = self._col.count()
        if n == 0:
            return []
        res = self._col.query(query_embeddings=[embedding], n_results=min(k, n))
        hits: list[Hit] = []
        for cid, doc, meta, dist in zip(res["ids"][0], res["documents"][0], res["metadatas"][0], res["distances"][0]):
            c = Chunk(id=cid, text=doc, source=meta.get("source", ""), title=meta.get("title", ""),
                      section=meta.get("section", ""), url=meta.get("url", ""), file=meta.get("file", ""))
            hits.append(Hit(c, max(0.0, min(1.0, 1.0 - float(dist)))))
        return hits

    def count(self) -> int:
        return self._col.count()
