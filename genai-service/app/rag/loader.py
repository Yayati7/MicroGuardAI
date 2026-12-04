"""Text extraction for the knowledge base: PDF (PyMuPDF), Markdown, AsciiDoc, plain text."""
from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path

SUPPORTED = {".pdf", ".md", ".markdown", ".adoc", ".txt"}


class UnsupportedDocument(ValueError):
    pass


@dataclass
class Section:
    heading: str
    text: str


def extract_pdf_bytes(data: bytes) -> list[Section]:
    import pymupdf  # PyMuPDF

    sections: list[Section] = []
    with pymupdf.open(stream=data, filetype="pdf") as doc:
        for i, page in enumerate(doc, start=1):
            t = page.get_text("text").strip()
            if t:
                sections.append(Section(f"page {i}", t))
    return sections


_ADOC_NOISE = re.compile(r"^(include::|ifdef::|ifndef::|endif::|:[\w-]+:.*$|\[\[.*\]\]\s*$|//(?!/)|\[source[^\]]*\]\s*$|\[\w+\]\s*$)")
_MD_FM = re.compile(r"^---\n.*?\n---\n", re.S)


def _strip_front_matter_and_noise(text: str, ext: str) -> str:
    if ext in {".md", ".markdown"}:
        text = _MD_FM.sub("", text, count=1)
        text = re.sub(r"\{\{[<%].*?[>%]\}\}", "", text, flags=re.S)  # hugo shortcodes (redis docs)
    if ext == ".adoc":
        text = "\n".join(l for l in text.splitlines() if not _ADOC_NOISE.match(l.strip()))
    return text


def split_sections(text: str, ext: str) -> list[Section]:
    """Heading-aware split. Markdown '#', AsciiDoc '=' headings; plain text -> one section."""
    text = _strip_front_matter_and_noise(text, ext)
    head = re.compile(r"^(#{1,6})\s+(.+?)\s*#*$") if ext in {".md", ".markdown"} else \
        re.compile(r"^(={1,6})\s+(.+?)\s*$") if ext == ".adoc" else None
    if head is None:
        return [Section("", text.strip())] if text.strip() else []

    sections: list[Section] = []
    stack: list[tuple[int, str]] = []
    buf: list[str] = []
    in_code = False
    cur = ""

    def flush():
        body = "\n".join(buf).strip()
        if body:
            sections.append(Section(cur, body))
        buf.clear()

    for line in text.splitlines():
        if line.strip().startswith(("```", "----")):
            in_code = not in_code
        m = None if in_code else head.match(line)
        if m:
            flush()
            level, title = len(m.group(1)), m.group(2).strip()
            while stack and stack[-1][0] >= level:
                stack.pop()
            stack.append((level, title))
            cur = " > ".join(t for _, t in stack)
        else:
            buf.append(line)
    flush()
    return sections


def load_file(path: Path) -> tuple[str, list[Section]]:
    """Returns (title, sections)."""
    ext = path.suffix.lower()
    if ext not in SUPPORTED:
        raise UnsupportedDocument(f"unsupported file type: {ext}")
    if ext == ".pdf":
        return path.stem.replace("_", " "), extract_pdf_bytes(path.read_bytes())
    text = path.read_text(encoding="utf8", errors="replace")
    sections = split_sections(text, ext)
    title = next((s.heading.split(" > ")[0] for s in sections if s.heading), path.stem.replace("_", " ").replace("-", " "))
    return title, sections
