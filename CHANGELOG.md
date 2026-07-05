# Changelog

## 2026-07-05 (multi-line/department recorder assignments + access scoping)
- Added a `public.recorder_assignments` junction table to [supabase/schema.sql](/mnt/Projects/GIT/garment-production-system/supabase/schema.sql) so a single recorder account can be assigned to multiple department + line combinations (e.g. Sewing Line 1 and Sewing Line 2, or Sewing Line 1 and Ironing), instead of the old single `department_id`/`line_no` per profile.
  - Columns: `profile_id`, `department_id`, `line_no`, unique per `(profile_id, department_id, line_no)`.
  - New helper function `public.is_assigned_to_line(user_uuid, dept_id, line)` checks membership in this table.
  - New RLS policies: recorders can read only their own assignment rows (`Recorder assignments readable by self or management`), and only admins can insert/update/delete assignments (`Recorder assignments manageable by admin`) — recorders cannot self-assign to new lines/departments.
  - Reworked the recorder-scope checks on `production_logs` (insert) and `po_profiles` (select/insert/update) to call `is_assigned_to_line()` instead of comparing against the single `profiles.department_id`/`line_no` columns. This is the actual enforcement of "a Line 1 recorder cannot touch Iron department data unless explicitly assigned to it" — access is denied at the database/RLS layer, not just hidden in the UI.
  - `profiles.department_id`/`line_no` are kept as the recorder's "primary" assignment for metadata/display and `handle_new_user()` seeding, but are no longer the security boundary.
- Reworked admin user creation:
  - [web/app/api/admin/users/route.js](/mnt/Projects/GIT/garment-production-system/web/app/api/admin/users/route.js) now accepts an `assignments: [{ department_id, line_no }, ...]` array instead of a single `department_id`/`line_no`. It validates/dedupes the array, requires at least one assignment for `role: 'recorder'`, sets the first assignment as the profile's primary department/line, and inserts every assignment into `recorder_assignments` via the service-role client.
  - [web/components/DesktopDashboard.jsx](/mnt/Projects/GIT/garment-production-system/web/components/DesktopDashboard.jsx) "Create new user" form replaces the single Department + Line No fields with a dynamic "Line assignments" builder (only shown for role `recorder`): add/remove as many department + line rows as needed, so one recorder account can be created with access to multiple lines/departments in one step.
- Updated the recorder data-entry flow in [web/components/MobileRecorder.jsx](/mnt/Projects/GIT/garment-production-system/web/components/MobileRecorder.jsx):
  - Fetches the signed-in recorder's own rows from `recorder_assignments` and shows a "Working line" pill selector when they have one or more assignments (e.g. "Sewing · Line 1", "Ironing · Line 2"), so a recorder covering multiple lines/departments can switch context.
  - All downstream state (PO/Style profile list, hourly metric submission) is now scoped to the currently selected assignment's `department_id`/`line_no`, so a recorder can never log data or manage profiles for a department they were not explicitly granted access to when their account was created.
  - Shows a clear empty-state message if the recorder has zero assignments yet.
- Verified with `npx next build` inside `web/` — the production build completes successfully with no new errors.

## 2026-07-05 (recorder UX overhaul: PO/Style profiles, responsive fix, free-form entry)
- Fixed a mobile viewport bug where the app rendered at desktop width on phones (forcing pinch-zoom/drag to use it): added a Next.js `viewport` export to [web/app/layout.jsx](/mnt/Projects/GIT/garment-production-system/web/app/layout.jsx) (`width: 'device-width', initialScale: 1, maximumScale: 1, viewportFit: 'cover'`).
- Fixed recorder access on PC/laptop: [web/components/ResponsiveWorkspace.jsx](/mnt/Projects/GIT/garment-production-system/web/components/ResponsiveWorkspace.jsx) no longer hides `MobileRecorder` behind `block md:hidden` (which previously showed a "optimized for mobile" placeholder on desktop). Recorders now get the same data-entry UI on any screen size, centered in a max-width container on larger viewports. Admin/management desktop-only behavior is unchanged.
- Added recorder-managed **PO / Style Profiles** so recorders no longer retype style code + PO number for every hourly entry:
  - New `public.po_profiles` table in [supabase/schema.sql](/mnt/Projects/GIT/garment-production-system/supabase/schema.sql) with `style_no`, `color`, `po_number`, `cut_number`, `hourly_target`, `notes`, and a `status` (`active`/`completed`) column.
  - New `public.po_profile_status` enum, `idx_po_profiles_department_line_status` index, and a `set_po_profiles_updated_at` trigger.
  - New `public.enforce_po_profile_update()` trigger function + `enforce_po_profile_update_trigger`: recorders may only flip a profile's `status` from `active` to `completed` (locking it) and cannot change any other field or reopen a completed profile; admins/management are unrestricted by this trigger (RLS governs their access instead).
  - New RLS policies: `Po profiles readable by role and scope` (recorders only ever see `status = 'active'` rows scoped to their own department/line — completed/old POs disappear from their view), `Po profiles insertable by recorder or management`, `Po profiles updatable by scope`, and `Po profiles deletable by admin`.
  - Added nullable `po_profile_id` column (+ `idx_production_logs_po_profile` index) to `public.production_logs`, and tightened the existing `Recorders can insert their own production logs` policy so any attached `po_profile_id` must be `active` and match the log's department/line.
- Rewrote [web/components/MobileRecorder.jsx](/mnt/Projects/GIT/garment-production-system/web/components/MobileRecorder.jsx):
  - Removed the free-text Style code / PO number inputs and the old `styles` table lookup; replaced with a PO/Style profile picker (select an existing active profile, or use "+ New profile" to create one with Style No, Color, PO Number, Cut Number, Hourly Target, and Notes).
  - Added a "Mark PO complete" action (with a confirmation prompt) that locks the selected profile; it then disappears from the recorder's active list.
  - Removed the `[-25, -10, -1, 1, 10, 25]` stepper button grid entirely. Each metric (`qty_cut`, `qty_line_in`, `qty_line_out`, `qty_qc_passed`, `qty_hanger_out`, `qty_iron`, `qty_warehouse_in`) is now a plain number input defaulting to blank; any field left empty is treated as `0` on save, so recorders never have to fill in every field for every hourly entry.
  - `handleSubmit` now requires a selected PO profile, and submits `po_profile_id` + `po_number` (sourced from the profile) instead of resolving a style by manually typed code.
  - Layout uses responsive `sm:`/`lg:` grid breakpoints for the profile picker and metric inputs so it reads well on both phone and desktop widths.
- Verified with `npx next build` inside `web/` — the production build completes successfully with no new errors.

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
