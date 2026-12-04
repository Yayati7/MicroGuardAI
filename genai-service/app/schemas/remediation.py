from __future__ import annotations

from typing import Optional

from pydantic import Field, field_validator

from app.schemas.common import ArchitectureInfo, CamelModel, Reference, SourceFile, TechStack


class RiskInput(CamelModel):
    id: str = Field(default="", max_length=20)
    title: str = Field(max_length=200)
    category: str = Field(default="", max_length=40)
    severity: str = Field(default="", max_length=20)
    description: str = Field(default="", max_length=3000)
    root_cause: str = Field(default="", max_length=3000)
    recommended_solution: str = Field(default="", max_length=3000)


class RemediationRequest(CamelModel):
    project_id: str = Field(default="", max_length=100)
    architecture: ArchitectureInfo
    risk: RiskInput
    tech_stack: Optional[TechStack] = None
    files: list[SourceFile] = Field(default_factory=list, max_length=5)


class LLMChange(CamelModel):
    file_name: str = Field(min_length=1, max_length=200)
    language: str = "other"
    after: str = Field(min_length=1, max_length=120_000)
    partial: bool = False
    is_example: bool = False
    description: str = ""

    @field_validator("file_name", mode="before")
    @classmethod
    def _name(cls, v):
        return str(v).replace("\\", "/").split("/")[-1].strip()[:200] or "snippet.txt"


class LLMFix(CamelModel):
    original_problem: str = ""
    root_cause: str = ""
    suggested_solution: str = ""
    dependencies: list[str] = Field(default_factory=list, max_length=30)
    changes: list[LLMChange] = Field(min_length=1, max_length=8)
    explanation: str = ""
    implementation_steps: list[str] = Field(default_factory=list, max_length=20)
    testing_recommendations: list[str] = Field(default_factory=list, max_length=20)
    evidence_ids: list[str] = Field(default_factory=list)

    @field_validator("dependencies", "implementation_steps", "testing_recommendations", mode="before")
    @classmethod
    def _strs(cls, v):
        if not isinstance(v, list):
            return []
        return [x if isinstance(x, str) else str(x) for x in v]

    @field_validator("evidence_ids", mode="before")
    @classmethod
    def _ids(cls, v):
        return [str(x).strip().upper() for x in v] if isinstance(v, list) else []


class FileChange(CamelModel):
    file_name: str
    language: str
    before: Optional[str] = None     # filled from the user's real uploaded file, never from the LLM
    after: str
    partial: bool = False
    is_example: bool = False
    description: str = ""


class RemediationResponse(CamelModel):
    mode: str                        # TARGETED | STANDARD_EXAMPLE
    original_problem: str
    root_cause: str
    suggested_solution: str
    dependencies: list[str]
    changes: list[FileChange]
    explanation: str
    implementation_steps: list[str]
    testing_recommendations: list[str]
    references: list[Reference]
    rag_used: bool
    dropped_citations: int = 0
    first_class_stack: bool = True
    model: str
    disclaimer: str = ("AI-generated suggestion for human review. It has not been compiled, tested or applied. "
                       "Review and test it before using it; MicroGuard never modifies your files or runs this code.")
    warnings: list[str] = Field(default_factory=list)
