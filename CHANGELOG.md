# Changelog

## 2026-07-05 (documentation sync)
- Updated the repo documentation to reflect the current implementation status:
  - department-based assignments (`department_id` + `line_no`)
  - shared logout control in the workspace header
  - management cockpit with summary and PO detail tabs
  - monthly factory goals separate from PO target quantities
  - progress rings, bar charts, and PO comparison views for management
- Documented the current schema additions in [supabase/schema.sql](/mnt/Projects/GIT/garment-production-system/supabase/schema.sql):
  - `monthly_goals`
  - `production_orders`
  - management/admin RLS for goal and PO maintenance
- Noted that the current application build remains green after the dashboard and schema changes.

## 2026-07-05 (department model + admin workflows)
- Migrated the production model from a single `line_id` to `department_id` + `line_no` so multiple departments can each maintain their own line numbering.
- Rewrote [supabase/schema.sql](/mnt/Projects/GIT/garment-production-system/supabase/schema.sql) to include:
  - `departments`, `styles`, `profiles`, and `production_logs`
  - `monthly_goals` for management-set monthly factory targets
  - `production_orders` for style/PO target quantities within a month
  - auth signup trigger `handle_new_user()` that seeds department/line assignments from user metadata
  - RLS policies for department reads, recorder inserts, goal management, PO target management, and admin update/delete access
- Updated [web/components/MobileRecorder.jsx](/mnt/Projects/GIT/garment-production-system/web/components/MobileRecorder.jsx) to load the assigned department and submit `department_id` + `line_no` into `production_logs`.
- Updated [web/components/DesktopDashboard.jsx](/mnt/Projects/GIT/garment-production-system/web/components/DesktopDashboard.jsx) to:
  - render a tabbed management cockpit with summary and PO-detail views
  - show monthly goals versus actual production with charts and progress rings
  - show PO target versus actual charts per style and PO
  - add management forms for monthly goals and style/PO target quantities
  - add admin tools for creating departments
  - add admin tools for creating new users with department + line assignment
  - keep inline edit controls for production corrections
- Updated [web/components/ResponsiveWorkspace.jsx](/mnt/Projects/GIT/garment-production-system/web/components/ResponsiveWorkspace.jsx) and [web/lib/productionLogs.ts](/mnt/Projects/GIT/garment-production-system/web/lib/productionLogs.ts) to support the current-month management dashboard and department-aware profile/log fields.
- Updated [web/app/api/admin/users/route.js](/mnt/Projects/GIT/garment-production-system/web/app/api/admin/users/route.js) and added [web/app/api/admin/departments/route.js](/mnt/Projects/GIT/garment-production-system/web/app/api/admin/departments/route.js) for admin-only user and department creation.
- Updated [db/seed.sql](/mnt/Projects/GIT/garment-production-system/db/seed.sql) to seed departments instead of the retired `lines` table.
- Fixed the login flow by using the project-root Supabase URL and removing the cookie-based middleware redirect trap that blocked navigation after sign-in.
- Verified the app with `next build` after the migration; the build completed successfully.

## 2026-07-05 (implementation pass)
- Added [supabase/schema.sql](/mnt/Projects/GIT/garment-production-system/supabase/schema.sql) as the canonical backend schema for:
  - `departments`, `styles`, `profiles`, and `production_logs`
  - auth signup trigger `handle_new_user()`
  - helper functions `is_admin`, `is_management`, and `is_recorder`
  - RLS policies for authenticated reads, recorder inserts, and admin update/delete access
- Added [web/lib/factory.ts](/mnt/Projects/GIT/garment-production-system/web/lib/factory.ts) to centralize factory time slots, metric labels, and role names.
- Added [web/lib/supabase.ts](/mnt/Projects/GIT/garment-production-system/web/lib/supabase.ts) with a browser Supabase client plus a no-op fallback so the app can build without secrets.
- Added [web/middleware.ts](/mnt/Projects/GIT/garment-production-system/web/middleware.ts) for login gating and a single authenticated app entry.
- Reworked [web/app/layout.jsx](/mnt/Projects/GIT/garment-production-system/web/app/layout.jsx) for the dark responsive shell.
- Replaced [web/app/page.jsx](/mnt/Projects/GIT/garment-production-system/web/app/page.jsx) with a server-rendered entry route that fetches the current day’s logs and passes them into the responsive workspace.
- Added [web/app/login/page.jsx](/mnt/Projects/GIT/garment-production-system/web/app/login/page.jsx) for Supabase email/password sign-in.
- Added [web/components/DesktopDashboard.jsx](/mnt/Projects/GIT/garment-production-system/web/components/DesktopDashboard.jsx) for current-day aggregation, density tables, and admin edits.
- Replaced [web/components/MobileRecorder.jsx](/mnt/Projects/GIT/garment-production-system/web/components/MobileRecorder.jsx) with a thumb-friendly stepper UI, time-slot selector, and production log insert flow.
- Added [web/components/ResponsiveWorkspace.jsx](/mnt/Projects/GIT/garment-production-system/web/components/ResponsiveWorkspace.jsx) to unify desktop/mobile role rendering.
- Added [web/lib/productionLogs.ts](/mnt/Projects/GIT/garment-production-system/web/lib/productionLogs.ts) to provide the server-side data fetch for the desktop view.
- Added [web/lib/supabaseAdmin.ts](/mnt/Projects/GIT/garment-production-system/web/lib/supabaseAdmin.ts) and [web/app/api/admin/users/route.js](/mnt/Projects/GIT/garment-production-system/web/app/api/admin/users/route.js) so admins can create new users from the dashboard using a service-role-backed server endpoint.
- Extended [web/components/DesktopDashboard.jsx](/mnt/Projects/GIT/garment-production-system/web/components/DesktopDashboard.jsx) with an admin-only user creation form.
- Added [web/capacitor.config.json](/mnt/Projects/GIT/garment-production-system/web/capacitor.config.json) and [web/android](/mnt/Projects/GIT/garment-production-system/web/android) by initializing Capacitor and adding Android.

## 2026-07-05
- Added `db/supabase_schema.sql` — complete Supabase schema including:
  - `profiles`, `lines`, `styles`, `production_logs`, `production_logs_audit` tables
  - Trigger functions: `update_updated_at`, `production_logs_audit_trigger`
  - Index `idx_production_logs_time_slot_line`
  - Row Level Security (RLS) enabled on `profiles` and `production_logs`
  - Helper role-check functions: `is_admin`, `is_management`, `is_recorder`
  - Policies to allow: recorders insert for their line, management/admin select, admins update/delete

Files created:
- `db/supabase_schema.sql`

## 2026-07-05 (web scaffold)
- Added a minimal Next.js + Tailwind + Supabase scaffold under `web/`:
  - `web/package.json`, `web/next.config.js`, `web/tailwind.config.js`, `web/postcss.config.js`
  - `web/lib/supabaseClient.js` — Supabase client wrapper using env vars
  - `web/components/MobileRecorder.jsx` — mobile-friendly steppers and insert logic
  - `web/app/layout.jsx`, `web/app/page.jsx` — single responsive page with sign-in and recorder
  - `web/styles/globals.css`
  - `web/README.md` — run instructions and required env vars


Notes:
- The SQL includes comments for admin session revocation via Supabase Admin API.
- Next steps: run this SQL in Supabase SQL editor and provision initial `lines` and `styles`.
