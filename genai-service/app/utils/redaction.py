"""Secret redaction applied before ANY text is placed in an LLM prompt (mirrors the Java redactor)."""
from __future__ import annotations

import re

MASK = "***REDACTED***"

_PRIVATE_KEY = re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----.*?-----END [A-Z ]*PRIVATE KEY-----", re.S)
_KEY_VALUE = re.compile(
    r"(?i)((?:[\w.\-]*(?:password|passwd|pwd|secret|token|api[_.\-]?key|apikey|access[_.\-]?key|private[_.\-]?key|credentials?)[\w.\-]*)\"?\s*[:=]\s*)"
    r"(\"[^\"\r\n]*\"|'[^'\r\n]*'|[^\s\"',;]+)"
)
_BEARER = re.compile(r"(?i)(bearer\s+)[A-Za-z0-9\-._~+/]{12,}=*")
_URL_CREDS = re.compile(r"(?i)([a-z][a-z0-9+.\-]*://[^/\s:@]+:)[^@\s/]+(@)")
_AWS = re.compile(r"\bAKIA[0-9A-Z]{16}\b")
_JWT = re.compile(r"\beyJ[A-Za-z0-9_\-]{8,}\.[A-Za-z0-9_\-]{8,}\.[A-Za-z0-9_\-]{8,}\b")


def _kv(m: re.Match) -> str:
    v = m.group(2)
    if v.startswith("${") or v.startswith('"${') or MASK in v:
        return m.group(0)  # property placeholder, not a secret
    quote = '"' if v.startswith('"') else "'" if v.startswith("'") else ""
    return f"{m.group(1)}{quote}{MASK}{quote}"


def redact(text: str) -> str:
    if not text:
        return text
    out = _PRIVATE_KEY.sub(MASK, text)
    out = _KEY_VALUE.sub(_kv, out)
    out = _BEARER.sub(lambda m: m.group(1) + MASK, out)
    out = _URL_CREDS.sub(lambda m: m.group(1) + MASK + m.group(2), out)
    out = _AWS.sub(MASK, out)
    out = _JWT.sub(MASK, out)
    return out
