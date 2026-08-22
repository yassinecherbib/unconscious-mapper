# Frontend

This directory contains the Unconscious Mapper Next.js App Router application.

## Commands

```powershell
npm ci
npm run dev       # http://localhost:3000
npm run lint
npx tsc --noEmit
npm run build
```

The app uses `@supabase/ssr` for browser/server clients, D3 for the symbol map, and the shared primitives in `app/components/ui.tsx`. Runtime design tokens live in `app/globals.css`.

Configure `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SUPABASE_URL`, and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` using `.env.example`. Read the root [README](../README.md), [design system](../DESIGN.md), and [UX contract](../UX-CONTRACT.md) before changing authenticated workflows.
