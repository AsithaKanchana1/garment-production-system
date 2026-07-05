# Architecture — Garment Factory Production System

Application shape
- Single Next.js App Router codebase under `web/`.
- Responsive shell uses one workspace with role-driven rendering:
  - `hidden md:block` (+ a mobile placeholder) for desktop management content — unchanged for `admin`/`management`.
  - Recorder content (`MobileRecorder`) now renders at every viewport size (wrapped in a `mx-auto max-w-xl md:max-w-2xl` container) instead of being hidden on desktop, so recorders can use the app from a PC/laptop as well as a phone.
- `web/app/layout.jsx` exports a Next.js `viewport` config (`width: 'device-width', initialScale: 1, maximumScale: 1, viewportFit: 'cover'`) so phones render at true device width instead of a scaled-down desktop layout.
- `/login` provides Supabase email/password sign-in.
- `web/middleware.ts` is intentionally permissive now; the client session flow handles post-login routing.
- Shared logout is available from the workspace header for all roles.

Database (Supabase/Postgres)
- Canonical schema is [supabase/schema.sql](/mnt/Projects/GIT/garment-production-system/supabase/schema.sql).
- Tables:
  - `departments` - factory departments such as cutting, sewing, ironing, and warehouse.
  - `styles` - style codes, PO numbers, and targets.
  - `profiles` - app users linked to `auth.users`, with `role`, `department_id`, `line_no`, and `is_active`.
  - `production_logs` - time-slot based entry rows with `department_id`, `line_no`, `qty_cut`, `qty_line_in`, `qty_line_out`, `qty_qc_passed`, `qty_hanger_out`, `qty_iron`, and `qty_warehouse_in`.
  - `monthly_goals` - one or more management-set monthly targets for the factory.
  - `production_orders` - monthly style/PO target rows used to compare planned pieces against actual output.
  - `po_profiles` - recorder-managed "PO/Style Profiles" (`style_no`, `color`, `po_number`, `cut_number`, `hourly_target`, `notes`, `status`) that recorders create once per line and then reuse for every hourly entry instead of retyping style/PO data. `status` is `active` or `completed`; `production_logs.po_profile_id` links a log row to the profile it was recorded against.
  - `recorder_assignments` - join table (`profile_id`, `department_id`, `line_no`) letting a single recorder account be granted access to multiple department + line combinations (e.g. a team leader covering both Sewing Line 1 and Line 2, or Sewing + Ironing). This is the actual security boundary for recorder access — see RLS notes below. Only admins can create/modify rows here; recorders can only read their own.
- Current reporting focus:
  - monthly actual output versus monthly factory target
  - PO planned quantity versus actual output by style and PO number
  - current-month production logs for audit and correction workflows
- Auth trigger:
  - `handle_new_user()` seeds `profiles` from new `auth.users` rows and copies department/line metadata from sign-up metadata.
- Helper functions:
  - `is_admin(uid)`
  - `is_management(uid)`
  - `is_recorder(uid)`
- `enforce_po_profile_update()` (trigger function on `po_profiles`): restricts recorders to a one-way `active -> completed` status change and blocks them from editing any other profile field or reopening a completed profile; sets `locked_by`/`locked_at` when a recorder completes a profile.
- `is_assigned_to_line(user_uuid, dept_id, line)`: returns true only if `recorder_assignments` has a row for that user/department/line. This is the actual access check used by the `production_logs` insert policy and all `po_profiles` policies — a recorder assigned only to Sewing Line 1 cannot insert logs or manage PO profiles for Ironing (or any other department/line) unless an admin adds that assignment.
- RLS policies:
  - Authenticated users can read `departments` and `styles`.
  - Users can read their own `profiles`; admins and management can read all profiles.
  - Recorders can insert only their own production logs and only for a department + line number they have a `recorder_assignments` row for (checked via `is_assigned_to_line`), and any `po_profile_id` they attach must be an `active` profile matching that same department/line.
  - Management and admins can manage `monthly_goals`, `production_orders`, and `styles`.
  - Admins can update and delete production logs.
  - Recorders can read and insert only `status = 'active'` `po_profiles` rows scoped to a department/line they are assigned to via `recorder_assignments` (completed/locked profiles are invisible to them, as are departments/lines they were never granted). Recorders may update a profile only to flip `status` from `active` to `completed` (enforced by the `enforce_po_profile_update` trigger, not just RLS) — no other field can change, and once `completed` only admin/management can touch the row again. Admins can delete `po_profiles`.
  - Recorders can read only their own `recorder_assignments` rows; only admins can insert/update/delete assignments (assignment is an admin-only action performed during user creation).

