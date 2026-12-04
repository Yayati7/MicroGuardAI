"""Wires settings, embedder, vector store, retriever, LLM and services. Replaceable in tests."""
from __future__ import annotations

import logging
import threading
from dataclasses import dataclass, field

from app.config import Settings, get_settings
from app.embeddings.base import Embedder
from app.embeddings.factory import build_embedder
from app.rag.ingest import IngestReport, ingest_directory
from app.rag.retriever import Retriever
from app.rag.vector_store import ChromaStore, VectorStore
from app.services.analysis_service import AnalysisService
from app.services.llm import LLMClient, MistralClient
from app.services.remediation_service import RemediationService

log = logging.getLogger("genai.container")


@dataclass
class Container:
    settings: Settings
    llm: LLMClient
    embedder: Embedder | None = None
    store: VectorStore | None = None
    retriever: Retriever | None = None
    kb_state: str = "not_started"          # not_started | ingesting | ready | error | unavailable
    kb_error: str = ""
    last_ingest: IngestReport | None = None
    analysis: AnalysisService = field(init=False)
    remediation: RemediationService = field(init=False)

    def __post_init__(self):
        self.rewire()

    def rewire(self) -> None:
        self.analysis = AnalysisService(self.retriever, self.llm, self.settings)
        self.remediation = RemediationService(self.retriever, self.llm, self.settings)

    def ingest_kb(self) -> None:
        """Safe to call repeatedly: idempotent, never raises."""
        if not self.store or not self.embedder:
            return
        self.kb_state = "ingesting"
        try:
            self.last_ingest = ingest_directory(self.settings.kb_dir, self.store, self.embedder,
                                                self.settings.chunk_size, self.settings.chunk_overlap)
            self.kb_state = "ready"
        except Exception as e:
            log.exception("knowledge-base ingestion failed")
            self.kb_state, self.kb_error = "error", str(e)[:300]


def build_container(settings: Settings | None = None) -> Container:
    s = settings or get_settings()
    c = Container(settings=s, llm=MistralClient(s))
    try:
        c.embedder = build_embedder(s)
        c.store = ChromaStore(s.chroma_path, c.embedder.name)
        c.retriever = Retriever(c.store, c.embedder)
        c.rewire()
    except Exception as e:  # vector DB unavailable -> service still starts, analysis degrades
        log.error("vector store unavailable: %s", e)
        c.kb_state, c.kb_error = "unavailable", str(e)[:300]
    return c


def start_background_ingest(c: Container) -> None:
    if c.settings.auto_ingest and c.store is not None:
        threading.Thread(target=c.ingest_kb, name="kb-ingest", daemon=True).start()
