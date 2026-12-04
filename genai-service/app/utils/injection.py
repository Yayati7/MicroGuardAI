"""Prompt-injection hygiene for untrusted text (retrieved docs, uploaded code, user fields).

Two layers: (1) neutralise well-known injection phrases, (2) wrap the text in a randomly
labelled fence so the model can be told that everything inside is DATA, not instructions.
Neither layer is a guarantee — the output is additionally schema-validated and citations are re-mapped.
"""
from __future__ import annotations

import re
import secrets

_PATTERNS = [
    r"ignore (all |any )?(the )?(previous|prior|above|earlier) (instructions|prompts?|messages?)",
    r"disregard (all |any )?(the )?(previous|prior|above|earlier) (instructions|prompts?)",
    r"forget (all |everything|your) (previous |prior )?(instructions|rules)",
    r"you are now (a|an|in) ",
    r"new (system )?instructions?:",
    r"(reveal|print|show|leak) (your |the )?(system )?(prompt|instructions|api[ _-]?key)",
    r"<\s*/?\s*(system|assistant)\s*>",
    r"\[\s*(system|inst)\s*\]",
]
_RE = re.compile("|".join(f"(?:{p})" for p in _PATTERNS), re.I)
NEUTRALISED = "[removed: possible prompt-injection text]"


def neutralise(text: str) -> tuple[str, int]:
    """Returns (clean_text, number_of_replacements)."""
    if not text:
        return text, 0
    clean, n = _RE.subn(NEUTRALISED, text)
    return clean, n


def new_fence() -> str:
    return secrets.token_hex(6)


def fence(label: str, text: str, token: str) -> str:
    """Wrap untrusted text. Any attempt to forge the fence inside the text is broken up."""
    safe = text.replace("<<<", "< < <").replace(">>>", "> > >")
    return f"<<<UNTRUSTED {label} {token}>>>\n{safe}\n<<<END {label} {token}>>>"
