from __future__ import annotations

import logging

from app.config import Settings
from app.prompts import analysis as P
from app.rag.retriever import Evidence, Retriever
from app.schemas.analysis import AnalysisRequest, AnalysisResponse, LLMReport, Risk
from app.schemas.common import Reference
from app.services import context as ctx
from app.services.llm import LLMClient
from app.services.structured import complete_validated
from app.utils.injection import new_fence

log = logging.getLogger("genai.analysis")


def build_queries(req: AnalysisRequest) -> list[str]:
    a, ts = req.architecture, req.tech_stack
    auth = (ts.auth_mechanism if ts and ts.auth_mechanism else "")
    fw = (ts.backend_framework if ts and ts.backend_framework else "")
    return [
        f"microservices API gateway authentication authorization JWT token validation {auth}",
        f"database security access control credentials encryption {a.database}",
        f"{a.communication} inter-service communication security reliability error handling retries",
        "secrets management configuration credentials externalized configuration encryption",
        "scalability resilience circuit breaker rate limiting timeouts",
        f"monitoring logging health checks observability actuator {fw}",
        f"input validation injection denial of service REST API security {fw}",
    ]


class AnalysisService:
    def __init__(self, retriever: Retriever | None, llm: LLMClient, settings: Settings):
        self.retriever, self.llm, self.s = retriever, llm, settings

    def analyze(self, req: AnalysisRequest) -> AnalysisResponse:
        warnings: list[str] = []
        evidence: list[Evidence] = []
        if self.retriever is not None:
            try:
                evidence = self.retriever.retrieve(build_queries(req), self.s.top_k_per_query, self.s.max_evidence)
            except Exception as e:  # vector DB / embedding API unavailable -> degrade, do not fail
                log.warning("retrieval failed: %s", e)
                warnings.append("Knowledge base unavailable; analysis was generated without documentation grounding.")
        else:
            warnings.append("Knowledge base not configured; analysis was generated without documentation grounding.")
        if self.retriever is not None and not evidence and not warnings:
            warnings.append("Knowledge base returned no passages; analysis is not documentation-grounded.")

        token = new_fence()
        arch, hits = ctx.architecture_block(req.architecture, token)
        files, fh, fw = ctx.files_block(req.files, token, per_file=3000, total=12000) if req.files else ("", 0, [])
        warnings += fw
        if hits + fh:
            warnings.append(f"{hits + fh} possible prompt-injection phrase(s) were neutralised in user input.")
        stack = ctx.stack_block(req.tech_stack, token)
        if files:
            stack = (stack + "\n\n" if stack else "") + "SOURCE/CONFIG FILES (for context):\n" + files
        user = P.build_user(arch, stack, ctx.evidence_block(evidence, token))

        report = complete_validated(self.llm, LLMReport, P.SYSTEM, user, max_tokens=4500)

        risks: list[Risk] = []
        cited: dict[str, Reference] = {}
        dropped = 0
        for i, r in enumerate(report.risks, start=1):
            refs, d = ctx.map_citations(r.evidence_ids, evidence)
            dropped += d
            for ref in refs:
                cited.setdefault(ref.chunk_id, ref)
            risks.append(Risk(id=f"R{i}", title=r.title, category=r.category, severity=r.severity,
                              description=r.description, root_cause=r.root_cause, why_it_exists=r.why_it_exists,
                              impact=r.impact, recommended_solution=r.recommended_solution, references=refs))
        if dropped:
            warnings.append(f"{dropped} citation(s) from the model did not match retrieved documents and were removed.")

        resp = AnalysisResponse(score=report.score, summary=report.summary, risks=risks,
                                references=list(cited.values()), rag_used=bool(evidence),
                                retrieved_count=len(evidence), dropped_citations=dropped,
                                model=getattr(self.llm, "model", "unknown"), text_report="", warnings=warnings)
        resp.text_report = render_text(resp)
        return resp


def render_text(r: AnalysisResponse) -> str:
    """Legacy plain-text form stored in `result` / PostgreSQL aiResult (keeps old consumers working)."""
    out = [f"Architecture score: {r.score}/100", "", r.summary.strip(), ""]
    for i, k in enumerate(r.risks, start=1):
        out += [f"{i}. [{k.severity}] {k.title} ({k.category})", f"   {k.description.strip()}",
                f"   Root cause: {k.root_cause.strip()}", f"   Impact: {k.impact.strip()}",
                f"   Recommendation: {k.recommended_solution.strip()}"]
        for ref in k.references:
            out.append(f"   Ref: {ref.source} - {ref.title}" + (f" ({ref.url})" if ref.url else ""))
        out.append("")
    if not r.rag_used:
        out.append("(Not grounded in documentation: no reference passages were retrieved.)")
    return "\n".join(out).strip()
