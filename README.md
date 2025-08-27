# FraudGuard — External AI Fraud Mitigation Brain for Bank of Anthos

## One-line pitch

Add an intelligent, explainable, agentic fraud-mitigation layer to Bank of Anthos that watches transactions, scores risk with Gemini + rules, acts via the Bank API, orchestrates multi-step workflows across agents, and surfaces human-explainable rationales and audit logs — all deployed to GKE.

## Motivation / Judges hook

*   Demonstrates GKE + agentic AI integration without touching core app code.
*   Uses Gemini for reasoning/explanations and MCP/ADK-style agent patterns for safe, modular orchestration.
*   Has measurable outcomes (reduction of fraudulent transactions accepted in demo flow) and clear production-ready guardrails (human approval for destructive ops, rollback paths).
*   (Starter apps and hackathon requirements: used Bank of Anthos / Online Boutique as allowed starter apps).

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
    > You are FraudGuard Decision Agent. Your job is to analyze a JSON transaction context and return a VALID JSON object (no markdown, no extra text) with fields: transaction_id, risk_score (float 0..1), decision (ALLOW/HOLD/ESCALATE/REJECT), explanation (single sentence), confidence (0..1), action (object). Keep explanation short and mention the top 1-3 reasons. If uncertain, set decision to ESCALATE and confidence < 0.6.
*   **User content (the context)**
    > User: Here is the MCP context for transaction: <paste MCP context JSON>
    > Return result JSON only. Validate numeric ranges: risk_score in 0..1; confidence in 0..1.
*   (Use the genai client or HTTP API to call Gemini with these messages. Save prompt_id from response for audit.)
*   Cite Gemini docs for API usage.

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

### Transaction event (published by Event Router)

```json
{
  "id": "txn_123456789",
  "timestamp": "2025-09-01T12:34:56Z",
  "amount": 950.00,
  "currency": "USD",
  "from_account": "acct_abc",
  "to_account": "acct_xyz",
  "merchant": "merchant_45",
  "geo": {"country": "PK", "city": "Karachi", "ip": "1.2.3.4"},
  "device": {"fingerprint": "dfp_xyz", "user_agent": "..."},
  "metadata": {}
}
```

### Perception → Decision context sent to MCP (MCP payload shape is implementation-specific; keep JSON)

```json
{
  "context_id": "ctx_txn_123456789",
  "transaction": { "...above txn..." },
  "account_history": [
    {"txn_id":"txn_old_1", "amount": 10.0, "time": "2025-08-30T10:00:00Z", "outcome": "allowed"},
    "..."
  ],
  "derived_features": {
    "avg_txn_7d": 120.5,
    "txn_count_24h": 8,
    "ip_velocity_score": 0.92
  }
}
```

### Decision Agent structured output (JSON)

```json
{
  "transaction_id": "txn_123456789",
  "risk_score": 0.92,
  "decision": "HOLD",
  "action": {"type": "place_hold", "hold_id": "hold_987"},
  "explanation": "Large amount from new device plus high IP velocity. Behavior matches stolen-card pattern; recommended hold and manual review.",
  "confidence": 0.86,
  "suggested_tags": ["stolen_card", "new_device"],
  "audit": {"model": "gemini-2.5-flash", "prompt_id": "p_20250901_001"}
}
```

### A2A message envelope

```json
{
  "a2a_version": "1.0",
  "from_agent": "decision-agent-1",
  "to_agent": "executor-agent-1",
  "message_type": "ACTION_REQUEST",
  "payload": { "...structured output..." },
  "message_id": "msg_0001",
  "timestamp": "2025-09-01T12:34:58Z"
}
```

## Example code snippets (skeletons)

### Decision agent (minimal, Python, sync example)

```python
# decision_agent.py (skeleton)
import os, json, requests
from genai import Client  # google genai client

GEMINI_KEY = os.getenv("GEMINI_API_KEY")
client = Client(api_key=GEMINI_KEY)

def call_gemini(context_json):
    system = {"role":"system","content":"You are FraudGuard Decision Agent ..."}
    user = {"role":"user","content": json.dumps(context_json)}
    response = client.models.generate_content(model="gemini-2.5-flash", contents=user["content"])
    text = response.text  # depends on client API
    # parse JSON
    result = json.loads(text)
    return result
```

(Expand to full Flask/FastAPI service with endpoints /health and /handle_ctx.)

### Executor agent (example)

```python
# executor_agent.py (skeleton)
import requests, os, json
MCP_URL = os.getenv("MCP_ENDPOINT", "http://mcp.svc.cluster.local:8080")
BANK_API_URL = os.getenv("BANK_API_URL", "http://bank-api.bank.svc.cluster.local")
GEMINI_SECRET = os.getenv("GEMINI_API_KEY")
def place_hold(txn_id, hold_duration_minutes=60):
    # call Bank API via MCP or direct
    resp = requests.post(f"{BANK_API_URL}/transactions/{txn_id}/hold", json={"duration":hold_duration_minutes})
    return resp.json()
```

