"""End-to-end test against the running docker stack (docker-compose.yml + docker-compose.test.yml).

    python tests/e2e/run_e2e.py http://localhost:8088

Uses the throw-away users from keycloak/local/microguard-realm.local.json and the mock Mistral test double,
so it verifies WIRING (nginx -> gateway -> services -> Kafka -> GenAI -> Chroma -> Mongo -> API), not model quality.
"""
import json
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8088").rstrip("/")
results = []


def call(method, path, body=None, token=None, form=None, timeout=300):
    data, headers = None, {}
    if form is not None:
        data = urllib.parse.urlencode(form).encode()
        headers["Content-Type"] = "application/x-www-form-urlencoded"
    elif body is not None:
        data = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    if token:
        headers["Authorization"] = "Bearer " + token
    req = urllib.request.Request(BASE + path, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            raw = r.read()
            return r.status, (json.loads(raw) if raw and raw[:1] in b"[{" else raw.decode())
    except urllib.error.HTTPError as e:
        raw = e.read()
        try:
            return e.code, json.loads(raw)
        except Exception:
            return e.code, raw.decode(errors="replace")[:200]


def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + (f"  [{detail}]" if detail and not cond else ""))


def token(user, pw):
    st, j = call("POST", "/auth/realms/microguard/protocol/openid-connect/token",
                 form={"grant_type": "password", "client_id": "microguard-dev", "username": user, "password": pw})
    assert st == 200, f"token request failed: {st} {j}"
    return j["access_token"]


def wait_analysis(pid, tok, secs=120):
    end = time.time() + secs
    while time.time() < end:
        st, j = call("GET", f"/api/analysis/{pid}", token=tok)
        if st == 200 and j:
            return j[0]
        time.sleep(3)
    return None


check("frontend served through nginx", call("GET", "/")[0] == 200)
check("SPA route falls back to index (/dashboard)", call("GET", "/dashboard")[0] == 200)
check("keycloak reachable via /auth", call("GET", "/auth/realms/microguard/.well-known/openid-configuration")[0] == 200)
check("keycloak admin console NOT public", call("GET", "/auth/admin/master/console/")[0] == 404)
check("API without token -> 401", call("GET", "/api/projects")[0] == 401)

dev = token("devuser", "dev-password-local")
other = token("otheruser", "other-password-local")
check("register user", call("POST", "/api/users/me", {}, dev)[0] == 200)

# --- Basic analysis (the original three inputs only)
basic = {"name": "e2e-basic", "services": [], "database": "PostgreSQL", "communication": "REST, Kafka"}
st, r = call("POST", "/api/architecture", basic, dev)
check("basic: architecture accepted", st == 200 and r.get("projectId"), r)
pid_basic = r["projectId"]
call("POST", "/api/projects", {"projectId": pid_basic, "projectName": "e2e-basic", "architectureJson": json.dumps(basic)}, dev)
a = wait_analysis(pid_basic, dev)
check("basic: analysis arrived via Kafka", a is not None)
check("basic: structured RAG report stored", a and a.get("structuredReport") and a["status"] == "COMPLETED", a and a.get("status"))
check("basic: documentation grounded (ragUsed)", a and a.get("ragUsed") is True)
risks = (a or {}).get("structuredReport", {}).get("risks", [])
refs = [x for k in risks for x in k.get("references", [])]
check("basic: citations are real KB documents", refs and all(x["url"].startswith("https://") for x in refs))
check("basic: fabricated citation (E99) dropped", (a or {}).get("structuredReport", {}).get("droppedCitations", 0) >= 1)
st, projects = call("GET", "/api/projects", token=dev)
mine = [p for p in projects if p["projectId"] == pid_basic]
check("basic: text result written back to PostgreSQL", mine and mine[0].get("aiResult"), mine)

# --- Advanced analysis with a config file
adv = {"name": "e2e-adv", "services": [], "database": "MongoDB", "communication": "REST", "analysisMode": "ADVANCED",
       "techStack": {"backendFramework": "Spring Boot", "language": "Java", "frameworkVersion": "3.5.11", "authMechanism": "JWT"},
       "files": [{"name": "application.yml", "content": "server:\n  port: 8082\nspring:\n  datasource:\n    password: SuperSecret123\n"}]}
st, r = call("POST", "/api/architecture", adv, dev)
check("advanced: accepted", st == 200 and r.get("projectId"), r)
check("advanced: response does not echo file contents", "SuperSecret123" not in json.dumps(r))
pid = r["projectId"]
a = wait_analysis(pid, dev)
check("advanced: analysis stored", a and a.get("structuredReport") and a.get("analysisMode") == "ADVANCED")
check("advanced: file contents never returned by API", "sourceFiles" not in json.dumps(a) and "SuperSecret123" not in json.dumps(a))
check("advanced: secret redacted before storage", "SuperSecret123" not in json.dumps(a))

st, rep = call("GET", f"/api/analysis/{pid}/report", token=dev)
check("report endpoint (owner)", st == 200 and rep.get("structuredReport"))
check("report endpoint hidden from other user (404)", call("GET", f"/api/analysis/{pid}/report", token=other)[0] == 404)
check("legacy list is owner-filtered", call("GET", f"/api/analysis/{pid}", token=other)[1] == [])

risk_id = rep["structuredReport"]["risks"][0]["id"]
st, fix = call("POST", f"/api/analysis/{pid}/remediation", {"riskId": risk_id}, dev)
check("fix generated", st == 200 and fix.get("status") == "COMPLETED", fix)
res = (fix or {}).get("result", {})
chg = (res.get("changes") or [{}])[0]
check("fix is TARGETED and before = user's (redacted) file", res.get("mode") == "TARGETED" and "port: 8082" in (chg.get("before") or "") and "SuperSecret123" not in (chg.get("before") or ""), chg)
check("fix has deps/steps/tests/disclaimer", res.get("dependencies") and res.get("implementationSteps") and res.get("testingRecommendations") and res.get("disclaimer"))
check("fix references only retrieved docs", all(x["url"].startswith("https://") for x in res.get("references", [])) and res.get("droppedCitations", 0) >= 1)
st, hist = call("GET", f"/api/analysis/{pid}/remediation", token=dev)
check("fix history lists the fix", st == 200 and any(f["id"] == fix["id"] for f in hist))
check("fix history hidden from other user", call("GET", f"/api/analysis/{pid}/remediation", token=other)[1] == [])
check("other user cannot generate fix (404)", call("POST", f"/api/analysis/{pid}/remediation", {"riskId": risk_id}, other)[0] == 404)
check("unknown risk -> 404", call("POST", f"/api/analysis/{pid}/remediation", {"riskId": "R99"}, dev)[0] == 404)

# --- validation
bad = dict(adv, files=[{"name": "evil.exe", "content": "MZ"}])
st, r = call("POST", "/api/architecture", bad, dev)
check("executable upload rejected (400)", st == 400, (st, r))
st, r = call("POST", "/api/architecture", dict(basic, files=[{"name": "a.java", "content": "x"}]), dev)
check("files in BASIC mode rejected (400)", st == 400)
check("another user's history endpoint forbidden", call("GET", "/api/analysis/user/someone-else", token=dev)[0] == 403)

failed = [n for n, ok in results if not ok]
print(f"\n{len(results) - len(failed)}/{len(results)} checks passed")
sys.exit(1 if failed else 0)
