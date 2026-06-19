-- ============================================================
-- Supabase Migration for Monitoring System
-- Run this in: Supabase Dashboard → SQL Editor → New Query
-- ============================================================

-- ── 1. PROFILES TABLE ─────────────────────────────────────────────
-- Extends Supabase auth.users with app-specific fields
CREATE TABLE IF NOT EXISTS public.profiles (
  id          UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email       TEXT NOT NULL,
  username    TEXT NOT NULL UNIQUE,
  fullname    TEXT,
  role        TEXT NOT NULL DEFAULT 'FSE', -- 'ADMIN', 'FSE', 'BRANCH_MANAGER'
  branch      TEXT NOT NULL DEFAULT '',
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Users can read their own profile
CREATE POLICY "profiles: user reads own" ON public.profiles
  FOR SELECT USING (auth.uid() = id);

-- Allow reading username for login lookup (needed by AuthContext)
CREATE POLICY "profiles: read by username" ON public.profiles
  FOR SELECT USING (true);

-- ── 2. TICKETS TABLE ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.tickets (
  id                   SERIAL PRIMARY KEY,
  "DATE"               DATE NOT NULL DEFAULT CURRENT_DATE,
  CLIENT_NAME          TEXT NOT NULL,
  MACHINE_MODEL        TEXT NOT NULL,
  MACHINE_CONCERN      TEXT NOT NULL,
  date_done            DATE,
  JT                   TEXT,
  FSE_NAME             TEXT,
  BRANCH               TEXT NOT NULL,
  SUPPORT_LEVEL        TEXT NOT NULL,
  status               TEXT NOT NULL DEFAULT 'ONGOING',
  NOTE                 TEXT,
  TIME_RECEIVED        TEXT,
  RECEIVED_BY          TEXT,
  ASSISTED_BY          TEXT,
  STATUS_L1L2L3        TEXT,
  TIME_START           TEXT,
  TIME_COMPLETED       TEXT,
  LOCATION             TEXT,
  CLIENT_CONTACT_NAME  TEXT,
  CONTACT_NUMBER       TEXT,
  ACUMATICA            TEXT,
  NETSUITE             TEXT,
  SR_NUMBER            TEXT,
  SERVICE_REPAIR_HOURS TEXT,
  TIME_DISPATCH        TEXT,
  TIME_STARTED         TEXT,
  TIME_ENDED           TEXT,
  RECEIVE_THRU         TEXT,
  NOT_TEXTED           TEXT,
  TEXTED               TEXT,
  SURRENDERED_SR       TEXT,
  REMARKS              TEXT,
  FEEDBACK_CHANNEL     TEXT,
  created_at           TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.tickets ENABLE ROW LEVEL SECURITY;

-- Authenticated users can read all tickets
CREATE POLICY "tickets: authenticated read" ON public.tickets
  FOR SELECT TO authenticated USING (true);

-- Authenticated users can insert
CREATE POLICY "tickets: authenticated insert" ON public.tickets
  FOR INSERT TO authenticated WITH CHECK (true);

-- Authenticated users can update
CREATE POLICY "tickets: authenticated update" ON public.tickets
  FOR UPDATE TO authenticated USING (true);

-- Authenticated users can delete
CREATE POLICY "tickets: authenticated delete" ON public.tickets
  FOR DELETE TO authenticated USING (true);

-- ── 3. REPORTS TABLE ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.reports (
  id              SERIAL PRIMARY KEY,
  jt              TEXT NOT NULL,
  day_number      INT NOT NULL DEFAULT 1,
  report_details  TEXT NOT NULL,
  report_date     TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "reports: authenticated read" ON public.reports
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "reports: authenticated insert" ON public.reports
  FOR INSERT TO authenticated WITH CHECK (true);

CREATE POLICY "reports: authenticated update" ON public.reports
  FOR UPDATE TO authenticated USING (true);

CREATE POLICY "reports: authenticated delete" ON public.reports
  FOR DELETE TO authenticated USING (true);

-- ── 4. BRANCH MANAGERS TABLE ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.branch_managers (
  id          SERIAL PRIMARY KEY,
  branch      TEXT NOT NULL UNIQUE,
  username    TEXT NOT NULL UNIQUE,
  fullname    TEXT NOT NULL,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.branch_managers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "branch_managers: authenticated read" ON public.branch_managers
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "branch_managers: authenticated insert" ON public.branch_managers
  FOR INSERT TO authenticated WITH CHECK (true);

-- ── 5. SEED: ADMIN USER ───────────────────────────────────────────
-- After running this SQL, create the admin user in Supabase Dashboard:
-- Authentication → Users → Invite User
--   Email: admin@monitoring.internal
--   Password: (set your password)
-- Then run this INSERT with the UUID from the created user:
--
-- INSERT INTO public.profiles (id, email, username, fullname, role, branch)
-- VALUES (
--   'REPLACE-WITH-AUTH-USER-UUID',
--   'admin@monitoring.internal',
--   'admin',
--   'Administrator',
--   'ADMIN',
--   'MANILA'
-- );

-- ── 6. IMPORT EXISTING DATA ───────────────────────────────────────
-- To import your existing MySQL data:
-- 1. Export from phpMyAdmin as CSV
-- 2. Use Supabase Dashboard → Table Editor → Import CSV
-- OR paste INSERT statements converted from MySQL dumps
-- ============================================================
