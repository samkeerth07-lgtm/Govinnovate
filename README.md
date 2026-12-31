# GOVINNOVATE AI Platform

GOVINNOVATE is a full-stack government innovation and startup-pilot orchestration platform built with **FastAPI + SQLAlchemy** (`backend/`) and **React + TypeScript + Vite** (`frontend/`). It enables public-sector officials to define innovation challenges, match verified startups, manage pilot execution checkpoints and KPI telemetry, and conduct structured post-pilot scale decisions.

---

## Key Capabilities

- **Challenge Design & Readiness Workflow**: Capture problem statements, generate structured objectives and domain KPIs, and track 9-point readiness approvals (budget, legal, IPR/data, stakeholder, review board) before publishing.
- **Hybrid Startup Discovery & Ranking**: Combines corpus **TF-IDF vector cosine similarity**, weighted domain/capability/readiness/budget scoring, and optional **OpenAI embeddings + LLM semantic reranking**. Includes a full searchable **Verified Startup Directory**.
- **Pilot Execution & Telemetry Ingestion**: Invitation workflow (`government` ↔ `pilot` roles), scheduled checkpoints with evidence upload/review, downloadable KPI CSV templates, CSV telemetry ingestion (`POST /api/pilots/{pilot_id}/data`), and manual KPI measurement logging.
- **Evaluation & Procurement Decision Support**: Combines auditable quantitative scoring (KPI achievement, milestones, data quality, open issues) with AI-assisted or deterministic fallback evaluation summaries and scale/retest/stop recording.
- **URL-Based SPA Routing & Read-Only Demo Mode**: Supports History API deep links (`/dashboard`, `/challenges`, `/challenges/:id`, `/startups`, `/pilots/:id`, `/pilots/:id/evaluation`, `/reports`, `/settings`) and a configurable one-hour read-only `/demo` session (see [`DEMO.md`](./DEMO.md)).

---

## AI & Fallback Transparency

Every AI-assisted workflow explicitly reports whether it ran in **live AI mode** or **deterministic fallback mode** so operators always know how outputs were produced:

| Feature | Live AI Mode (`OPENAI_API_KEY` configured) | Deterministic Fallback Mode (Offline / API unavailable) |
| --- | --- | --- |
| **Challenge Analysis** (`POST /api/challenges/analyze`) | OpenAI / OpenRouter chat model (`gpt-4o-mini` default) extracts problem profile, objectives, and KPIs (`ai_generated: true`, `analysis_mode: "ai"`). | Keyword/domain rule engine generates structured profile and domain KPI templates (`ai_generated: false`, `analysis_mode: "fallback"`). |
| **Startup Matching** (`GET /api/challenges/{id}/matches`) | Optional OpenAI embeddings + LLM semantic reranking blended with TF-IDF cosine similarity and weighted domain scoring (`matching_mode: "ai_hybrid"`). | Local corpus TF-IDF vector cosine similarity + semantic alias and weighted domain/capability scoring (`matching_mode: "vector_rule_fallback"`). |
| **Pilot Evaluation** (`POST /api/pilots/{id}/evaluate`) | Quantitative composite score + LLM executive summary, key findings, and risk factors (`evaluation_mode: "ai"`). | Quantitative composite score + data-grounded summary citing actual measured KPIs, data sources, milestones, and open issues (`evaluation_mode: "fallback"`). |

> **Note on Demo Dataset**: The bundled startup dataset (`backend/data/startups.csv`) contains synthetic demo startup profiles (`299` active startups after excluding `ST-0001`). Real pilot KPI measurements can be ingested via CSV upload or manual entry in the Pilot Dashboard.

---

## Project Structure

