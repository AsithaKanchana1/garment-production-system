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
- Recorder assignments now use `department_id` + `line_no`, not a global line id.

Recommended Supabase metadata for new recorder users:
- `department_id`
- `line_no`
