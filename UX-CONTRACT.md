# Nocturnal Archive UX Contract

## Scope

This rebuild changes presentation and interaction ergonomics only. Backend behavior, Supabase authentication, database schema, API routes, domain models, analysis fields, entry ordering, unlock rules, and graph meanings remain authoritative and unchanged.

## Sources of Truth

1. `unconscious_analysis_architecture_v4.md` defines product boundaries and psychological framing.
2. `AGENT_RULES.md` defines repository and safety constraints.
3. `frontend/lib/api.ts` defines frontend API signatures and shared data types.
4. `frontend/app/globals.css` owns runtime design tokens and shared component states.
5. This document records preserved workflows and UX ownership.

## Preserved Workflows

### Root and authentication

- Authenticated access to `/` redirects to `/journal`.
- Unauthenticated access to `/` shows the public landing.
- Registration and login keep their existing Supabase calls and successful redirect to `/journal`.
- Sign-out keeps the existing server action and redirects to `/login`.

### Journal entry

1. Load existing entries in the current API order.
2. Load the authoritative AI processing disclosure.
3. Record disclosure consent with the provided consent version.
4. Choose `dream`, `psychedelic`, or `meditation` and submit raw text.
5. If amplification questions are returned, collect personal associations or explicitly skip to defaults.
6. Submit amplification with the existing entry ID.
7. Preserve timeout, retryable analysis failure, and non-retryable failure meanings.
8. On success, prepend the entry and navigate to its dossier.

### Analysis dossier

- The raw entry is always primary and remains visible when analysis fails.
- All returned fields remain available: Jungian summary, integration-risk advisory and flags, ego-strength signal, lysis assessment, compensation axis, symbols, archetypes and confidence, emotions, themes, and connected entries.
- Risk copy and semantics are not softened, intensified, or reinterpreted by the UI.

### Living psyche map

- `GraphData`, node and edge meanings, value-based sizing, archetype grouping, unattributed filtering, zoom, selection, tooltip feedback, and D3 ownership are preserved.
- Co-occurrence edges remain solid; attribution edges remain patterned.
- Inspector connections are derived only from already-loaded edges.
- D3 exclusively owns descendants of the graph SVG and clears them before redraw.

### Inner Voice

- Unlock state comes from the server.
- Requirements remain 7 entries across 7 days, shown as two separately labeled measures.
- The unlocked route remains a truthful placeholder; no chat capability is invented.

## Interaction Ownership

- Shared UI primitives own control geometry, focus, pending, disabled, validation, notice, loading, and empty states.
- `DashboardShell` owns the responsive archive index and mobile drawer behavior, including focus containment, Escape dismissal, scroll lock, and focus restoration.
- Route components own their existing fetch and submit state machines.
- `MapPage` owns D3 lifecycle, graph selection, zoom state, and inspector derivation.

## Form Contract

- Forms use `noValidate` and app-owned inline validation.
- Every field has an explicit associated label.
- Errors use `role="alert"` or an appropriate live region and connect via `aria-describedby`.
- Submit moves focus to the first invalid field.
- Password fields expose a named show/hide control.
- Textareas are large enough for the task and do not resize.
- Pending buttons keep their width and prevent duplicate submission.

## Async and State Contract

- Every data surface has loading, error, empty, and populated states where applicable.
- Loading and error surfaces reserve stable geometry.
- Screen updates after unmount are prevented by existing active guards or cleanup.
- Retry actions repeat only the current authorized request.
- No fake data, demo entries, fabricated metrics, medical claims, browser dialogs, or background persistence are added.

## Navigation Contract

- Journal cards use semantic links with a stretched hit area.
- Active navigation is conveyed with `aria-current="page"` and text/border treatment.
- Mobile navigation is a modal drawer with a named close action, focus containment, Escape support, backdrop dismissal, and focus restoration.
- Public CTAs use `/register` for “Begin mapping” and `/login` for “Sign in”.

