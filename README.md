# 🛡️ MicroGuard AI — RAG-Powered Architecture Risk Reviewer

MicroGuard AI is a cloud-native microservices platform where users submit their distributed-system architecture and receive a **structured, evidence-grounded security risk report** plus **AI-generated code fixes** for each detected risk.

Analysis is grounded with **Retrieval-Augmented Generation (RAG)**: a Python FastAPI service retrieves passages from a ChromaDB knowledge base of official documentation (OWASP cheat sheets, Spring Security / Boot / Cloud Gateway / Config / Kafka, Redis security, microservices.io patterns) and passes them to **Mistral AI**.

---

## ✨ Features

- **RAG-grounded risk reports** — score, severity, root cause, impact and references. Pydantic-validated output; citations are verified against the passages actually retrieved.
- **AI code fixes** — per detected risk, *Generate fix* produces a Java / Spring Boot / YAML proposal with a before/after view, copy/download and saved history. Fixes are **suggestions for human review — never executed or applied automatically.**
- **Basic / Advanced modes** — Basic takes services, databases and communication pattern. Advanced adds framework, language, version, auth mechanism and validated config/source file uploads (secrets are redacted before analysis).
- **Graceful degradation** — if the GenAI service is unavailable, the original Mistral-based analysis still runs.
- **Async, event-driven pipeline** — Apache Kafka decouples submission from analysis.
- **Per-user history** — projects, reports and fix history are stored per user with owner checks on every endpoint.
- **Secure login** — Google SSO through Keycloak (OAuth2 / JWT validated at the gateway).

---

## 🧱 Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Angular, TypeScript |
| Backend | Java 17, Spring Boot, Spring Cloud (Eureka, Config Server, API Gateway) |
| GenAI service | Python, FastAPI, ChromaDB, Mistral AI |
| Messaging | Apache Kafka |
| Databases | PostgreSQL, MongoDB |
| Auth | Keycloak, OAuth2, Google SSO |
| Deployment | Docker, Docker Compose, Nginx (GCP VM guide included) |

---

## 🏗 Architecture

```
Browser → nginx → Angular (static)
                → /api  → API Gateway → User / Architecture / AI-Analysis services
                → /auth → Keycloak
Architecture Service → Kafka → AI-Analysis Service → GenAI service (FastAPI) → ChromaDB + Mistral
```

Only nginx is exposed publicly; all other containers sit on an internal Docker network.

**Repository layout**

| Path | Purpose |
|---|---|
| `microguard-frontend/` | Angular app |
| `MicroGuardAImicroservices/` | Spring services: config, eureka, gateway, user, architecture, ai-analysis |
| `genai-service/` | FastAPI RAG service and knowledge base (`knowledge_base/sources.json` lists sources and licences) |
| `keycloak/`, `nginx/`, `postgres/` | Identity, reverse-proxy and DB setup |
| `tests/` | End-to-end test |

---

## ▶️ Run with Docker

Prerequisites: Docker and Docker Compose, a Mistral API key, and (for real logins) Google OAuth2 credentials.

```bash
cp .env.example .env           # fill in passwords, MISTRAL_API_KEY, GENAI_INTERNAL_TOKEN (never commit .env)
docker compose up -d --build   # only nginx is published (HTTP_PORT, default 80)
docker compose ps              # wait until everything is "healthy"
```

Open `PUBLIC_BASE_URL` (default `http://localhost`). Data persists in the `postgres_data`, `mongo_data`, `kafka_data` and `chroma_data` volumes. Config-server property files contain only `${PLACEHOLDERS}`; real values come from `.env`.

**Without a Mistral key** (canned model, real wiring):
```bash
docker compose -f docker-compose.yml -f docker-compose.test.yml up -d --build
python tests/e2e/run_e2e.py http://localhost:<HTTP_PORT>
```
The Keycloak realm needs a Google identity provider added by an admin for real logins; the test override ships throw-away test users.

---

## 🧭 Usage

1. Open the app and sign in with Google via Keycloak.
2. Choose **Basic** or **Advanced** mode and describe your architecture (optionally upload config/source files).
3. Run the analysis and open the risk report.
4. Click **Generate fix** on any risk to get a before/after code proposal.
5. Revisit past reports and fixes from the dashboard.

---

## 🧪 Tests

```bash
cd genai-service && pip install -r requirements.txt && python -m pytest
cd MicroGuardAImicroservices/architectureservice && mvn test -Dtest=UploadValidatorTest
cd MicroGuardAImicroservices/aianalysisservice  && mvn test -Dtest='ArchitectureEventTest,AIServiceTest,RemediationServiceTest,GenAIClientTest'
cd microguard-frontend && npx ng build
```

---

## 📚 More docs

- `MICROGUARD_AI_2.0_DOCUMENTATION.md` — full documentation
- `MICROGUARD_AI_2.0_GENAI_GUIDE.md` — GenAI / RAG guide
- `GCP_VM_DEPLOYMENT_GUIDE.md` — deploying to a GCP VM

---

## 🙌 Acknowledgements

Spring Boot • Spring Cloud • Apache Kafka • Angular • FastAPI • ChromaDB • Keycloak • Mistral AI • MongoDB • PostgreSQL
