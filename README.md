# FraudGuard — External AI Fraud Mitigation Brain for Bank of Anthos

## One-line pitch

Add an intelligent, explainable, agentic fraud-mitigation layer to Bank of Anthos that watches transactions, scores risk with Gemini + rules, acts via the Bank API, orchestrates multi-step workflows across agents, and surfaces human-explainable rationales and audit logs — all deployed to GKE.

## Motivation / Judges hook

*   Demonstrates GKE + agentic AI integration without touching core app code.
*   Uses Gemini for reasoning/explanations and MCP/ADK-style agent patterns for safe, modular orchestration.
*   Has measurable outcomes (reduction of fraudulent transactions accepted in demo flow) and clear production-ready guardrails (human approval for destructive ops, rollback paths).
*   (Starter apps and hackathon requirements: used Bank of Anthos / Online Boutique as allowed starter apps).

## Running Locally

To run this application on your local machine, follow these steps.

### Prerequisites

*   Node.js (v18 or later recommended)
*   npm (usually comes with Node.js)

### Setup & Installation

1.  **Clone the repository:**
    ```bash
    git clone <your-repository-url>
    cd fraudguard
    ```

2.  **Install dependencies:**
    ```bash
    npm install
    ```

3.  **Set up environment variables:**
    Create a new file named `.env` in the root of your project and add the following line. While the app is currently configured to return mock AI responses for the demo, this key is still required by the Genkit framework.
    ```
    GEMINI_API_KEY=YOUR_API_KEY
    ```
    Replace `YOUR_API_KEY` with a valid Google AI Gemini API key if you wish to use the live AI service.

### Running the Development Server

Once the setup is complete, you can start the local development server:

```bash
npm run dev
```

