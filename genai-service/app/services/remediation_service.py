from __future__ import annotations

import logging

from app.config import Settings
from app.prompts import remediation as P
from app.prompts.stack_profiles import profile_for
from app.rag.retriever import Evidence, Retriever
from app.schemas.remediation import FileChange, LLMFix, RemediationRequest, RemediationResponse
from app.services import context as ctx
from app.services.llm import LLMClient
from app.services.structured import complete_validated
from app.utils.injection import fence, new_fence
from app.utils.redaction import redact

log = logging.getLogger("genai.remediation")


def build_queries(req: RemediationRequest) -> list[str]:
    r, ts = req.risk, req.tech_stack
    fw = (ts.backend_framework if ts and ts.backend_framework else "Spring Boot")
    return [
        f"{r.title} {r.category}",
        f"{fw} how to implement {r.title} configuration example",
        f"{r.recommended_solution}"[:300],
    ]


class RemediationService:
    def __init__(self, retriever: Retriever | None, llm: LLMClient, settings: Settings):
        self.retriever, self.llm, self.s = retriever, llm, settings

    def generate(self, req: RemediationRequest) -> RemediationResponse:
        warnings: list[str] = []
        evidence: list[Evidence] = []
        if self.retriever is not None:
            try:
                evidence = self.retriever.retrieve(build_queries(req), self.s.top_k_per_query, 8)
            except Exception as e:
                log.warning("retrieval failed: %s", e)
                warnings.append("Knowledge base unavailable; fix was generated without documentation grounding.")
        else:
            warnings.append("Knowledge base not configured; fix was generated without documentation grounding.")

        mode = "TARGETED" if req.files else "STANDARD_EXAMPLE"
        guidance, first_class = profile_for(req.tech_stack)
        if not first_class:
            warnings.append("This stack has best-effort support; Java/Spring Boot/YAML are fully supported.")

        token = new_fence()
        risk = req.risk
        risk_text = "\n".join(filter(None, [
            f"id: {risk.id}", f"title: {risk.title}", f"category: {risk.category}", f"severity: {risk.severity}",
            f"description: {risk.description}", f"rootCause: {risk.root_cause}",
            f"recommendedSolution: {risk.recommended_solution}"]))
        risk_block = fence("RISK", ctx.clean(risk_text)[0], token)
        arch, _ = ctx.architecture_block(req.architecture, token)
        stack = ctx.stack_block(req.tech_stack, token)
        stack = (stack + "\n\n" if stack else "") + "STACK GUIDANCE (from MicroGuard): " + guidance
        code, _, cw = ctx.files_block(req.files, token, per_file=12000, total=40000)
        warnings += cw
        user = P.build_user(mode, risk_block, arch, stack, code, ctx.evidence_block(evidence, token))

        fix = complete_validated(self.llm, LLMFix, P.SYSTEM, user, max_tokens=6000)

        refs, dropped = ctx.map_citations(fix.evidence_ids, evidence)
        if dropped:
            warnings.append(f"{dropped} citation(s) from the model did not match retrieved documents and were removed.")

        originals = {f.name.lower(): f.content for f in req.files}
        changes: list[FileChange] = []
        for c in fix.changes:
            before = originals.get(c.file_name.lower())
            if mode == "TARGETED" and before is None:
                warnings.append(f"{c.file_name} was not among the supplied files; shown as a new file/example.")
            changes.append(FileChange(file_name=c.file_name, language=c.language, before=before,
                                      after=redact(c.after), partial=c.partial,
                                      is_example=c.is_example or before is None, description=c.description))

        return RemediationResponse(
            mode=mode, original_problem=fix.original_problem or risk.title, root_cause=fix.root_cause,
            suggested_solution=fix.suggested_solution, dependencies=fix.dependencies, changes=changes,
            explanation=fix.explanation, implementation_steps=fix.implementation_steps,
            testing_recommendations=fix.testing_recommendations, references=refs, rag_used=bool(evidence),
            dropped_citations=dropped, first_class_stack=first_class,
            model=getattr(self.llm, "model", "unknown"), warnings=warnings)
