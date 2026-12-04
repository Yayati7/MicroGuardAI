"""Knowledge-base ingestion: extract -> clean -> chunk -> embed -> persist (idempotent by chunk id)."""
from __future__ import annotations

import json
import logging
import time
from dataclasses import dataclass
from pathlib import Path

from app.embeddings.base import Embedder
from app.rag.chunker import chunk_sections
from app.rag.loader import SUPPORTED, Section, extract_pdf_bytes, load_file, split_sections
from app.rag.vector_store import VectorStore

log = logging.getLogger("genai.ingest")


@dataclass
class IngestReport:
    files: int = 0
    chunks_total: int = 0
    chunks_added: int = 0
    seconds: float = 0.0
    skipped: list[str] = None  # type: ignore

    def __post_init__(self):
        self.skipped = self.skipped or []


def _manifest(kb_dir: Path) -> dict:
    p = kb_dir / "sources.json"
    return json.loads(p.read_text(encoding="utf8")) if p.exists() else {}


def _store_chunks(store: VectorStore, embedder: Embedder, chunks) -> int:
    if not chunks:
        return 0
    have = store.existing_ids([c.id for c in chunks])
    new = [c for c in chunks if c.id not in have]
    if new:
        store.add(new, embedder.embed_documents([c.text for c in new]))
    return len(new)


def ingest_directory(kb_dir: str | Path, store: VectorStore, embedder: Embedder,
                     chunk_size: int = 1200, chunk_overlap: int = 150) -> IngestReport:
    kb = Path(kb_dir)
    t0 = time.time()
    rep = IngestReport()
    manifest = _manifest(kb)
    for path in sorted(kb.rglob("*")):
        if not path.is_file() or path.suffix.lower() not in SUPPORTED:
            continue
        rel = path.relative_to(kb).as_posix()
        meta = manifest.get(rel, {})
        try:
            title, sections = load_file(path)
            chunks = chunk_sections(
                sections, source=meta.get("source", path.parent.name), title=meta.get("title", title),
                url=meta.get("url", ""), file=rel, chunk_size=chunk_size, chunk_overlap=chunk_overlap)
            rep.chunks_added += _store_chunks(store, embedder, chunks)
            rep.chunks_total += len(chunks)
            rep.files += 1
        except Exception as e:
            log.warning("skipping %s: %s", rel, e)
            rep.skipped.append(f"{rel}: {e}")
    rep.seconds = round(time.time() - t0, 2)
    log.info("ingested %s files, %s chunks (%s new) in %ss", rep.files, rep.chunks_total, rep.chunks_added, rep.seconds)
    return rep


def ingest_bytes(filename: str, data: bytes, *, source: str, url: str, store: VectorStore, embedder: Embedder,
                 chunk_size: int = 1200, chunk_overlap: int = 150) -> IngestReport:
    """Ingest a single uploaded document (PDF / md / adoc / txt)."""
    t0 = time.time()
    ext = Path(filename).suffix.lower()
    if ext not in SUPPORTED:
        raise ValueError(f"unsupported file type: {ext or '(none)'}")
    if ext == ".pdf":
        if not data.startswith(b"%PDF"):
            raise ValueError("file does not look like a PDF")
        sections: list[Section] = extract_pdf_bytes(data)
    else:
        sections = split_sections(data.decode("utf8", errors="replace"), ext)
    title = Path(filename).stem.replace("_", " ").replace("-", " ")
    chunks = chunk_sections(sections, source=source, title=title, url=url, file=f"uploaded/{Path(filename).name}",
                            chunk_size=chunk_size, chunk_overlap=chunk_overlap)
    added = _store_chunks(store, embedder, chunks)
    return IngestReport(files=1, chunks_total=len(chunks), chunks_added=added, seconds=round(time.time() - t0, 2))
