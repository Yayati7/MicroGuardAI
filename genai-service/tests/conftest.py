import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.config import Settings  # noqa: E402
from app.container import Container  # noqa: E402
from app.embeddings.hashing import HashingEmbedder  # noqa: E402
from app.rag.ingest import ingest_directory  # noqa: E402
from app.rag.retriever import Retriever  # noqa: E402
from app.rag.vector_store import ChromaStore  # noqa: E402

KB = Path(__file__).resolve().parent.parent / "knowledge_base"


class FakeLLM:
    """Scripted LLM: returns queued replies (str or dict) and records prompts."""
    model = "fake-model"

    def __init__(self, *replies):
        self.replies = list(replies)
        self.calls = []

    def complete_json(self, system, user, *, max_tokens=4000, temperature=0.2):
        self.calls.append({"system": system, "user": user})
        r = self.replies.pop(0)
        if isinstance(r, Exception):
            raise r
        return r if isinstance(r, str) else json.dumps(r)


def make_settings(tmp_path, **kw):
    s = Settings(mistral_api_key="", embedding_provider="hash", chroma_path=str(tmp_path / "chroma"),
                 kb_dir=str(KB), auto_ingest=False, internal_token=kw.pop("internal_token", ""))
    for k, v in kw.items():
        setattr(s, k, v)
    return s


@pytest.fixture(scope="session")
def real_kb(tmp_path_factory):
    """The real downloaded knowledge base, ingested once with the offline embedder."""
    tmp = tmp_path_factory.mktemp("kb")
    s = make_settings(tmp)
    emb = HashingEmbedder()
    store = ChromaStore(s.chroma_path, emb.name)
    rep = ingest_directory(KB, store, emb)
    return {"store": store, "embedder": emb, "report": rep, "settings": s}


@pytest.fixture
def container_factory(real_kb, tmp_path):
    def make(llm, with_retriever=True, **kw):
        s = make_settings(tmp_path, **kw)
        retr = Retriever(real_kb["store"], real_kb["embedder"]) if with_retriever else None
        return Container(settings=s, llm=llm, embedder=real_kb["embedder"], store=real_kb["store"], retriever=retr,
                         kb_state="ready")
    return make


GOOD_REPORT = {
    "score": 62, "summary": "Gateway lacks rate limiting.",
    "risks": [
        {"title": "No rate limiting at gateway", "category": "security", "severity": "high",
         "description": "d", "rootCause": "rc", "whyItExists": "w", "impact": "i",
         "recommendedSolution": "Add RequestRateLimiter", "evidenceIds": ["E1", "e99", "E2"]},
        {"title": "Shared database", "category": "Data", "severity": "BOGUS", "description": "d2", "rootCause": "rc2",
         "whyItExists": "w2", "impact": "i2", "recommendedSolution": "DB per service", "evidenceIds": []},
    ],
}

GOOD_FIX = {
    "originalProblem": "p", "rootCause": "rc", "suggestedSolution": "s", "dependencies": ["spring-boot-starter-oauth2-resource-server"],
    "changes": [{"fileName": "src/main/resources/application.yml", "language": "yaml", "after": "spring:\n  security: {}\n",
                 "partial": False, "isExample": False, "description": "adds jwt"}],
    "explanation": "e", "implementationSteps": ["a", "b"], "testingRecommendations": ["t"], "evidenceIds": ["E1", "E77"],
}
