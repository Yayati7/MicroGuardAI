from __future__ import annotations

from typing import Optional

from pydantic import Field, field_validator

from app.schemas.common import ArchitectureInfo, CamelModel, Reference, SourceFile, TechStack

SEVERITIES = ["Critical", "High", "Medium", "Low"]
CATEGORIES = ["Security", "Scalability", "Reliability", "Data", "Communication", "Configuration", "Observability", "Other"]


class AnalysisRequest(CamelModel):
    project_id: str = Field(default="", max_length=100)
    architecture: ArchitectureInfo
    analysis_mode: str = "BASIC"
    tech_stack: Optional[TechStack] = None
    files: list[SourceFile] = Field(default_factory=list, max_length=5)


# ── what we accept from the LLM (validated, then converted) ──────────────────
class LLMRisk(CamelModel):
    title: str = Field(min_length=1, max_length=200)
    category: str = "Other"
    severity: str = "Medium"
    description: str = ""
    root_cause: str = ""
    why_it_exists: str = ""
    impact: str = ""
    recommended_solution: str = ""
    evidence_ids: list[str] = Field(default_factory=list)

    @field_validator("severity", mode="before")
    @classmethod
    def _sev(cls, v):
        s = str(v or "").strip().capitalize()
        return s if s in SEVERITIES else "Medium"

    @field_validator("category", mode="before")
    @classmethod
    def _cat(cls, v):
        s = str(v or "").strip().capitalize()
        return s if s in CATEGORIES else "Other"

    @field_validator("evidence_ids", mode="before")
    @classmethod
    def _ids(cls, v):
        return [str(x).strip().upper() for x in v] if isinstance(v, list) else []


class LLMReport(CamelModel):
    score: int = Field(ge=0, le=100)
    summary: str = ""
    risks: list[LLMRisk] = Field(default_factory=list, max_length=15)

    @field_validator("score", mode="before")
    @classmethod
    def _score(cls, v):
        try:
            return max(0, min(100, int(round(float(v)))))
        except (TypeError, ValueError):
            raise ValueError("score must be a number")


# ── what we return ───────────────────────────────────────────────────────────
class Risk(CamelModel):
    id: str
    title: str
    category: str
    severity: str
    description: str
    root_cause: str
    why_it_exists: str
    impact: str
    recommended_solution: str
    references: list[Reference] = Field(default_factory=list)


class AnalysisResponse(CamelModel):
    score: int
    summary: str
    risks: list[Risk]
    references: list[Reference]            # every retrieved passage that was cited by at least one risk
    rag_used: bool
    retrieved_count: int
    dropped_citations: int = 0             # model cited ids that were not retrieved -> removed
    model: str
    text_report: str                       # plain-text rendering (legacy `result` field)
    warnings: list[str] = Field(default_factory=list)
