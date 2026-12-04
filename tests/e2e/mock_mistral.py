"""LOCAL TEST DOUBLE for the Mistral API (chat only). Lets the whole stack be exercised without a real key.
It is NOT a model: it returns canned JSON shaped like the real prompts expect."""
import json
from http.server import BaseHTTPRequestHandler, HTTPServer


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _read_body(self):
        if self.headers.get("Transfer-Encoding", "").lower() == "chunked":  # Java's HTTP client may stream
            data = b""
            while True:
                size = int(self.rfile.readline().strip() or b"0", 16)
                if size == 0:
                    self.rfile.readline()
                    return data
                data += self.rfile.read(size)
                self.rfile.readline()
        return self.rfile.read(int(self.headers["Content-Length"]))

    def do_POST(self):
        body = json.loads(self._read_body())
        user = body["messages"][-1]["content"]
        if "fix proposal" in user:
            out = {"originalProblem": "Requests are not authenticated", "rootCause": "No JWT resource server configured",
                   "suggestedSolution": "Enable the OAuth2 resource server",
                   "dependencies": ["org.springframework.boot:spring-boot-starter-oauth2-resource-server (Maven)"],
                   "changes": [{"fileName": "application.yml", "language": "yaml", "partial": False, "isExample": False,
                                "after": "spring:\n  security:\n    oauth2:\n      resourceserver:\n        jwt:\n          issuer-uri: ${ISSUER_URI}\n",
                                "description": "Validate incoming JWTs"}],
                   "explanation": "The service now rejects unauthenticated calls.",
                   "implementationSteps": ["Add the dependency", "Set ISSUER_URI"],
                   "testingRecommendations": ["Expect 401 without a token"], "evidenceIds": ["E1", "E99"]}
        else:
            out = {"score": 58, "summary": "Mock analysis (test double, not a real model).",
                   "risks": [{"title": "No rate limiting at the gateway", "category": "Security", "severity": "High",
                              "description": "Clients can send unlimited requests.", "rootCause": "No limiter filter",
                              "whyItExists": "Gateway routes have no RequestRateLimiter", "impact": "Denial of service",
                              "recommendedSolution": "Add a RequestRateLimiter filter", "evidenceIds": ["E1", "E2", "E99"]},
                             {"title": "Single shared database", "category": "Data", "severity": "Medium",
                              "description": "d", "rootCause": "r", "whyItExists": "w", "impact": "i",
                              "recommendedSolution": "Database per service", "evidenceIds": []}]}
        resp = json.dumps({"choices": [{"message": {"content": json.dumps(out)}}]}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(resp)


HTTPServer(("0.0.0.0", 9911), H).serve_forever()
