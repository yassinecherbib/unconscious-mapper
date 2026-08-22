# Operations runbook

## Environments

| Environment | Frontend | Backend | Purpose |
| --- | --- | --- | --- |
| Local | `http://localhost:3000` | `http://localhost:8000` | Development and tests |
| Production | `https://unconscious-mapper.vercel.app` and `https://unconscious-mapper-yassinecherbibs-projects.vercel.app` | Render URL stored in Vercel environment variables | Public demo |

Do not put production secrets in the repository. Use Vercel/Render secret stores and Supabase project settings.

## Pre-release checklist

- [ ] Working tree is clean and release commit is pushed to `main`.
- [ ] `npm ci` succeeds from `frontend`.
- [ ] Frontend ESLint passes.
- [ ] Frontend TypeScript check passes.
- [ ] Frontend production build passes.
- [ ] Backend tests pass with environment variables supplied.
- [ ] Dependency audit has no unreviewed high-severity issue.
- [ ] Supabase migrations are applied in order.
- [ ] Supabase security advisor has no unresolved function/search-path warnings. The authenticated SECURITY DEFINER notices for `try_unlock_chat`, `finalize_entry_analysis`, and `consume_rate_limit` are intentional: each validates `auth.uid()`, uses an empty search path, and is required to update protected state or an RLS-denied limiter table.
- [ ] Leaked-password protection is enabled in Supabase Auth.
- [ ] Supabase Site URL and redirect allowlist contain the production URL and `/journal`.
- [ ] Render `FRONTEND_URL` contains every owned Vercel production alias as a comma-separated explicit allowlist; never use `*`.
- [ ] Render `/health` returns `{ "status": "ok" }`.
- [ ] An authenticated API request succeeds from the production frontend.

## Smoke test

With Deployment Protection still enabled, test a protected share URL:

1. Open `/login`.
2. Sign in with a valid account and confirm one navigation to `/journal`.
3. Refresh and open `/journal` directly.
4. Open the journal, map, and chat routes.
5. Verify empty/archive states, consent, entry creation, amplification, analysis success, retryable failure, and post-create detail navigation.
6. Confirm graph loading, selection, zoom reset, unattributed filtering, and mobile reflow.
7. Sign out and confirm protected routes return to `/login`.

After smoke testing, disable Vercel Deployment Protection only if all checks pass.

## Monitoring

For the first 30 minutes after a release, inspect:

- Vercel deployment state, runtime errors, and function logs.
- Render health, startup, CORS, and request logs.
- Supabase Auth logs for sign-in failures and refresh errors.
- Supabase security advisor after any migration.

Key symptoms and likely causes:

| Symptom | Likely cause |
| --- | --- |
| Login succeeds then returns to login | Cookie handoff, proxy claims validation, or Supabase network access |
| `free analysis service could not start` | Backend cold start or Gemini provider/configuration issue |
| CORS error | `FRONTEND_URL` does not exactly match the browser origin |
| Entry saved but analysis failed | Gemini timeout/provider/schema failure; use retry |
| Map is empty | No completed analyzed entries or graph API failure |
| Chat remains locked | Fewer than 7 entries, fewer than 7 elapsed days, or profile update failure |

## Rollback

1. Keep or restore Vercel Deployment Protection.
2. Roll Vercel back to the last known READY deployment.
3. Roll Render back to its previous service deployment if API behavior changed.
4. Check Supabase Auth and API logs for the first failing request.
5. Correct database permission changes with a forward migration. Use reversal SQL only after review; do not delete applied migration history.

## Database change procedure

1. Inspect existing function signatures, RLS, grants, and triggers.
2. Create a migration with the Supabase CLI when available.
3. Apply it to the project using the Supabase migration workflow.
4. Verify the migration appears in the remote migration list.
5. Run security and performance advisors.
6. Test signup/profile creation, owned-row queries, graph RPCs, and analysis completion.
7. Commit the exact migration filename and SQL before the application release.

## Current release notes

The authentication repair and Nocturnal Archive redesign are committed on the release branch and remote `main`. The latest database hardening migrations are the `20260822050713`–`20260822051333` files in `supabase/migrations/`; the remote migration list must match those filenames before release. The Vercel project may remain protected until the final owner-controlled public-access and Auth dashboard settings are completed.
