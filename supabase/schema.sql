-- ============================================================================
-- MilkFlow — Supabase Cloud PostgreSQL Schema & Security Policies (RLS)
-- ============================================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ── 1. ENUMS ────────────────────────────────────────────────────────────────

DO $$ BEGIN
    CREATE TYPE user_role AS ENUM ('admin', 'supervisor', 'vendor');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE user_status AS ENUM ('active', 'inactive');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE shift_type AS ENUM ('morning', 'evening');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE record_source AS ENUM ('MCU', 'manual', 'import');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE mcu_job_status AS ENUM (
        'pending', 'connecting', 'downloading', 'validating', 'saving', 'completed', 'failed'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- ── 2. PROFILES TABLE ───────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    m_id TEXT UNIQUE,
    name TEXT NOT NULL,
    contact TEXT,
    username TEXT UNIQUE,
    role user_role NOT NULL DEFAULT 'vendor',
    status user_status NOT NULL DEFAULT 'active',
    password_changed BOOLEAN NOT NULL DEFAULT false,
    first_login_completed BOOLEAN NOT NULL DEFAULT false,
    location TEXT,
    photo_url TEXT,
    route_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── 3. ROUTES TABLE ─────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.routes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL UNIQUE,
    supervisor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Add Foreign Key for route_id in profiles
ALTER TABLE public.profiles
    DROP CONSTRAINT IF EXISTS fk_profiles_route,
    ADD CONSTRAINT fk_profiles_route FOREIGN KEY (route_id) REFERENCES public.routes(id) ON DELETE SET NULL;

-- ── 4. VENDOR BANK DETAILS TABLE ───────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.vendor_bank_details (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    vendor_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
    encrypted_account_number TEXT NOT NULL,
    account_last4 VARCHAR(4) NOT NULL,
    ifsc_code TEXT NOT NULL,
    bank_name TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── 5. MILK RECORDS TABLE ──────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.milk_records (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    vendor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    fat NUMERIC(5, 2) NOT NULL CHECK (fat >= 0),
    snf NUMERIC(5, 2) NOT NULL CHECK (snf >= 0),
    rate NUMERIC(10, 2) NOT NULL CHECK (rate >= 0),
    quantity NUMERIC(10, 2) NOT NULL CHECK (quantity > 0),
    amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
    session shift_type NOT NULL DEFAULT 'morning',
    collected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    source record_source NOT NULL DEFAULT 'manual',
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── 6. DPU CONFIGURATION TABLE ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.dpu_configuration (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL DEFAULT 'Everest DPU',
    ip_address TEXT NOT NULL DEFAULT '192.168.1.100',
    port INT NOT NULL DEFAULT 5000,
    protocol TEXT NOT NULL DEFAULT 'TCP',
    auto_sync_enabled BOOLEAN NOT NULL DEFAULT false,
    sync_interval_minutes INT NOT NULL DEFAULT 5,
    morning_shift_start TEXT DEFAULT '06:00',
    morning_shift_end TEXT DEFAULT '09:00',
    evening_shift_start TEXT DEFAULT '16:00',
    evening_shift_end TEXT DEFAULT '19:00',
    last_successful_sync TIMESTAMPTZ,
    last_record_timestamp TIMESTAMPTZ,
    last_record_id TEXT,
    status TEXT NOT NULL DEFAULT 'IDLE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── 7. MCU SYNC JOBS TABLE ──────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.mcu_sync_jobs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    dpu_config_id UUID REFERENCES public.dpu_configuration(id) ON DELETE SET NULL,
    requested_by UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    sync_type TEXT NOT NULL DEFAULT 'AUTO',
    status mcu_job_status NOT NULL DEFAULT 'pending',
    shift shift_type NOT NULL DEFAULT 'morning',
    expected_records INT NOT NULL DEFAULT 0,
    received_records INT NOT NULL DEFAULT 0,
    valid_records INT NOT NULL DEFAULT 0,
    rejected_records INT NOT NULL DEFAULT 0,
    duplicates INT NOT NULL DEFAULT 0,
    duration_ms INT NOT NULL DEFAULT 0,
    progress_percentage NUMERIC(5, 2) NOT NULL DEFAULT 0.00,
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ,
    error_message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── 7. AUDIT LOGS TABLE ─────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    target_type TEXT,
    target_id TEXT,
    metadata JSONB,
    ip_address TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── 8. SYSTEM SETTINGS TABLE ───────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.system_settings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    key TEXT UNIQUE NOT NULL,
    value TEXT NOT NULL,
    category TEXT NOT NULL,
    updated_by_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── 9. INDEXES FOR PERFORMANCE ─────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_status ON public.profiles(status);
CREATE INDEX IF NOT EXISTS idx_milk_records_vendor_id ON public.milk_records(vendor_id);
CREATE INDEX IF NOT EXISTS idx_milk_records_collected_at ON public.milk_records(collected_at);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_id ON public.audit_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_mcu_sync_jobs_requested_by ON public.mcu_sync_jobs(requested_by);

-- ── 10. ROW LEVEL SECURITY (RLS) POLICIES ───────────────────────────────────

-- Enable RLS on all tables (Default Deny)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.routes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendor_bank_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.milk_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mcu_sync_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;

-- Helper function to retrieve authenticated user's role from public.profiles
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS user_role AS $$
    SELECT role FROM public.profiles WHERE id = auth.uid();
$$ LANGUAGE sql SECURITY DEFINER SET search_path = public STABLE;

-- ── PROFILES POLICIES ──
CREATE POLICY "Admins can do everything on profiles"
    ON public.profiles FOR ALL TO authenticated
    USING (public.current_user_role() = 'admin');

CREATE POLICY "Supervisors can view active profiles"
    ON public.profiles FOR SELECT TO authenticated
    USING (public.current_user_role() = 'supervisor' AND status = 'active');

CREATE POLICY "Vendors can view own profile"
    ON public.profiles FOR SELECT TO authenticated
    USING (id = auth.uid());

CREATE POLICY "Vendors can update own profile contact/location"
    ON public.profiles FOR UPDATE TO authenticated
    USING (id = auth.uid())
    WITH CHECK (id = auth.uid() AND role = (SELECT role FROM public.profiles WHERE id = auth.uid()));

-- ── VENDOR BANK DETAILS POLICIES ──
CREATE POLICY "Admins can view and manage bank details"
    ON public.vendor_bank_details FOR ALL TO authenticated
    USING (public.current_user_role() = 'admin');

CREATE POLICY "Vendors can view own bank details representation"
    ON public.vendor_bank_details FOR SELECT TO authenticated
    USING (vendor_id = auth.uid());

-- ── MILK RECORDS POLICIES ──
CREATE POLICY "Admins can manage all milk records"
    ON public.milk_records FOR ALL TO authenticated
    USING (public.current_user_role() = 'admin');

CREATE POLICY "Supervisors can view and create milk records"
    ON public.milk_records FOR ALL TO authenticated
    USING (public.current_user_role() = 'supervisor');

CREATE POLICY "Vendors can view only own milk records"
    ON public.milk_records FOR SELECT TO authenticated
    USING (vendor_id = auth.uid());

-- ── MCU SYNC JOBS POLICIES ──
CREATE POLICY "Admins & Supervisors can manage MCU jobs"
    ON public.mcu_sync_jobs FOR ALL TO authenticated
    USING (public.current_user_role() IN ('admin', 'supervisor'));

-- Vendors have NO access to mcu_sync_jobs (Default Denied)

-- ── AUDIT LOGS POLICIES ──
CREATE POLICY "Only admins can view audit logs"
    ON public.audit_logs FOR SELECT TO authenticated
    USING (public.current_user_role() = 'admin');

-- ── SYSTEM SETTINGS POLICIES ──
CREATE POLICY "Everyone authenticated can view system settings"
    ON public.system_settings FOR SELECT TO authenticated
    USING (true);

CREATE POLICY "Only admins can modify system settings"
    ON public.system_settings FOR ALL TO authenticated
    USING (public.current_user_role() = 'admin');

-- ── AUTOMATIC PROFILE CREATION TRIGGER ─────────────────────────────────────
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (id, name, contact, role, status)
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data->>'name', NEW.email, 'User'),
        NEW.raw_user_meta_data->>'contact',
        COALESCE((NEW.raw_user_meta_data->>'role')::user_role, 'vendor'),
        'active'
    );
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
