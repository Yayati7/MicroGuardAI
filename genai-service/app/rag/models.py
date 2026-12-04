from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class Chunk:
    id: str
    text: str
    source: str          # e.g. "OWASP Cheat Sheet Series"
    title: str           # document title
    section: str = ""    # heading path
    url: str = ""
    file: str = ""
    extra: dict = field(default_factory=dict)

    def metadata(self) -> dict:
        return {"source": self.source, "title": self.title, "section": self.section, "url": self.url, "file": self.file}


@dataclass
class Hit:
    chunk: Chunk
    score: float  # 0..1, higher is more similar
