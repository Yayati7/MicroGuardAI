from __future__ import annotations

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile

from app.api.deps import get_container, require_internal_token
from app.container import Container
from app.rag.ingest import ingest_bytes
from app.schemas.analysis import AnalysisRequest, AnalysisResponse
from app.schemas.knowledge import IngestResponse, SearchRequest, SearchResponse
from app.schemas.common import Reference
from app.schemas.remediation import RemediationRequest, RemediationResponse
from app.rag.retriever import Evidence

public = APIRouter()
secured = APIRouter(prefix="/api/v1", dependencies=[Depends(require_internal_token)])


@public.get("/health")
def health(c: Container = Depends(get_container)):
    kb_count = None
    try:
        kb_count = c.store.count() if c.store else None
    except Exception:
        pass
    ok = c.kb_state != "unavailable"
    return {"status": "UP" if ok else "DEGRADED", "knowledgeBase": c.kb_state, "chunks": kb_count,
            "embeddingProvider": c.embedder.name if c.embedder else None,
            "llmConfigured": bool(c.settings.mistral_api_key)}


@secured.post("/analysis/generate", response_model=AnalysisResponse, response_model_by_alias=True)
def generate_analysis(req: AnalysisRequest, c: Container = Depends(get_container)):
    return c.analysis.analyze(req)


@secured.post("/remediation/generate", response_model=RemediationResponse, response_model_by_alias=True)
def generate_remediation(req: RemediationRequest, c: Container = Depends(get_container)):
    return c.remediation.generate(req)


@secured.post("/knowledge/search", response_model=SearchResponse, response_model_by_alias=True)
def search(req: SearchRequest, c: Container = Depends(get_container)):
    if not c.retriever:
        raise HTTPException(503, detail={"error": "kb_unavailable", "detail": c.kb_error})
    hits = c.retriever.search(req.query, req.k)
    return SearchResponse(results=[Evidence(f"S{i}", h).to_reference() for i, h in enumerate(hits, 1)],
                          embedding_provider=c.embedder.name)


@secured.get("/knowledge/stats")
def stats(c: Container = Depends(get_container)):
    return {"state": c.kb_state, "error": c.kb_error, "chunks": c.store.count() if c.store else 0,
            "embeddingProvider": c.embedder.name if c.embedder else None,
            "lastIngest": vars(c.last_ingest) if c.last_ingest else None}


@secured.post("/knowledge/ingest", response_model=IngestResponse, response_model_by_alias=True)
async def ingest(file: UploadFile = File(...), source: str = Form(..., max_length=120),
                 url: str = Form("", max_length=500), c: Container = Depends(get_container)):
    """Add one approved document (PDF / .md / .adoc / .txt) to the knowledge base."""
    if not c.store or not c.embedder:
        raise HTTPException(503, detail={"error": "kb_unavailable", "detail": c.kb_error})
    data = await file.read(c.settings.max_ingest_bytes + 1)
    if len(data) > c.settings.max_ingest_bytes:
        raise HTTPException(413, detail={"error": "file_too_large", "detail": "max 10 MB"})
    try:
        rep = ingest_bytes(file.filename or "upload.txt", data, source=source, url=url, store=c.store,
                           embedder=c.embedder, chunk_size=c.settings.chunk_size, chunk_overlap=c.settings.chunk_overlap)
    except ValueError as e:
        raise HTTPException(400, detail={"error": "invalid_document", "detail": str(e)})
    return IngestResponse(files=rep.files, chunks_total=rep.chunks_total, chunks_added=rep.chunks_added, seconds=rep.seconds)
