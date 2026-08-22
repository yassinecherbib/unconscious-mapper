# Unconscious Mapper

Unconscious Mapper is a private journaling application for recording dreams, meditations, and visionary experiences; adding personal associations; receiving a structured Jungian interpretation; and exploring recurring symbols as a living graph.

The interface is the **Nocturnal Archive**: a restrained dark archive inspired by Jungian notebooks, analytical diagrams, and mandala structures. The redesign is presentation-only. Authentication, API contracts, database schemas, analysis fields, unlock rules, and graph semantics remain unchanged.

## Product flow

1. **Record** an inner experience.
2. **Interpret** it through optional personal amplification questions and AI analysis.
3. **Connect** recurring symbols in the private psyche map.
4. **Unlock** Inner Voice after at least 7 entries across 7 days.

The analysis is for reflective self-observation. It is not diagnosis, treatment, prediction, or emergency support.

## Repository map

```text
frontend/       Next.js App Router client and server components
backend/        FastAPI API, analysis services, prompts, and tests
supabase/       Database migrations
DESIGN.md       Visual design system and component intent
UX-CONTRACT.md  Preserved workflows, states, and interaction rules
docs/           Architecture and operations runbooks
render.yaml     Render backend service definition
```

## Local development

### Prerequisites

- Node.js 24.x (the production Vercel runtime)
- Python 3.12+
- A Supabase project
- A Gemini API key for live analysis

### Configure environment variables

Frontend: copy `frontend/.env.example` to `frontend/.env.local` and set:

```env
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

Backend: copy `backend/.env.example` to `backend/.env` and set the Gemini key, Supabase URL/key, and the explicit browser-origin allowlist. Separate multiple owned production aliases with commas:

```env
GEMINI_API_KEY=...
ANALYSIS_MODEL=gemini-3.5-flash-lite
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_KEY=your-publishable-or-anon-key
FRONTEND_URL=http://localhost:3000
```

Never commit `.env`, `.env.local`, service-role keys, Gemini keys, or Supabase management tokens.

### Start the services

Backend:

```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

Frontend:

```powershell
cd frontend
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Verify the API with [http://localhost:8000/health](http://localhost:8000/health).

## Verification commands

```powershell
# Frontend
cd frontend
npm run lint
npx tsc --noEmit
npm run build