```text
GOVINNOVATE/
├── README.md
├── DEMO.md                          # Read-only /demo deployment & local setup guide
├── backend/
│   ├── app/
│   │   ├── main.py                  # FastAPI routes, auth middleware, pilot/evaluation endpoints
│   │   ├── models.py                # SQLAlchemy ORM models
│   │   ├── database.py              # SQLite / PostgreSQL engine & session config
│   │   ├── ai_service.py            # OpenAI/OpenRouter integration + deterministic fallbacks
│   │   ├── matching_service.py      # TF-IDF vector similarity + hybrid startup ranking
│   │   └── auth_credentials.py      # Seeded demo credential lookup
│   ├── data/
│   │   ├── startups.csv             # Seeded startup catalog
│   │   ├── government_users.csv     # Seeded government accounts
│   │   ├── pilot_users.csv          # Seeded pilot coordinator accounts
│   │   └── pilot_evidence_demo.csv  # Sample pilot KPI CSV format
│   ├── tests/
│   │   └── test_api.py              # Pytest API & demo-access tests
│   └── requirements.txt
└── frontend/
    ├── src/
    │   ├── App.tsx                  # Root shell, auth bootstrap, URL router integration
    │   ├── lib/
    │   │   ├── api.ts               # Fetch client & shared TypeScript API types
    │   │   ├── router.ts            # History API route parser & path builder
    │   │   └── iconMapping.ts
    │   ├── components/              # Sidebar (with WebSocket notifications) & BackButton
    │   └── screens/                 # Dashboard, Challenges, StartupDiscovery, PilotDashboard, EvaluationScale, Reports, Settings
    ├── scripts/start-dev.mjs        # Combined backend + frontend dev launcher
    ├── package.json
    └── vite.config.ts
```

---

## Prerequisites

- **Python** 3.11+
- **Node.js** 18+ and **npm** (or **pnpm**)
- Optional: An **OpenAI** or **OpenRouter** API key for live AI analysis, embeddings/reranking, and AI evaluation summaries.

---

## Quick Start (Local Development)

### 1. Backend Setup

```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Create or verify `backend/.env`:

```env
# Leave as placeholder or omit to use local SQLite (backend/govinnovate.db)
DATABASE_URL=YOUR_POSTGRES_CONNECTION_STRING

# Optional: OpenAI or OpenRouter API key (falls back deterministically if omitted)
OPENAI_API_KEY=YOUR_OPENAI_OR_OPENROUTER_KEY
OPENAI_BASE_URL=https://openrouter.ai/api/v1
OPENAI_MODEL=openai/gpt-4o-mini
```

### 2. Frontend Setup

```powershell
cd frontend
npm install
```

### 3. Run Both Servers Together

From `frontend/`:

```powershell
npm run dev
```

This runs [`frontend/scripts/start-dev.mjs`](frontend/scripts/start-dev.mjs), which starts the FastAPI backend on `http://127.0.0.1:8000`, waits for `/health`, and starts the Vite dev server on `http://localhost:8443`.

To run them separately:

```powershell
# Terminal 1 (from backend/)
.\venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload

# Terminal 2 (from frontend/)
npm run dev:frontend
```

---

## Environment Variables

| Variable | Location | Description |
| --- | --- | --- |
| `DATABASE_URL` | Backend | SQLAlchemy DB URL. Defaults to `sqlite:///./govinnovate.db` when unset or `YOUR_*`. |
| `OPENAI_API_KEY` | Backend | OpenAI (`sk-...`) or OpenRouter (`sk-or-...`) API key. |
| `OPENAI_BASE_URL` | Backend | Optional custom OpenAI-compatible base URL. |
| `OPENAI_MODEL` | Backend | Chat model name (defaults to `gpt-4o-mini` or `openai/gpt-4o-mini`). |
| `OPENAI_EMBEDDING_MODEL` | Backend | Optional embedding model (defaults to `text-embedding-3-small` on OpenAI). |
| `GOVINNOVATE_AUTH_SECRET` | Backend | HMAC signing secret (32+ chars required when enabling `/demo`). |
| `GOVINNOVATE_DEMO_ENABLED` | Backend | Set to `true` to enable read-only `/demo` access (see [`DEMO.md`](./DEMO.md)). |
| `CORS_ORIGINS` | Backend | Comma-separated allowed frontend origins. |
| `VITE_API_BASE_URL` | Frontend | Backend API base URL (defaults to `http://127.0.0.1:8000`). |

---

## Demo Accounts & Read-Only Mode

Seeded local accounts (defined in `backend/data/government_users.csv` and `backend/data/pilot_users.csv`):

- **Government Officer**: `gov.officer1@govinnovate.demo` / `Gov@12345`
- **Pilot Coordinator**: `pilot1@govinnovate.demo` / `Pilot@12345`

For read-only public demo links (`/demo`), follow the security and environment instructions in [`DEMO.md`](./DEMO.md).

---

## Running Tests & Build Verification

### Backend Tests (`pytest`)

```powershell
cd backend
.\venv\Scripts\python.exe -m pytest tests/
```

### Frontend Typecheck & Production Build

```powershell
cd frontend
npx tsc --noEmit
npm run build
```
