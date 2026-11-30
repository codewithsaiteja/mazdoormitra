-- Supabase PostgreSQL Schema for MazdoorMitra
-- Voice-First Wage Proof & Payment Protection Platform

-- 1. Users Table
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name TEXT NOT NULL,
  phone TEXT UNIQUE NOT NULL,
  role TEXT NOT NULL DEFAULT 'WORKER', -- 'WORKER' | 'CONTRACTOR' | 'ADMIN'
  language TEXT NOT NULL DEFAULT 'hi-IN',
  upi_id TEXT,
  trade TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. WorkLogs Table
CREATE TABLE IF NOT EXISTS work_logs (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  slip_id TEXT UNIQUE NOT NULL,
  worker_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  contractor_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  worker_name TEXT NOT NULL,
  contractor_name TEXT NOT NULL,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  site TEXT NOT NULL DEFAULT 'General Site',
  hours NUMERIC(4, 2) NOT NULL DEFAULT 8.0,
  overtime_hours NUMERIC(4, 2) NOT NULL DEFAULT 0.0,
  daily_rate_inr NUMERIC(10, 2) NOT NULL,
  overtime_inr NUMERIC(10, 2) NOT NULL DEFAULT 0.0,
  advance_inr NUMERIC(10, 2) NOT NULL DEFAULT 0.0,
  net_due_inr NUMERIC(10, 2) NOT NULL,
  audio_url TEXT,
  transcript TEXT NOT NULL,
  language TEXT NOT NULL DEFAULT 'hi-IN',
  status TEXT NOT NULL DEFAULT 'PENDING', -- 'PENDING', 'VERIFIED', 'DISPUTED', 'UNCONTESTED'
  dispute_reason TEXT,
  disputed_rate NUMERIC(10, 2),
  dispute_notes TEXT,
  confirmed_at TIMESTAMPTZ,
  disputed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_work_logs_worker ON work_logs(worker_id);
CREATE INDEX IF NOT EXISTS idx_work_logs_contractor ON work_logs(contractor_id);
CREATE INDEX IF NOT EXISTS idx_work_logs_status ON work_logs(status);
CREATE INDEX IF NOT EXISTS idx_work_logs_date ON work_logs(date);

-- 3. Verifications Table
CREATE TABLE IF NOT EXISTS verifications (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  work_log_id TEXT NOT NULL REFERENCES work_logs(id) ON DELETE CASCADE,
  contractor_id TEXT NOT NULL,
  contractor_name TEXT NOT NULL,
  action TEXT NOT NULL, -- 'CONFIRM', 'DISPUTE', 'AUTO_UNCONTESTED'
  original_net_due NUMERIC(10, 2) NOT NULL,
  adjusted_net_due NUMERIC(10, 2),
  reason TEXT,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  audit_meta JSONB
);

-- 4. Advances Table
CREATE TABLE IF NOT EXISTS advances (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  worker_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  contractor_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  work_log_id TEXT REFERENCES work_logs(id) ON DELETE SET NULL,
  amount_inr NUMERIC(10, 2) NOT NULL,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Payments Table
CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  worker_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  contractor_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  worker_name TEXT NOT NULL,
  contractor_name TEXT NOT NULL,
  amount_inr NUMERIC(10, 2) NOT NULL,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  method TEXT NOT NULL DEFAULT 'CASH',
  reference TEXT,
  status TEXT NOT NULL DEFAULT 'RECORDED',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Notifications Table
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  recipient_id TEXT NOT NULL,
  recipient_name TEXT NOT NULL,
  recipient_phone TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'WHATSAPP_SIMULATED',
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'DELIVERED',
  related_slip_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. AuditLog Table
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  old_data JSONB,
  new_data JSONB,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Row-Level Security (RLS) Policies
ALTER TABLE work_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE advances ENABLE ROW LEVEL SECURITY;
ALTER TABLE verifications ENABLE ROW LEVEL SECURITY;

-- Workers can view their own work logs
CREATE POLICY "Workers view their own logs" ON work_logs
  FOR SELECT USING (auth.uid()::text = worker_id);

-- Contractors can view slips addressed to them
CREATE POLICY "Contractors view assigned slips" ON work_logs
  FOR SELECT USING (auth.uid()::text = contractor_id);

-- Contractors can verify/update assigned slips
CREATE POLICY "Contractors update assigned slips" ON work_logs
  FOR UPDATE USING (auth.uid()::text = contractor_id);
