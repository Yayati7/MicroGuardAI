"""Builds the untrusted, redacted, fenced text blocks that go into prompts."""
from __future__ import annotations

import json

from app.rag.retriever import Evidence
from app.schemas.common import ArchitectureInfo, SourceFile, TechStack
from app.utils.injection import fence, neutralise
from app.utils.redaction import redact


def clean(text: str) -> tuple[str, int]:
    """redact secrets, then neutralise injection phrases"""
    t, n = neutralise(redact(text or ""))
    return t, n


def architecture_block(a: ArchitectureInfo, token: str) -> tuple[str, int]:
    raw = json.dumps({"name": a.name, "services": a.services, "database": a.database,
                      "communication": a.communication}, indent=2)
    t, n = clean(raw)
    return fence("ARCHITECTURE", t, token), n


def stack_block(ts: TechStack | None, token: str) -> str:
    if not ts:
        return ""
    d = {k: v for k, v in {"backendFramework": ts.backend_framework, "language": ts.language,
                           "frameworkVersion": ts.framework_version, "authMechanism": ts.auth_mechanism}.items() if v}
    if not d:
        return ""
    t, _ = clean(json.dumps(d, indent=2))
    return fence("STACK", t, token)


def files_block(files: list[SourceFile], token: str, per_file: int, total: int) -> tuple[str, int, list[str]]:
    parts, hits, warn, used = [], 0, [], 0
    for f in files:
        body, n = clean(f.content)
        hits += n
        if len(body) > per_file:
            body = body[:per_file] + "\n... [truncated for prompt size] ..."
            warn.append(f"{f.name} was truncated in the prompt")
        if used + len(body) > total:
            warn.append(f"{f.name} skipped (prompt budget)")
            continue
        used += len(body)
        parts.append(f"--- FILE: {f.name} ---\n{body}")
    return (fence("FILES", "\n\n".join(parts), token) if parts else ""), hits, warn


def evidence_block(evs: list[Evidence], token: str, per_passage: int = 1100) -> str:
    if not evs:
        return ""
    parts = []
    for e in evs:
        c = e.hit.chunk
        sec = f" | section: {c.section}" if c.section else ""
        parts.append(f"[{e.id}] source: {c.source} | doc: {c.title}{sec}\n{c.text[:per_passage]}")
    return fence("EVIDENCE", "\n\n".join(parts), token)


def map_citations(ids: list[str], evs: list[Evidence]) -> tuple[list, int]:
    """Only ids that were really retrieved become references; returns (references, dropped_count)."""
    by_id = {e.id: e for e in evs}
    refs, dropped, seen = [], 0, set()
    for i in ids:
        e = by_id.get(i)
        if e is None:
            dropped += 1
        elif i not in seen:
            seen.add(i)
            refs.append(e.to_reference())
    return refs, dropped
