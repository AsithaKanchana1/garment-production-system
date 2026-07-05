🚀 Execution Plan: Garment Factory Production System

To build this system successfully using AI, you must follow a strict "Backend-First, Mobile-Second, Desktop-Third" sequence. Do not let the AI jump ahead to building charts before the database works.

Phase 1: Environment & Foundation (Day 1)

Goal: Get the blank canvas ready and secure the database.

Initialize Project: Create the Next.js app with Tailwind CSS (npx create-next-app@latest).

Supabase Setup: Create a free Supabase project. Use the AI to generate the schema.sql file containing:

users (Profiles linked to Auth)

styles (Style ID, PO number, target quantity)

production_logs (Time slot, Line, Cut, In, Out, QC, WH, etc.)

Row Level Security (RLS): Apply SQL rules so Recorders can only INSERT and Admins can UPDATE/DELETE.

Phase 2: Authentication & Roles (Day 2)

Goal: Ensure only authorized factory staff can access the system.

Login Page: Build a simple email/password login screen using @supabase/supabase-js.

Role Routing: Create a layout that checks the user's role:

If Admin -> Show Admin Dashboard.

If Recorder -> Show Mobile Data Entry screen.

User Management: Build a simple Admin view to toggle a user's is_active status to false (to handle resignations).

Phase 3: The Mobile Data Entry App (Day 3-4)

Goal: Build the tool the factory floor will actually use.

Mobile UI Build: Implement the "thumb-friendly" interface with large + and - steppers (NO manual typing if possible).

Time Slot Logic: Implement a horizontal scroll for the strict factory time slots (8:30 AM, 9:15 AM, etc.).

Database Connection: Connect the "Submit" button to supabase.from('production_logs').insert().

Auto-Advance: After successful insert, show a success toast and auto-advance the UI to the next time slot.

Phase 4: Desktop Management Dashboard (Day 5-6)

Goal: Give management visibility into the factory floor.

Data Fetching: Create Next.js server components to fetch today's logs from Supabase.

Data Tables: Build a multi-column desktop-only table (hidden md:block) showing cumulative totals per Line and Style.

Visualizations: Add simple bar charts (Target vs. Actual) for the current day.

Admin Override: Add an "Edit" button for Admins to fix sabotage/incorrect data entries directly on the table.

Phase 5: Mobile Wrapper & Notifications (Day 7)

Goal: Convert to an Android app and add real-time alerts.

Capacitor Integration: Run npx cap init and npx cap add android to wrap the Next.js build.

Firebase Cloud Messaging (FCM): Set up FCM. Create a webhook that triggers when a new production_log is inserted, sending a push notification to Management devices.

APK Build: Open Android Studio and compile the .apk file.

Phase 6: Final QA & Testing (Day 8)

Goal: Break the app before the factory does.

Auth Test: Log in as a Recorder, submit data. Log in as an Admin, disable the Recorder. Verify the Recorder gets instantly logged out.

RLS Test: Try to edit a past record as a Recorder (should fail). Edit it as an Admin (should succeed).

Responsive Test: Open the app on a PC monitor (must show charts/tables) and a phone (must show stepper buttons).

Notification Test: Submit a record and ensure the Android phone buzzes with the update.

🤖 The "Mega-Prompt" for AI Agents (Cursor / Claude / Windsurf)

Copy the text below and paste it into your AI coding agent, ensuring you have the AI_Build_Instructions_GarmentERP.md file attached or in context.

Prompt:

"I am building a Garment Factory Production System. Please read the attached AI_Build_Instructions_GarmentERP.md carefully to understand the architecture, strict time slots, roles, and UI requirements.

I want you to scaffold the core foundation of this application all at once. Please execute the following 4 steps in order:

Step 1: Database Schema: Generate a supabase/schema.sql file. Include the profiles, styles, and production_logs tables. Include Row Level Security (RLS) policies enforcing that 'Recorders' can only insert, and 'Admins' can update/delete. Include a trigger to handle new user signups.

Step 2: Project Architecture: Create the Next.js App Router folder structure. Create a lib/supabase.ts client file. Create the main layout file that includes Tailwind setup.

Step 3: Auth UI: Create a /login page with a Supabase email/password authentication form.

Step 4: The Mobile UI Scaffold: Create a components/MobileRecorder.tsx file. Build the UI for the factory floor data entry using Tailwind. It MUST use large increment/decrement stepper buttons for Cut, Line In, Line Out, QC, and WH In. It MUST include a horizontal selector for the specific time slots mentioned in the instructions (8:30 AM, 9:15 AM, etc.). Do not wire it to the DB yet, just build the fully functioning React state/UI.

Execute all four steps now and update CHANGELOG.md when finished."


<!-- SYSTEM INSTRUCTION FOR AI AGENT: Garment Factory Production System

