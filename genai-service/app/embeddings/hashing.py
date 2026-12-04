"""Deterministic, offline feature-hashing embedder (unigrams + bigrams, signed hashing, L2-normalised).

Purely lexical: it is the fallback/test embedder, not a semantic model. Used when no Mistral key exists.
"""
from __future__ import annotations

import math
import re
import zlib

_TOKEN = re.compile(r"[a-z0-9_]{2,}")
_STOP = {"the", "and", "for", "that", "with", "this", "are", "was", "you", "not", "can", "will", "from", "has",
         "have", "should", "such", "may", "its", "which", "also", "any", "all", "use", "used", "using"}


class HashingEmbedder:
    name = "hash"

    def __init__(self, dim: int = 768):
        self.dim = dim

    def _vec(self, text: str) -> list[float]:
        toks = [t for t in _TOKEN.findall(text.lower()) if t not in _STOP]
        feats = toks + [f"{a}_{b}" for a, b in zip(toks, toks[1:])]
        v = [0.0] * self.dim
        for f in feats:
            h = zlib.crc32(f.encode("utf8"))
            idx = h % self.dim
            sign = 1.0 if (h >> 16) & 1 else -1.0
            v[idx] += sign * (1.0 + math.log(1 + len(f)) * 0.1)
        n = math.sqrt(sum(x * x for x in v)) or 1.0
        return [x / n for x in v]

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        return [self._vec(t) for t in texts]

    def embed_query(self, text: str) -> list[float]:
        return self._vec(text)
