# Architecture — Garment Factory Production System

Application shape
- Single Next.js App Router codebase under `web/`.
- Responsive shell uses one workspace with role-driven rendering:
  - `hidden md:block` for desktop management content.
  - `block md:hidden` for mobile recorder content.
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
- RLS policies:
  - Authenticated users can read `departments` and `styles`.
  - Users can read their own `profiles`; admins and management can read all profiles.
  - Recorders can insert only their own production logs and only for their assigned department + line number.
  - Management and admins can manage `monthly_goals`, `production_orders`, and `styles`.
  - Admins can update and delete production logs.

Frontend modules
- [web/lib/supabase.ts](/mnt/Projects/GIT/garment-production-system/web/lib/supabase.ts) creates the browser Supabase client and falls back to a no-op client when env vars are absent so the workspace can still build.
- [web/lib/factory.ts](/mnt/Projects/GIT/garment-production-system/web/lib/factory.ts) holds canonical time slots, metric keys, labels, and role names.
- [web/lib/productionLogs.ts](/mnt/Projects/GIT/garment-production-system/web/lib/productionLogs.ts) fetches current-month logs for the management dashboard.
- [web/components/ResponsiveWorkspace.jsx](/mnt/Projects/GIT/garment-production-system/web/components/ResponsiveWorkspace.jsx) is the auth-aware client shell.
- [web/components/MobileRecorder.jsx](/mnt/Projects/GIT/garment-production-system/web/components/MobileRecorder.jsx) implements thumb-friendly steppers and Supabase inserts.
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
- The current build passed after the monthly goal and PO dashboard work.

Next steps
1. Load the schema into Supabase and seed monthly goals / production orders.
2. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` for live auth/data.
3. Add the remaining notifications / FCM flow before APK packaging.
