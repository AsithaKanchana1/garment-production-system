-- Supabase Schema for Garment Factory Production System
-- Generated: 2026-07-05

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Roles enum for application-level roles
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_role') THEN
        CREATE TYPE user_role AS ENUM ('admin','management','recorder');
    END IF;
END$$;

-- Lines table (production lines)
CREATE TABLE IF NOT EXISTS lines (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
);

-- Styles table
CREATE TABLE IF NOT EXISTS styles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Profiles table: maps to Supabase auth.users (use auth.uid() in policies)
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  email TEXT,
  role user_role NOT NULL DEFAULT 'recorder',
  line_id INT REFERENCES lines(id),
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Production logs: one row per recorded time-slot & line
CREATE TABLE IF NOT EXISTS production_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) NOT NULL,
  line_id INT REFERENCES lines(id) NOT NULL,
  style_id UUID REFERENCES styles(id),
  po_number TEXT,
  time_slot TIMESTAMPTZ NOT NULL,
  qty_cut INT DEFAULT 0,
  qty_line_in INT DEFAULT 0,
  qty_line_out INT DEFAULT 0,
  qty_qc_passed INT DEFAULT 0,
  qty_hanger_out INT DEFAULT 0,
  qty_iron INT DEFAULT 0,
  qty_warehouse_in INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Audit table for production_logs changes
CREATE TABLE IF NOT EXISTS production_logs_audit (
  id BIGSERIAL PRIMARY KEY,
  production_log_id UUID,
  action TEXT NOT NULL,
  performed_by UUID,
  snapshot JSONB,
  performed_at TIMESTAMPTZ DEFAULT now()
);

-- Trigger functions
CREATE OR REPLACE FUNCTION public.update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION public.production_logs_audit_trigger()
RETURNS TRIGGER AS $$
BEGIN
  IF (TG_OP = 'INSERT') THEN
    INSERT INTO production_logs_audit (production_log_id, action, performed_by, snapshot)
    VALUES (NEW.id, 'INSERT', auth.uid(), row_to_json(NEW));
    RETURN NEW;
  ELSIF (TG_OP = 'UPDATE') THEN
    INSERT INTO production_logs_audit (production_log_id, action, performed_by, snapshot)
    VALUES (NEW.id, 'UPDATE', auth.uid(), jsonb_build_object('old', row_to_json(OLD), 'new', row_to_json(NEW)));
    RETURN NEW;
  ELSIF (TG_OP = 'DELETE') THEN
    INSERT INTO production_logs_audit (production_log_id, action, performed_by, snapshot)
    VALUES (OLD.id, 'DELETE', auth.uid(), row_to_json(OLD));
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- Attach triggers
CREATE TRIGGER trg_update_profiles_updated_at
BEFORE UPDATE ON profiles
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at();

CREATE TRIGGER trg_update_production_logs_updated_at
BEFORE UPDATE ON production_logs
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at();

CREATE TRIGGER trg_audit_production_logs
AFTER INSERT OR UPDATE OR DELETE ON production_logs
FOR EACH ROW
EXECUTE FUNCTION public.production_logs_audit_trigger();

-- Indexes
CREATE INDEX IF NOT EXISTS idx_production_logs_time_slot_line ON production_logs(time_slot, line_id);

-- Row Level Security & helper functions
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE production_logs ENABLE ROW LEVEL SECURITY;

-- Helper role-checking functions
CREATE OR REPLACE FUNCTION public.is_admin(uid UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE AS $$
  SELECT EXISTS(SELECT 1 FROM profiles WHERE id = uid AND role = 'admin' AND is_active);
$$;

CREATE OR REPLACE FUNCTION public.is_management(uid UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE AS $$
  SELECT EXISTS(SELECT 1 FROM profiles WHERE id = uid AND role = 'management' AND is_active);
$$;

CREATE OR REPLACE FUNCTION public.is_recorder(uid UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE AS $$
  SELECT EXISTS(SELECT 1 FROM profiles WHERE id = uid AND role = 'recorder' AND is_active);
$$;

-- Policies for profiles
CREATE POLICY "Profiles: self select or admin/management" ON profiles
  FOR SELECT USING (
    id = auth.uid() OR public.is_admin(auth.uid()) OR public.is_management(auth.uid())
  );

CREATE POLICY "Profiles: admins update" ON profiles
  FOR UPDATE USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

-- Policies for production_logs
-- Select: admins and management can read all; recorders can read rows for their assigned line
CREATE POLICY "ProductionLogs: select" ON production_logs
  FOR SELECT USING (
    public.is_admin(auth.uid())
    OR public.is_management(auth.uid())
    OR (
      public.is_recorder(auth.uid())
      AND line_id = (SELECT line_id FROM profiles WHERE id = auth.uid())
    )
  );

-- Insert: recorders may insert only for themselves and only for their assigned line; admins may insert anywhere
CREATE POLICY "ProductionLogs: insert" ON production_logs
  FOR INSERT WITH CHECK (
    (
      public.is_recorder(auth.uid())
      AND auth.uid() = user_id
      AND line_id = (SELECT line_id FROM profiles WHERE id = auth.uid())
    )
    OR public.is_admin(auth.uid())
  );

-- Update: only admins can update (prevents recorder tampering)
CREATE POLICY "ProductionLogs: update" ON production_logs
  FOR UPDATE USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

-- Delete: only admins
CREATE POLICY "ProductionLogs: delete" ON production_logs
  FOR DELETE USING (public.is_admin(auth.uid()));

-- Notes:
-- 1) Admins can deactivate a `profiles.is_active = false`. To immediately revoke sessions, use Supabase Admin API or Dashboard to revoke sessions for that user.
-- 2) The application should enforce the time-slot list (8:30, 9:15, ...) in the frontend and pass the timestamp in `time_slot` when inserting.

-- End of schema
