"""Robust extraction of a JSON object from LLM output."""
from __future__ import annotations

import json
import re

_FENCE = re.compile(r"^```(?:json)?\s*|\s*```$", re.I)


class JsonExtractionError(ValueError):
    pass


def extract_json(raw: str) -> dict:
    if raw is None:
        raise JsonExtractionError("empty response")
    text = _FENCE.sub("", raw.strip()).strip()
    try:
        val = json.loads(text)
        if isinstance(val, dict):
            return val
    except json.JSONDecodeError:
        pass
    # fall back: first balanced {...} block (string-aware)
    start = text.find("{")
    while start != -1:
        depth, in_str, esc = 0, False, False
        for i in range(start, len(text)):
            c = text[i]
            if in_str:
                if esc:
                    esc = False
                elif c == "\\":
                    esc = True
                elif c == '"':
                    in_str = False
                continue
            if c == '"':
                in_str = True
            elif c == "{":
                depth += 1
            elif c == "}":
                depth -= 1
                if depth == 0:
                    try:
                        val = json.loads(text[start:i + 1])
                        if isinstance(val, dict):
                            return val
                    except json.JSONDecodeError:
                        pass
                    break
        start = text.find("{", start + 1)
    raise JsonExtractionError("no valid JSON object found in model output")
