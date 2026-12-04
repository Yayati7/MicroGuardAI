from __future__ import annotations

from typing import Optional

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel


class CamelModel(BaseModel):
    """JSON is camelCase on the wire (matches the Spring services); Python code uses snake_case."""
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="ignore")


class TechStack(CamelModel):
    backend_framework: Optional[str] = Field(default=None, max_length=60)
    language: Optional[str] = Field(default=None, max_length=60)
    framework_version: Optional[str] = Field(default=None, max_length=30)
    auth_mechanism: Optional[str] = Field(default=None, max_length=60)


class SourceFile(CamelModel):
    name: str = Field(max_length=200)
    content: str = Field(max_length=120_000)


class ArchitectureInfo(CamelModel):
    name: str = Field(default="", max_length=200)
    services: list[str] = Field(default_factory=list, max_length=50)
    database: str = Field(default="", max_length=300)
    communication: str = Field(default="", max_length=300)


class Reference(CamelModel):
    """A citation. Only ever constructed from a chunk that was really retrieved from the knowledge base."""
    evidence_id: str
    chunk_id: str
    source: str
    title: str
    section: str = ""
    url: str = ""
    excerpt: str = ""
    score: float = 0.0


class ApiError(CamelModel):
    error: str
    detail: str = ""