### Dockerfile (single-template for agents)

```dockerfile
FROM python:3.11-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt
COPY . .
ENV PYTHONUNBUFFERED=1
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8080"]
```

### requirements.txt for agents:

```
fastapi
uvicorn[standard]
requests
genai
google-cloud-pubsub  # or redis
pydantic
opentelemetry-api
opentelemetry-sdk
```

## Kubernetes manifests (copy/paste skeletons)

### Namespace

```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: agents
```

### Gemini secret

```yaml
apiVersion: v1
kind: Secret
metadata:
  name: gemini-secret
  namespace: agents
type: Opaque
stringData:
  api_key: "GEMINI_API_KEY_PLACEHOLDER"
```

### Decision Agent Deployment + Service (example)

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: decision-agent
  namespace: agents
spec:
  replicas: 2
  selector:
    matchLabels:
      app: decision-agent
  template:
    metadata:
      labels:
        app: decision-agent
    spec:
      serviceAccountName: fraud-agents-sa
      containers:
      - name: decision
        image: gcr.io/YOUR_PROJECT/decision-agent:latest
        env:
        - name: GEMINI_API_KEY
          valueFrom:
            secretKeyRef:
              name: gemini-secret
              key: api_key
        - name: MCP_ENDPOINT
          value: "http://mcp.agents.svc.cluster.local:8080"
        ports:
        - containerPort: 8080
        resources:
          requests:
            cpu: "250m"
            memory: "256Mi"
          limits:
            cpu: "1"
            memory: "1Gi"
---
apiVersion: v1
kind: Service
metadata:
  name: decision-agent
  namespace: agents
spec:
  selector:
    app: decision-agent
  ports:
    - port: 8080
      targetPort: 8080
```

### HorizontalPodAutoscaler (example)

```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: decision-hpa
  namespace: agents
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: decision-agent
  minReplicas: 1
  maxReplicas: 5
  metrics:
  - type: Resource
    resource:
      name: cpu
      target:
        type: Utilization
        averageUtilization: 60
```

### ServiceAccount & RBAC notes

Create `fraud-agents-sa` with minimal permissions: only call Bank APIs via ClusterIP Service + access secrets. Disallow broad `cluster-admin`. If you must trigger K8s operations, give a separate `operator-sa` with tightly-scoped RBAC for a specific namespace and only `patch`/`scale` verbs.

### CI/CD (GitHub Actions) — skeleton

`.github/workflows/ci-cd.yml`:

```yaml
name: Build and Deploy to GKE
on: [push]
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Set up Cloud SDK
        uses: google-github-actions/setup-gcloud@v1
        with:
          project_id: ${{ secrets.GCP_PROJECT }}
          service_account_key: ${{ secrets.GCP_SA_KEY }}
      - name: Build images
        run: |
          gcloud builds submit --tag gcr.io/$GCP_PROJECT/decision-agent:latest ./agents/decision
      - name: Deploy to GKE
        run: |
          kubectl apply -f k8s/agents/namespace.yaml
          kubectl apply -f k8s/agents/decision-deployment.yaml
```

(You can swap in Cloud Build config if preferred.)

## Observability & Monitoring (what to display in demo)

*   **Dashboard tiles**: transactions processed per minute, average decision latency (ms), risk_score distribution hist (0–1), number of holds placed, operator approvals/denials.
*   **Traces**: show a trace for a high-risk txn through Perception → Decision → Executor with durations.
*   **Logs**: store audit logs with `prompt_id`, `model_version`, `decision`, `confidence`.

## Human-in-the-loop & Safety

*   Require operator approval for `decision == ESCALATE` or when `risk_score` > 0.9 AND `amount` > $X.
*   Executor should default to non-destructive operations unless a signed operator token is present.
*   Keep a time-limited hold (e.g., 60 minutes) and auto-release if not escalated.
*   Maintain immutable audit logs with `prompt_id` + `model_version` for reproducibility.

## Test plan & test data (quick)

*   Unit tests for JSON schema validator (decision outputs).
*   Integration test: mock Bank API + MCP server — push synthetic transactions:
    *   Low-risk normal transaction → expect ALLOW
    *   Stolen-card pattern (new device + high IP velocity + amount > threshold) → expect HOLD or ESCALATE
*   Load test: replay 1k TPS to ensure autoscaling triggers and HPA works.

## Security & secrets

*   Store Gemini keys in Kubernetes Secrets and optionally in KMS (Cloud KMS) / Secret Manager.
*   Use Workload Identity / service accounts for GKE rather than embedding service account keys.
*   Least-privilege RBAC for agent service accounts.
*   Rate-limit model calls (to avoid runaway cost).
# Project-GKE
