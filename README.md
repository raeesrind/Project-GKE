# FraudGuard

FraudGuard is an external AI fraud mitigation brain for Bank of Anthos.

## One-line pitch

Add an intelligent, explainable, agentic fraud-mitigation layer to Bank of Anthos that watches transactions, scores risk with Gemini + rules, acts via the Bank API, orchestrates multi-step workflows across agents, and surfaces human-explainable rationales and audit logs — all deployed to GKE.

## Motivation / Judges hook

*   Demonstrates GKE + agentic AI integration without touching core app code.
*   Uses Gemini for reasoning/explanations and MCP/ADK-style agent patterns for safe, modular orchestration.
*   Has measurable outcomes (reduction of fraudulent transactions accepted in demo flow) and clear production-ready guardrails (human approval for destructive ops, rollback paths).

(Starter apps and hackathon requirements: used Bank of Anthos / Online Boutique as allowed starter apps).

## User Flows (3 key flows)

*   **Normal transaction (no fraud)**: Transaction -> Event Router -> Perception -> Decision says allow -> Executor does nothing -> transaction posted -> dashboard logs allowed with Gemini explanation.
*   **Fraud suspected (auto-hold)**: Transaction -> Perception -> Decision returns hold with risk=0.92 -> Executor calls Bank API via MCP to place temporary hold -> case created in cases service -> operator notified -> operator views explanation and either release or escalate.
*   **Operator-driven Kubernetes fix (kubectl-ai demo)**: Operator types: “scale fraud-executor to 4 replicas” -> kubectl-ai suggests safest kubectl apply manifest -> operator reviews and confirms -> system executes.

## Architecture

**Namespaces**: bank (starter app), agents, infra.

**Components**:

*   **Starter app — Bank of Anthos** running unchanged in bank namespace.
*   **Event Router (Infra)** — Lightweight adapter that listens to Bank events (webhooks / poller) and publishes to Pub/Sub (GCP) or Redis Streams.
*   **Perception Agent (Deployment)**: normalizes transaction events, extracts features, fetches contextual data via MCP (account history, device, location), computes embeddings for similarity lookups (optional).
*   **Decision Agent (Deployment)**: calls Gemini to produce risk score + recommended action (allow/hold/flag), plus an explanation text. Uses a structured output format (JSON). Uses fallback rule engine if Gemini unavailable. ADK-style orchestration recommended.
*   **Executor Agent (Deployment)**: calls Bank of Anthos APIs (via MCP) to apply holds, create investigator tickets in a cases service, and send alerts to operators.
*   **Orchestrator / A2A Broker (Deployment)**: routes messages between agents via A2A messages and Pub/Sub; handles retries/timeouts and human approvals.
*   **MCP Server (Deployment)**: single MCP instance in agents namespace to store context windows and standardize tool access. (Use existing MCP server implementation or minimal container that proxies context + tool calls).
*   **kubectl-ai (demo)**: a demo pod/user flow where an operator types human intent (natural language) and kubectl-ai suggests a safe Kubernetes operation (scale a worker, restart a failing pod). Use this to demonstrate safe ops with human confirmation.
*   **Observability**: Cloud Monitoring / Prometheus / Grafana and tracing (OpenTelemetry) to show transaction flows, agent timings, and decision distributions.
*   **Web UI Dashboard (optional)**: simple React app that lists flagged transactions, agent explanations, case statuses, and an operator approve/reject button.

## Tech Stack

*   **GKE (cluster + namespaces)** — required by hackathon.
*   **Google Gemini API** for reasoning and explainability.
*   **Model Context Protocol (MCP) server** as context bridge.
*   **Agent Development Kit (ADK) patterns** (agent structure, evaluation harness) — optional but recommended.
*   **A2A messaging** (HTTP/gRPC + Pub/Sub or Redis) for agent-to-agent choreography.
*   **kubectl-ai** for Kubernetes intent demo.
*   **Docker, Cloud Build / GitHub Actions, Container Registry (GCR / Artifact Registry)**
*   **Python 3.11 for agents** (fast to scaffold) — libraries: Flask / FastAPI, genai (or google genai client), requests, aiohttp, redis / google-cloud-pubsub.
*   Optional small **SQL or Firestore** for audit logs.
*   **OpenTelemetry** for traces.