The application will be available at [http://localhost:9002](http://localhost:9002).

## User Flows (3 key flows)

*   **Normal transaction (no fraud)**: Transaction -> Event Router -> Perception -> Decision says allow -> Executor does nothing -> transaction posted -> dashboard logs allowed with Gemini explanation.
*   **Fraud suspected (auto-hold)**: Transaction -> Perception -> Decision returns hold with risk=0.92 -> Executor calls Bank API via MCP to place temporary hold -> case created in cases service -> operator notified -> operator views explanation and either release or escalate.
*   **Operator-driven Kubernetes fix (kubectl-ai demo)**: Operator types: “scale fraud-executor to 4 replicas” -> kubectl-ai suggests safest kubectl apply manifest -> operator reviews and confirms -> system executes.

## Architecture

### Architecture Diagram
```mermaid
flowchart LR
  subgraph bank[bank namespace]
    BOA[Bank of Anthos\n(core services)]
    BOAAPI[(Bank API Service)]
    Events[[Txn Events\n(webhook/poller)]]
  end

  subgraph agents[agents namespace]
    ER[Event Router]
    PA[Perception Agent]
    DA[Decision Agent\n(Gemini + rules)]
    EX[Executor Agent]
    A2A[A2A Broker/Orchestrator]
    MCP[(MCP Server)]
    AUD[(Audit DB)]
  end

  subgraph infra[infra/ops]
    Mon[Prom/Grafana/OTel]
    KAI[kubectl-ai]
  end

  Events -->|publish| ER -->|normalize| PA -->|ctx->| MCP
  MCP --> DA
  DA -->|DECISION_READY| A2A --> EX
  EX -->|actions via| BOAAPI
  EX --> AUD
  PA --> Mon
  DA --> Mon
  EX --> Mon
  A2A --> Mon
  KAI -->|human-approved ops| GKE[(GKE)]

  BOAAPI --- BOA
```

### Components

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

## Agent Responsibilities

### Perception Agent (Python FastAPI)

*   **Responsibilities**:
    *   Subscribe to events (Pub/Sub or Redis).
    *   Validate + enrich events (lookup account profile via Bank API using MCP).
    *   Compute derived features and push context into MCP under `ctx_txn_<id>`.
    *   Publish `PERCEPTION_COMPLETE` message to A2A broker.
*   **Inputs**: raw txn events
*   **Outputs**: MCP context write + A2A `PERCEPTION_COMPLETE`

### Decision Agent (Python, uses Gemini)

*   **Responsibilities**:
    *   Read MCP context for new events.
    *   Construct a system prompt + structured prompt for Gemini to return JSON with risk_score, decision, and explanation.
    *   If Gemini unavailable or low-confidence, run a rule-engine fallback (simple thresholding).
    *   Publish `DECISION_READY` A2A message.
*   **Important**: Use Gemini to generate explainable textual rationales plus structured JSON. Keep output schema strict; validate with a JSON schema.
*   **Suggested Gemini system prompt (short)**:
    > SYSTEM:
You are FraudGuard Decision Agent. Analyze a JSON transaction context and return a VALID JSON object (no markdown) with fields:
transaction_id (string), risk_score (0..1), decision (ALLOW|HOLD|ESCALATE|REJECT), explanation (<=240 chars), confidence (0..1), action (object), suggested_tags (array), audit.model, audit.prompt_id.
If uncertain, use ESCALATE with confidence < 0.6. Keep output strictly valid JSON. Do not include extra text.
*   **User content (the context)**
    > User: Here is the MCP context for transaction. Return result JSON only: <context JSON>

### Executor Agent

*   **Responsibilities**:
    *   Receive `DECISION_READY`, validate, then call Bank API endpoints (via MCP) to place hold / create case / write audit log.
    *   Persist an action result (success/fail) in the audit DB.
    *   Notify operator channel (Slack / email / dashboard).

### Orchestrator / A2A Broker

*   **Responsibilities**:
    *   Accept and route A2A messages.
    *   Enforce retries, TTLs, timeouts, and dead-letter handling.
    *   Handle human approval gates (ex: if `risk_score` > 0.9 but `amount` > 5000 require operator approval).
    *   Provide an API for operator to approve/reject.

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

## Data models / A2A messages

### Transaction event (from Event Router)

```json
{
  "id": "txn_123456789",
  "timestamp": "2025-08-31T12:34:56Z",
  "amount": 950.0,
  "currency": "USD",
  "from_account": "acct_abc",
  "to_account": "acct_xyz",
  "merchant": "merchant_45",
  "geo": {"country": "PK", "city": "Karachi", "ip": "1.2.3.4"},
  "device": {"fingerprint": "dfp_xyz", "user_agent": "Mozilla/..."},
  "metadata": {}
}
```

### Perception → MCP context

```json
{
  "context_id": "ctx_txn_123456789",
  "transaction": { "...txn fields..." },
  "account_history": [
    {"txn_id":"txn_old_1","amount":10.0,"time":"2025-08-30T10:00:00Z","outcome":"allowed"}
  ],
  "derived_features": {
    "avg_txn_7d": 120.5,
    "txn_count_24h": 8,
    "ip_velocity_score": 0.92,
    "new_device": true,
    "amount_z": 3.8
  }
}
```

### Decision Agent output (strict JSON)

```json
{
  "transaction_id": "txn_123456789",
  "risk_score": 0.92,
  "decision": "HOLD",
  "action": {"type": "place_hold", "hold_minutes": 60},
  "explanation": "Large amount on new device with high IP velocity.",
  "confidence": 0.86,
  "suggested_tags": ["stolen_card","new_device"],
  "audit": {"model":"gemini-2.5-flash","prompt_id":"p_20250831_001"}
}
```

### A2A envelope

```json
{
  "a2a_version": "1.0",
  "message_id": "msg_0001",
  "timestamp": "2025-08-31T12:34:58Z",
  "from_agent": "decision-agent",
  "to_agent": "executor-agent",
  "message_type": "ACTION_REQUEST",
  "payload": { "...decision JSON above..." }
}
```

## Human-in-the-loop & Safety

*   Human-in-the-loop for ESCALATE or (risk_score>0.9 AND amount > $5k)
*   Time-boxed holds auto-release after 60 minutes if unreviewed
*   Rate limits on model calls and retries with exponential backoff
*   Immutable audit: decision JSON + prompt_id + model version + input hash

## Demo Script (3 minutes)

*   **00:00 – 00:20** Intro slide: “FraudGuard—External AI Brain on GKE (No code changes to Bank of Anthos).”
*   **00:20 – 01:10** Architecture tour (Mermaid diagram). Emphasize agents namespace, A2A, MCP, HPA.
*   **01:10 – 01:50** Live flow (normal): trigger a normal txn → dashboard shows ALLOW with Gemini explanation and trace (Perception→Decision latency).
*   **01:50 – 02:30** Live flow (fraud): send high-risk txn (new device + big amount) → Decision returns HOLD (0.92) → Executor places temporary hold via Bank API → case appears in UI; show audit log with prompt_id.
*   **02:30 – 02:50** kubectl-ai moment: “scale decision-agent to 4 replicas” → show suggestion → confirm → HPA/replicas update.
*   **02:50 – 03:00** Close with metrics: drop in accepted fraud, P95 latency, and safety guardrails.
