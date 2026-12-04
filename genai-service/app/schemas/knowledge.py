from __future__ import annotations

from pydantic import Field

from app.schemas.common import CamelModel, Reference


class SearchRequest(CamelModel):
    query: str = Field(min_length=2, max_length=500)
    k: int = Field(default=5, ge=1, le=20)


class SearchResponse(CamelModel):
    results: list[Reference]
    embedding_provider: str


class IngestResponse(CamelModel):
    files: int
    chunks_total: int
    chunks_added: int
    seconds: float
