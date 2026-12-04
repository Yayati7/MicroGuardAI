# 🚀 MicroGuard AI — AI-Powered Architecture Reviewer

MicroGuard AI is a cloud-native microservices platform that allows users to submit their distributed system architectures and receive AI-powered security analysis, risk detection, and recommendations. Built with Java Spring Boot, Apache Kafka, Angular, and Mistral AI, MicroGuard simulates real-world backend infrastructure while providing intelligent architecture reviews.

---

## ✨ Features
- 🤖 AI-powered architecture analysis using Mistral API with async processing via Apache Kafka  
- 🧩 Submit microservice architecture details (services, databases, communication patterns)  
- 📂 Per-user project history stored in PostgreSQL (no repeated AI calls)  
- 🔐 Secure Google SSO authentication via Keycloak OAuth2  
- ⚡ Event-driven backend with decoupled communication across 8 microservices  
- 🌐 Service discovery & load balancing via Spring Cloud Eureka  
- 🛠 Centralized configuration management via Spring Cloud Config Server  
- 🚪 API routing & JWT validation via Spring Cloud API Gateway  
- 🗄 Persistent analysis results stored in MongoDB with write-back to PostgreSQL  
- 🎨 Responsive Angular frontend with dark-themed UI and real-time loading states  

---

## 🧱 Tech Stack
**Frontend:** Angular, TypeScript, CSS  
**Backend:** Java, Spring Boot, Spring Cloud (Eureka, Config Server, API Gateway)  
**Messaging:** Apache Kafka, Zookeeper  
**Databases:** PostgreSQL, MongoDB  
**AI:** Mistral API  
**Authentication:** Keycloak, OAuth2, Google SSO  
**Deployment:** Docker, Docker Compose, Nginx, GCP  

---

## 🏗 Architecture Overview
Browser → Nginx → Angular Frontend (SSR)
→ API Gateway → User Service → PostgreSQL
→ Architecture Service → MongoDB + Kafka
→ AI Analysis Service → Mistral API + MongoDB

---

## ⚙️ Prerequisites
- Docker and Docker Compose  
- Node.js (v20.x or higher)  
- Java 17  
- Google OAuth2 credentials  
- Mistral API key  

---

## ▶️ Usage
1. Open the application in your browser  
2. Sign in with your Google account via Keycloak SSO  
3. Fill in your project details — name, services, database, and communication pattern  
4. Click **Run AI Analysis**  
5. View the AI-generated security analysis and recommendations  
6. Return to the dashboard to revisit past analyses without additional API calls  

---

## 🆕 MicroGuard AI 2.0 — RAG-powered risk intelligence & AI code fixes

- **RAG-grounded analysis:** a new Python **FastAPI GenAI service** (`genai-service/`) retrieves passages from a **ChromaDB** knowledge base of official docs (OWASP cheat sheets, Spring Security / Boot / Cloud Gateway / Config / Kafka, Redis security, microservices.io patterns — see `genai-service/knowledge_base/sources.json` for URLs and licences) and passes them to **Mistral**. The result is a structured, validated report (score, severity, root cause, impact, references). Citations are verified against what was actually retrieved.
- **AI code fixes:** per detected risk, *Generate fix* produces a Java / Spring Boot / YAML proposal with a before/after view, copy/download and saved history. Fixes are **suggestions for human review — never executed or applied automatically.**
- **Basic / Advanced modes:** Basic keeps the original inputs. Advanced adds optional framework, language, version, auth mechanism and validated config/source file uploads (secrets are redacted).
- **Graceful degradation:** if the GenAI service is down, the original Mistral analysis still runs.

```
Browser → nginx → Angular (static)
                → /api  → API Gateway → User / Architecture / AI-Analysis services
                → /auth → Keycloak
Architecture Service → Kafka → AI-Analysis Service → GenAI service (FastAPI) → ChromaDB + Mistral
```

### Run everything with Docker
```bash
cp .env.example .env           # fill in passwords, MISTRAL_API_KEY, GENAI_INTERNAL_TOKEN (never commit .env)
docker compose up -d --build   # only nginx is published (HTTP_PORT, default 80)
docker compose ps              # wait until everything is "healthy"
```
Open `PUBLIC_BASE_URL` (default `http://localhost`). Data lives in the `postgres_data`, `mongo_data`, `kafka_data` and `chroma_data` volumes.
Config-server property files contain only `${PLACEHOLDERS}`; real values come from `.env`.

Local run **without** a Mistral key (canned model, real wiring): `docker compose -f docker-compose.yml -f docker-compose.test.yml up -d --build`, then `python tests/e2e/run_e2e.py http://localhost:<HTTP_PORT>`. The Keycloak realm needs a Google identity provider added by an admin for real logins; the test override ships throw-away test users.

### Tests
```bash
cd genai-service && pip install -r requirements.txt && python -m pytest
cd MicroGuardAImicroservices/architectureservice && mvn test -Dtest=UploadValidatorTest
cd MicroGuardAImicroservices/aianalysisservice  && mvn test -Dtest='ArchitectureEventTest,AIServiceTest,RemediationServiceTest,GenAIClientTest'
cd microguard-frontend && npx ng build
```

---

## 🙌 Acknowledgements
Spring Boot • Spring Cloud • Apache Kafka • Angular • Keycloak • Mistral AI • MongoDB • PostgreSQL  

---

💡 Inspired by real-world microservices deployment patterns and the practical challenges of securing distributed system architectures at scale.