# Backend (dummy values are enough for unit tests)
cd ..
$env:GEMINI_API_KEY="test"
$env:SUPABASE_URL="https://example.supabase.co"
$env:SUPABASE_KEY="test"
$env:FRONTEND_URL="http://localhost:3000"
backend\.venv\Scripts\python.exe -m pytest
```

The backend suite covers amplification, schema-constrained analysis, entry workflows, and graph construction. Production builds should use the same locked dependencies as CI/Vercel.

## Application routes

| Route | Purpose | Access |
| --- | --- | --- |
| `/` | Public landing; authenticated users redirect to `/journal` | Public/authenticated |
| `/login` | Supabase password sign-in | Anonymous |
| `/register` | Supabase account creation and email confirmation | Anonymous |
| `/journal` | Entry composer and archive | Authenticated |
| `/journal/[id]` | Editorial analysis dossier | Authenticated |
| `/map` | D3 living psyche map | Authenticated |
| `/chat` | Locked/unlocked Inner Voice gate | Authenticated |

The Next.js proxy validates cookie JWT claims with Supabase `getClaims()`, refreshes cookies, preserves no-cache headers, and protects dashboard routes. Do not replace this with authorization based on `getSession()`.

## Backend API

All endpoints except `/health` require a Supabase bearer token. CORS allows exactly `FRONTEND_URL`.

| Method | Endpoint | Behavior |
| --- | --- | --- |
| `GET` | `/health` | Service health and API version |
| `GET` | `/entries` | List the current user’s entries |
| `POST` | `/entries` | Save a new entry and return amplification questions |
| `POST` | `/entries/amplify` | Complete amplification, run analysis, update graph, check unlock |
| `GET` | `/entries/{entry_id}` | Retrieve one owned entry |
| `GET` | `/entries/ai-consent` | Read AI-processing consent status |
| `POST` | `/entries/ai-consent` | Accept the current consent version |
| `GET` | `/entries/unlock/progress` | Return entry/day progress and unlock state |
| `GET` | `/graph` | Return user-scoped D3 nodes and edges |
| `POST` | `/chat/stream` | Stream chat only after the server unlock check passes |
| `GET` | `/chat/longitudinal` | Retrieve the latest longitudinal analysis |

The two-step entry workflow is intentional: the first request stores the raw entry and generates up to three amplification questions; the second request stores associations and finalizes analysis. Analysis failures remain retryable and do not discard the entry.

## Supabase and migrations

Apply migrations in order from `supabase/migrations/`. The security hardening sequence after `20260822031532_harden_auth_and_symbol_functions.sql`:

- `20260822050713_lock_down_profiles_columns.sql` restricts profile writes to consent columns and keeps chat unlocking server-side.
- `20260822050721_validate_analysis_payloads.sql` validates direct analysis RPC payloads against the backend analysis contract.
- `20260822050732_persistent_rate_limits.sql` adds an RLS-protected Postgres rate-limit bucket and atomic RPC.
- `20260822050949_fix_persistent_rate_limits.sql` corrects the atomic upsert and enforces the backend quotas inside the RPC.
- `20260822051333_use_invoker_for_entry_analysis_helpers.sql` keeps non-privileged entry-analysis helpers under caller RLS.

The rate-limit RPC is intentionally `SECURITY DEFINER` because API roles have no direct access to its bucket table; it validates `auth.uid()`, the endpoint, and the fixed quota before writing.

Important invariants:

- All exposed user tables use RLS.
- The backend uses the requesting user’s bearer token for data queries.
- `upsert_symbol_edge` only accepts the authenticated user’s own ID.
- The signup trigger remains `SECURITY DEFINER` because it creates the profile row, but has an empty search path and no public execute grant.
- AI consent is versioned; do not bypass or rewrite the disclosure in the client.

After database changes, run Supabase security and performance advisors. Leaked-password protection is an Auth dashboard setting, not a SQL migration.

## Deployment

The frontend is a Next.js project deployed to Vercel. The backend is a Render web service defined in `render.yaml`.

Production configuration must use:

- `NEXT_PUBLIC_API_URL`: the deployed Render API URL
- `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: the project’s public client values
- Render `FRONTEND_URL`: `https://unconscious-mapper.vercel.app,https://unconscious-mapper-yassinecherbibs-projects.vercel.app` (comma-separated, no trailing slashes)
- Render `SUPABASE_URL`, `SUPABASE_KEY`, and `GEMINI_API_KEY`

Release order:

1. Run lint, TypeScript, frontend build, backend tests, and dependency audit.
2. Apply and verify Supabase migrations and advisors.
3. Deploy/update Render and verify `/health` plus one authenticated API request.
4. Deploy the frontend to Vercel production with protection enabled.
5. Smoke-test login, refresh persistence, consent, entry creation, analysis retry, map, and chat lock.
6. Only then remove Vercel Deployment Protection and make the stable URL public.

Rollback targets are the previous READY Vercel deployment and the previous Render service deployment. Database permission changes should be corrected with a forward migration; keep a reviewed reversal SQL available for emergencies.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for data flow and [docs/OPERATIONS.md](docs/OPERATIONS.md) for the release checklist and incident response.

## Safety and privacy

- Journal content is private to the authenticated Supabase user.
- Never add fabricated entries, testimonials, statistics, medical claims, or demo personal data.
- Treat analysis output as interpretive possibilities, not facts.
- Risk advisories are preserved and should remain visually distinct and semantically explicit.