Frontend modules
- [web/lib/supabase.ts](/mnt/Projects/GIT/garment-production-system/web/lib/supabase.ts) creates the browser Supabase client and falls back to a no-op client when env vars are absent so the workspace can still build.
- [web/lib/factory.ts](/mnt/Projects/GIT/garment-production-system/web/lib/factory.ts) holds canonical time slots, metric keys, labels, and role names.
- [web/lib/productionLogs.ts](/mnt/Projects/GIT/garment-production-system/web/lib/productionLogs.ts) fetches current-month logs for the management dashboard.
- [web/components/ResponsiveWorkspace.jsx](/mnt/Projects/GIT/garment-production-system/web/components/ResponsiveWorkspace.jsx) is the auth-aware client shell.
- [web/components/MobileRecorder.jsx](/mnt/Projects/GIT/garment-production-system/web/components/MobileRecorder.jsx) implements a "Working line" selector sourced from the signed-in recorder's `recorder_assignments` rows (for recorders covering multiple lines/departments), the PO/Style profile picker scoped to whichever assignment is currently selected (create/select/mark-complete against `po_profiles`), plain number inputs (blank = `0`) for each metric, and the `production_logs` insert flow. It is no longer mobile-only — it renders on any screen size.
- [web/components/DesktopDashboard.jsx](/mnt/Projects/GIT/garment-production-system/web/components/DesktopDashboard.jsx) renders the tabbed management cockpit with monthly-goal charts, PO target charts, admin edits, department/user creation, and visual KPI cards.
- [web/app/page.jsx](/mnt/Projects/GIT/garment-production-system/web/app/page.jsx) is the server-rendered route that fetches initial logs and passes them into the responsive shell.
- [web/app/login/page.jsx](/mnt/Projects/GIT/garment-production-system/web/app/login/page.jsx) is the login route.
- [web/app/api/admin/users/route.js](/mnt/Projects/GIT/garment-production-system/web/app/api/admin/users/route.js) creates Supabase Auth users and matching `profiles` rows.
- [web/app/api/admin/departments/route.js](/mnt/Projects/GIT/garment-production-system/web/app/api/admin/departments/route.js) creates new factory departments.

Capacitor / Android wrapper
- Capacitor is initialized in [web/capacitor.config.json](/mnt/Projects/GIT/garment-production-system/web/capacitor.config.json).
- Android platform exists in [web/android](/mnt/Projects/GIT/garment-production-system/web/android).
- Current web output directory is `out` in the Capacitor config; the app should generate that artifact before syncing native assets.

Operational notes
- The workspace currently supports build validation without Supabase env vars by using a no-op client fallback.
- Current-month production log data is fetched on the server for the desktop dashboard and then refreshed client-side as needed.
- Time-slot options remain canonical and must stay aligned across the recorder UI and schema inserts.
- Admin user creation now requires a valid access token and uses the service-role backend route so auth users and profile rows stay in sync.
- Department-aware assignments are the current source of truth. Do not reintroduce a single shared `line_id` field.
- Monthly factory targets are separate from PO target quantities. Keep those data sets distinct in UI and schema.
- `po_profiles` is the source of truth for style/PO/color/cut metadata entered by recorders; `production_logs.style_id`/`po_number` remain for backward compatibility with existing dashboards (`po_number` is still populated from the selected profile on insert), but new recorder-facing UI should reference `po_profile_id` rather than asking recorders to retype style/PO details.
- `recorder_assignments` is the source of truth for which department + line combinations a recorder can act on; `profiles.department_id`/`line_no` are only the "primary" assignment used for display/legacy metadata and must not be used for access control decisions going forward. Any new recorder-scoped feature (production logs, PO profiles, future modules) must check `is_assigned_to_line()` / `recorder_assignments`, not `profiles.department_id`/`line_no` directly.
- Admin user creation (`web/app/api/admin/users/route.js` + the "Create new user" form in `DesktopDashboard.jsx`) only shows/accepts multiple line assignments for `role: 'recorder'`; admins and management implicitly have full access and do not need assignment rows.
- The current build (`npx next build` inside `web/`) passed after the recorder UX overhaul (viewport fix, always-on recorder view, PO/Style profiles, free-form metric entry).

Next steps
1. Load the schema into Supabase and seed monthly goals / production orders / at least one `po_profiles` row per active line.
2. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` for live auth/data.
3. Add a management-facing UI to reopen a `completed` `po_profiles` row (currently only possible via direct DB/service-role access, since RLS blocks recorders and there is no admin UI for it yet).
4. Add the remaining notifications / FCM flow before APK packaging.
