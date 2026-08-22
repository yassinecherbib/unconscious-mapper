# Architecture

## System shape

```text
Browser
  │ Supabase browser session + bearer token
  ├── Next.js frontend (Vercel)
  │     ├── public/auth routes
  │     ├── protected journal/detail/map/chat routes
  │     └── proxy.ts: claim validation, cookie refresh, route guards
  │
  └── FastAPI backend (Render)
        ├── validates bearer token with Supabase Auth
        ├── reads/writes user-scoped rows through RLS
        ├── calls Gemini for amplification and analysis
        └── updates graph, unlock, and longitudinal state

Supabase Auth + Postgres/RLS
```

## Frontend responsibilities

- Server components decide whether a visitor sees the landing page or dashboard shell.
- `frontend/proxy.ts` is the session refresh boundary. It uses `getClaims()`, copies refreshed cookies to redirects, and forwards Supabase no-cache headers.
- `frontend/lib/supabase/server.ts` creates cookie-backed server clients.
- `frontend/lib/supabase/client.ts` creates the browser client for login, registration, logout, and bearer-token acquisition.
- `frontend/lib/api.ts` is the only frontend API wrapper. It adds the current access token and a request timeout.
- Dashboard pages own loading, empty, consent, failure, retry, and success states.
- The map owns D3 force/zoom/selection behavior; React owns the surrounding shell and inspector.

## Authentication flow

1. The browser calls Supabase `signInWithPassword` or `signUp`.
2. Login requires `data.session` and then performs a hard navigation to `/journal`.
3. With email confirmation enabled, registration may return no session; the UI displays a confirmation state instead of redirecting.
4. The request reaches `proxy.ts`; Supabase claims are validated and refreshed cookies are attached to the response.
5. The dashboard layout uses the verified `sub` claim to load the user profile.
6. Server-side dashboard routes are dynamic and are not ISR-cached.

Never authorize using `getSession()` on the server. Client-side `getSession()` is used only to obtain the current bearer token for API calls.

## Entry and analysis flow

1. `POST /entries` checks consent and rate limits, stores the raw entry, and returns amplification questions.
2. The user submits associations through `POST /entries/amplify`.
3. The backend is idempotent: completed analysis is returned rather than recomputed.
4. Gemini output is parsed and validated against Pydantic models.
5. Failures are stored as retryable analysis failures while the entry remains available.
6. Successful analysis updates symbol edges, optional longitudinal analysis, and unlock progress.

## Data and graph semantics

- `profiles` stores identity, entry count, first-entry date, consent version/time, and chat unlock state.
- `entries` stores the raw experience, entry type, authored associations, and JSON analysis result.
- `symbol_edges` stores user-scoped co-occurrence edges and entry IDs.
- The graph service derives nodes from analyzed entries and edges from symbol co-occurrence/attribution data.
- The frontend preserves quantitative node sizing, archetype grouping, edge meaning, zoom, selection, unattributed filtering, and keyboard selection.

## Failure boundaries

- AI provider failure does not delete the entry.
- Graph-edge failure is logged and does not fail entry completion.
- Longitudinal analysis failure is isolated from the main entry response.
- Expired/invalid bearer tokens return an auth error and the frontend asks the user to sign in again.
- The frontend aborts stalled auth/API requests and restores interactive controls.

## Compatibility contract

Do not change `Entry`, `AnalysisResult`, `GraphData`, `UnlockProgress`, existing API method signatures, Supabase table names, or the 7-entry/7-day unlock rule without an explicit product and migration plan.
