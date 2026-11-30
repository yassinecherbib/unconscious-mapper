# Unconscious Mapper

**A private journal that maps recurring symbols across dreams, meditations, and visionary experiences.** Record an experience, add your own associations, and see how its themes connect to earlier entries.

## The Nocturnal Archive

| Area | What you can do |
| --- | --- |
| **Journal** | Record an experience and return to previous entries and their analysis. |
| **Amplification** | Answer optional questions about what symbols mean to you before Gemini generates a structured Jungian reading. |
| **Psyche map** | Explore recurring symbols and their connections in an interactive D3 graph drawn from your own journal. |
| **Inner Voice** | Unlock a streaming chat that retrieves related entries through the symbol graph and supplements them with recent context. The gate requires seven analyzed entries and seven elapsed days. |

Interpretations are intended for personal reflection. Journal content is sent to Gemini for AI processing after the app records the user’s consent.

## How an entry becomes part of the map

```mermaid
flowchart LR
    J["Saved journal entry"] --> A["Personal associations"]
    A --> G["Gemini analysis"]
    G --> P["Validated result"]
    P --> M["Symbol graph"]
```

Next.js renders the archive and D3 graph. FastAPI runs the analysis stages, validates model output with Pydantic, and queries Supabase with the requesting user’s token. Supabase Auth and Postgres row-level security scope entries and symbol connections by user. The journal stores the original entry before analysis, so a provider failure can be retried against the saved entry.

## Run locally

Use **Node.js 24**, **Python 3.12+**, a Supabase project, and a Gemini API key. The checked-in [migrations](supabase/migrations) extend an existing Supabase schema. A fresh project needs the baseline `profiles`, `entries`, `symbol_edges`, and supporting database functions before those migrations can run. See the [data model](unconscious_analysis_architecture_v4.md#4-data-model) and [operations guide](docs/OPERATIONS.md).

Copy [`backend/.env.example`](backend/.env.example) to `backend/.env` and set the Gemini and Supabase values. Set `FRONTEND_URL=http://localhost:3000`. Copy [`frontend/.env.example`](frontend/.env.example) to `frontend/.env.local`, supply the Supabase client values, and point `NEXT_PUBLIC_API_URL` to `http://localhost:8000`.

In a PowerShell terminal from the repository root.

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.lock
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

In a second terminal from the repository root.

```bash
cd frontend
npm ci
npm run dev
```

Open [the journal app](http://localhost:3000) or check [the API health endpoint](http://localhost:8000/health).

[Architecture](docs/ARCHITECTURE.md) · [Design system](DESIGN.md) · [Operations and deployment](docs/OPERATIONS.md) · [Backend tests](backend/tests)
