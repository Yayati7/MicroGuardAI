import httpx
import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.embeddings.mistral import MistralEmbedder
from app.main import create_app
from app.embeddings.base import EmbeddingError
from app.services.llm import LLMNotConfigured, LLMUnavailable, MistralClient
from tests.conftest import GOOD_FIX, GOOD_REPORT, FakeLLM, make_settings

ARCH = {"name": "payment", "services": [], "database": "PostgreSQL", "communication": "REST"}
H = {"X-Internal-Token": "tok"}


def client(container_factory, llm, **kw):
    c = container_factory(llm, internal_token="tok", **kw)
    return TestClient(create_app(c, start_ingest=False))


def test_health_open_and_api_requires_token(container_factory):
    with client(container_factory, FakeLLM()) as t:
        assert t.get("/health").json()["status"] == "UP"
        assert t.post("/api/v1/analysis/generate", json={"architecture": ARCH}).status_code == 401
        assert t.post("/api/v1/analysis/generate", json={"architecture": ARCH}, headers={"X-Internal-Token": "bad"}).status_code == 401


def test_analysis_endpoint_camel_case_contract(container_factory):
    with client(container_factory, FakeLLM(GOOD_REPORT)) as t:
        r = t.post("/api/v1/analysis/generate", json={"projectId": "p", "architecture": ARCH}, headers=H)
        assert r.status_code == 200
        j = r.json()
        assert {"score", "summary", "risks", "references", "ragUsed", "textReport", "droppedCitations"} <= j.keys()
        risk = j["risks"][0]
        assert {"id", "rootCause", "whyItExists", "impact", "recommendedSolution", "references"} <= risk.keys()
        assert {"evidenceId", "source", "title", "url", "excerpt"} <= risk["references"][0].keys()


def test_remediation_endpoint_and_validation(container_factory):
    body = {"architecture": ARCH, "risk": {"id": "R1", "title": "t"}, "files": [{"name": "a.yml", "content": "a: 1"}]}
    with client(container_factory, FakeLLM(GOOD_FIX)) as t:
        r = t.post("/api/v1/remediation/generate", json=body, headers=H)
        assert r.status_code == 200 and r.json()["changes"][0]["fileName"] == "application.yml"
        assert r.json()["mode"] == "TARGETED"
    with client(container_factory, FakeLLM()) as t:  # missing risk -> 422
        assert t.post("/api/v1/remediation/generate", json={"architecture": ARCH}, headers=H).status_code == 422
        too_many = {**body, "files": [{"name": f"{i}.yml", "content": "x"} for i in range(6)]}
        assert t.post("/api/v1/remediation/generate", json=too_many, headers=H).status_code == 422


@pytest.mark.parametrize("exc,status,code", [(LLMUnavailable("x"), 502, "llm_unavailable"),
                                             (LLMNotConfigured("x"), 503, "llm_not_configured")])
def test_llm_errors_mapped(container_factory, exc, status, code):
    with client(container_factory, FakeLLM(exc)) as t:
        r = t.post("/api/v1/analysis/generate", json={"architecture": ARCH}, headers=H)
        assert r.status_code == status and r.json()["error"] == code


def test_invalid_llm_output_is_502(container_factory):
    with client(container_factory, FakeLLM("x", "y")) as t:
        r = t.post("/api/v1/analysis/generate", json={"architecture": ARCH}, headers=H)
        assert r.status_code == 502 and r.json()["error"] == "llm_output_invalid"


def test_knowledge_search_stats_and_ingest(container_factory):
    import pymupdf
    doc = pymupdf.open(); doc.new_page().insert_text((72, 72), "Zebra quantum xylophone policy for tests only. " * 3)
    pdf = doc.tobytes(); doc.close()
    with client(container_factory, FakeLLM()) as t:
        r = t.post("/api/v1/knowledge/search", json={"query": "validate JWT audience", "k": 3}, headers=H)
        assert r.status_code == 200 and len(r.json()["results"]) == 3 and r.json()["embeddingProvider"] == "hash"
        assert t.get("/api/v1/knowledge/stats", headers=H).json()["chunks"] > 500
        ok = t.post("/api/v1/knowledge/ingest", files={"file": ("zebra.pdf", pdf, "application/pdf")}, data={"source": "Test"}, headers=H)
        assert ok.status_code == 200 and ok.json()["chunksAdded"] >= 1
        bad = t.post("/api/v1/knowledge/ingest", files={"file": ("x.exe", b"MZ", "application/octet-stream")}, data={"source": "Test"}, headers=H)
        assert bad.status_code == 400


# ── Mistral clients with a mocked transport ──────────────────────────────────
def mclient(handler, key="k", retries=3):
    s = Settings(mistral_api_key=key, llm_max_retries=retries)
    return MistralClient(s, client=httpx.Client(transport=httpx.MockTransport(handler)), sleep=lambda _: None)


OK = {"choices": [{"message": {"content": '{"a":1}'}}]}


def test_mistral_retries_then_succeeds_and_sends_json_mode():
    calls = []

    def h(req):
        calls.append(req)
        return httpx.Response(503) if len(calls) < 3 else httpx.Response(200, json=OK)

    assert mclient(h).complete_json("s", "u") == '{"a":1}' and len(calls) == 3
    import json
    body = json.loads(calls[-1].content)
    assert body["response_format"] == {"type": "json_object"} and calls[-1].headers["authorization"] == "Bearer k"


def test_mistral_failure_modes():
    with pytest.raises(LLMUnavailable):
        mclient(lambda r: httpx.Response(429)).complete_json("s", "u")
    with pytest.raises(LLMNotConfigured):
        mclient(lambda r: httpx.Response(401)).complete_json("s", "u")
    with pytest.raises(LLMNotConfigured):
        mclient(lambda r: httpx.Response(200, json=OK), key="").complete_json("s", "u")
    def boom(r): raise httpx.ReadTimeout("slow")
    with pytest.raises(LLMUnavailable):
        mclient(boom).complete_json("s", "u")
    with pytest.raises(LLMUnavailable):  # malformed envelope
        mclient(lambda r: httpx.Response(200, json={"nope": 1})).complete_json("s", "u")


def test_mistral_embedder_batches_and_errors(monkeypatch):
    monkeypatch.setattr("time.sleep", lambda _: None)
    seen = []

    def h(req):
        import json
        inp = json.loads(req.content)["input"]
        seen.append(len(inp))
        return httpx.Response(200, json={"data": [{"index": i, "embedding": [float(i)]} for i in reversed(range(len(inp)))]})

    e = MistralEmbedder("k", "https://x/v1", "mistral-embed", batch=2, client=httpx.Client(transport=httpx.MockTransport(h)))
    out = e.embed_documents(["a", "b", "c"])
    assert seen == [2, 1] and out == [[0.0], [1.0], [0.0]]
    with pytest.raises(EmbeddingError):
        MistralEmbedder("", "https://x", "m")
    bad = MistralEmbedder("k", "https://x/v1", "m", client=httpx.Client(transport=httpx.MockTransport(lambda r: httpx.Response(500))))
    with pytest.raises(EmbeddingError):
        bad.embed_query("q")
