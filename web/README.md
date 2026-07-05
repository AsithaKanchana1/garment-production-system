# Web (Next.js) — Garment Production System

Run locally:

```bash
# from workspace root
cd web
npm install
# set env: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY
npm run dev
```

Env vars required:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

Current behavior:
- `/login` uses Supabase email/password auth.
- The main `/` route shows one responsive workspace with desktop management for admins/management and a mobile recorder for recorders.
- Admin users can create departments and create new users from the dashboard.
- Management users can set monthly factory targets and per-style PO target quantities in the desktop dashboard.
- The desktop dashboard now uses tabs: summary view for goals/charts and PO detail view for style/PO breakdowns.
- Recorder assignments now use `department_id` + `line_no`, not a global line id.
- Shared logout is available from the top workspace header.

Current status:
- The current dashboard is month-aware and compares monthly factory goals against actual output.
- PO targets are tracked separately from monthly goals so management can see both the committed order load and the factory goal.
- Visual reporting is intentionally higher density: KPI cards, progress rings, bar charts, and PO comparison cards.
- The app builds successfully after the latest dashboard and schema changes.

Recommended Supabase metadata for new recorder users:
- `department_id`
- `line_no`
