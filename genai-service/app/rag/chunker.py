from __future__ import annotations

import hashlib

from langchain_text_splitters import RecursiveCharacterTextSplitter

from app.rag.loader import Section
from app.rag.models import Chunk
from app.utils.injection import neutralise


def chunk_sections(sections: list[Section], *, source: str, title: str, url: str, file: str,
                   chunk_size: int = 1200, chunk_overlap: int = 150) -> list[Chunk]:
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=chunk_size, chunk_overlap=chunk_overlap,
        separators=["\n\n", "\n", ". ", " ", ""],
    )
    chunks: list[Chunk] = []
    seen: set[str] = set()
    for sec in sections:
        for piece in splitter.split_text(sec.text):
            piece = piece.strip()
            if len(piece) < 40:
                continue
            clean, n = neutralise(piece)  # keep documents from carrying instructions into prompts
            cid = hashlib.sha1(f"{file}|{sec.heading}|{clean}".encode("utf8")).hexdigest()[:20]
            if cid in seen:  # identical repeated text in one document would collide on id
                continue
            seen.add(cid)
            chunks.append(Chunk(id=cid, text=clean, source=source, title=title, section=sec.heading,
                                url=url, file=file, extra={"injection_hits": n} if n else {}))
    return chunks