1. Project Overview

You are acting as a Senior Full-Stack Developer building a "Garment Factory Production Input & Management System."
This system digitizes a manual, paper-and-WhatsApp-based data tracking system for an apparel manufacturing factory.
The system requires a single codebase that serves as a Desktop Web Dashboard for Management and a Mobile Android App (via Capacitor) for Factory Floor Recorders.

Target Scale: - ~50 daily active mobile devices entering data.

Hourly/Sub-hourly updates.

100% free hosting architecture for a 6-12 month proof-of-concept.

2. Tech Stack & Architecture

Frontend Framework: Next.js (React) using App Router.

Styling: Tailwind CSS (Mobile-first responsive design is strictly required).

Mobile Wrapper: Capacitor JS (to wrap the Next.js web build into an Android .apk).

Backend & Database: Supabase (PostgreSQL, Auth, and Row Level Security).

Hosting: Vercel (Frontend).

Push Notifications: Firebase Cloud Messaging (FCM) integrated with Capacitor.

3. The Business Logic & Data Dictionary

Based on provided physical factory logs, the factory tracks production in specific intervals and departments.

Time Slots (Strict Schedule):
8:30 AM, 9:15 AM, 10:00 AM, 10:45 AM, 11:30 AM, 12:15 PM, 1:30 PM, 2:15 PM, 3:00 PM, 4:00 PM, 4:45 PM, 5:30 PM, 6:15 PM.

Departments / Tracked Metrics:

qty_cut (Cutting)

qty_line_in (Sewing Input / In)

qty_line_out (Sewing Output / Line Out)

qty_qc_passed (Quality Control / QC)

qty_hanger_out (Hanger Out - noted in later images)

qty_iron (Iron / Re-iron)

qty_warehouse_in (Packing / WH In)

Hierarchy:

Line (e.g., Line 01, Line 02)

Style (e.g., 0310, 7985)

PO Number (e.g., 95519)

4. User Roles & Authentication (Supabase)

Admin: Full read/write/delete access. Can deactivate users (set is_active = false) to instantly terminate sessions of resigned employees. Can manually edit/overwrite incorrect data entered by floor staff (sabotage prevention).

Management: Read-only access to all dashboards, charts, and historical data. Receives push notifications.

Recorder (Team Leader): Write-access ONLY for their specific assigned Line/Department. Cannot edit past data once submitted (prevents tampering).

5. UI/UX Directives

Management View (Desktop/md:block): High-density data tables, line charts comparing target vs. actual production, and cumulative daily balances.

Recorder View (Mobile/block md:hidden): Must be thumb-friendly. Do not rely on native number keyboards. Use large increment/decrement stepper buttons (-1, +1, +10, +25) for fast data entry on the factory floor.

6. Current Progress

The UI for the Mobile Data Entry component (MobileRecorder.jsx) has been prototyped using Tailwind and state-based stepper inputs.

The database architecture requires a production_logs table, styles table, and profiles (users) table in PostgreSQL.

7. EXECUTION INSTRUCTIONS FOR AI

When responding to the user or generating code for this project, you MUST adhere to the following workflow:

A. Maintain Documentation (CRITICAL)

Before starting any new feature, read the project files. When you complete a feature, you MUST update a file named CHANGELOG.md and ARCHITECTURE.md.

CHANGELOG.md: Document exactly what files you created, modified, or deleted, and the specific logic you implemented. This ensures the next AI model can pick up exactly where you left off without hallucinating.

ARCHITECTURE.md: Maintain the current state of the Supabase schema and API routes.

B. Coding Standards

Single Source of Truth: Do not build separate web and mobile pages. Build ONE responsive page. E.g., <div className="hidden md:block">Desktop Dashboard</div> <div className="block md:hidden">Mobile Form</div>.

Supabase RLS: When writing SQL schemas, you must include Row Level Security policies. Examples:

CREATE POLICY "Recorders can insert" ON production_logs FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins can update" ON production_logs FOR UPDATE USING (is_admin(auth.uid()));

Error Handling: Include visual toast notifications for success/failure. Do not rely on console.log.

C. First Tasks to Execute (If not specified by user)

Initialize Next.js project structure.

Generate the complete Supabase schema.sql file including Tables, RLS Policies, and Triggers.

Implement Supabase Auth (Login screen).

Integrate the existing MobileRecorder.jsx UI with actual Supabase insert logic.

Build the Desktop Management Dashboard to fetch and display the logs. -->

Current implementation status:
- Backend schema, auth, and role routing are implemented.
- Mobile recorder insert flow is implemented.
- Desktop management cockpit is implemented with monthly goals and PO targets.
- Admin department and user creation are implemented.
- Logout is implemented.
- The current build is passing.