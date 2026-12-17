// Schema SQL fallback string untuk pendaftaran tabel Supabase PostgreSQL
export const SCHEMA_SQL_CONTENT = `-- ==============================================================================
-- ASCEND JOURNAL / JOURNALSTREAM - SUPABASE POSTGRESQL SCHEMA MIGRATION
-- Skrip Registrasi Tabel & Relasi Database Supabase:
-- 1. user_profiles (Profil & Streak Pengguna)
-- 2. journals (Catatan Jurnal Harian & Refleksi)
-- 3. agendas (Tugas & Agenda Kalender Harian)
-- 4. wallets (Dompet Keuangan, Saldo, & Transaksi)
-- 5. targets (Target Harian, Mingguan, Bulanan)
-- 6. habits (Pelacak Kebiasaan & Rutinitas)
-- ==============================================================================

-- 1. EKSTENSI UUID
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 2. TABEL PROFIL PENGGUNA (user_profiles)
CREATE TABLE IF NOT EXISTS public.user_profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT,
    full_name TEXT,
    role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
    avatar_url TEXT,
    greeting_title TEXT DEFAULT 'Selamat Datang',
    greeting_subtitle TEXT DEFAULT 'Ayo lebih produktif lagi hari ini.',
    streak_days INT DEFAULT 0,
    last_streak_date TEXT,
    currency_symbol TEXT DEFAULT 'Rp',
    first_app_open_at TIMESTAMPTZ,
    feedback JSONB,
    timezone TEXT DEFAULT 'Asia/Jakarta',
    notification_prefs JSONB DEFAULT '{"enabled":true,"calendarReminders":true,"habitReminders":false,"agendaReminders":true,"agendaPreCutoffReminder":true,"closedMonthKeys":[]}'::JSONB,
    closed_month_keys TEXT[] DEFAULT ARRAY[]::TEXT[],
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Pastikan kolom baru tetap ada jika tabel user_profiles sudah pernah dibuat sebelumnya
ALTER TABLE public.user_profiles ADD COLUMN IF NOT EXISTS first_app_open_at TIMESTAMPTZ;
ALTER TABLE public.user_profiles ADD COLUMN IF NOT EXISTS feedback JSONB;
ALTER TABLE public.user_profiles ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'user';
ALTER TABLE public.user_profiles ADD COLUMN IF NOT EXISTS timezone TEXT DEFAULT 'Asia/Jakarta';
ALTER TABLE public.user_profiles ADD COLUMN IF NOT EXISTS notification_prefs JSONB DEFAULT '{"enabled":true,"calendarReminders":true,"habitReminders":false,"agendaReminders":true,"agendaPreCutoffReminder":true,"closedMonthKeys":[]}'::JSONB;
ALTER TABLE public.user_profiles ADD COLUMN IF NOT EXISTS closed_month_keys TEXT[] DEFAULT ARRAY[]::TEXT[];

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'user_profiles_role_check'
      AND conrelid = 'public.user_profiles'::regclass
  ) THEN
    ALTER TABLE public.user_profiles
      ADD CONSTRAINT user_profiles_role_check CHECK (role IN ('user', 'admin'));
  END IF;
END $$;

-- 3. TABEL JURNAL (journals) - Menyimpan catatan jurnal harian pengguna
CREATE TABLE IF NOT EXISTS public.journals (
    id TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    date TEXT,
    tags TEXT[] DEFAULT ARRAY[]::TEXT[],
    timestamp BIGINT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. TABEL AGENDA & TUGAS (agendas)
CREATE TABLE IF NOT EXISTS public.agendas (
    id TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    is_completed BOOLEAN DEFAULT FALSE,
    date TEXT,
    days JSONB DEFAULT '{}'::JSONB,
    category TEXT DEFAULT 'Umum',
    flagged BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. TABEL DOMPET & KEUANGAN (wallets)
CREATE TABLE IF NOT EXISTS public.wallets (
    id TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    total_balance NUMERIC(15, 2) DEFAULT 0,
    safe_balance NUMERIC(15, 2) DEFAULT 0,
    transactions JSONB DEFAULT '[]'::JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. TABEL TARGET (targets)
CREATE TABLE IF NOT EXISTS public.targets (
    id TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    target_amount NUMERIC(12, 2) DEFAULT 0,
    current_amount NUMERIC(12, 2) DEFAULT 0,
    period TEXT DEFAULT 'daily',
    unit TEXT DEFAULT 'kali',
    category TEXT DEFAULT 'Produktivitas',
    auto_track TEXT,
    is_manual BOOLEAN DEFAULT FALSE,
    completed BOOLEAN DEFAULT FALSE,
    deadline_date TEXT,
    reminder_mode TEXT,
    reminder_time TEXT,
    completed_dates JSONB DEFAULT '[]'::JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.targets ADD COLUMN IF NOT EXISTS deadline_date TEXT;
ALTER TABLE public.targets ADD COLUMN IF NOT EXISTS reminder_mode TEXT;
ALTER TABLE public.targets ADD COLUMN IF NOT EXISTS reminder_time TEXT;
ALTER TABLE public.targets ADD COLUMN IF NOT EXISTS completed_dates JSONB DEFAULT '[]'::JSONB;

-- 7. TABEL KEBIASAAN (habits)
CREATE TABLE IF NOT EXISTS public.habits (
    id TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    completed_days INT DEFAULT 0,
    total_days INT DEFAULT 30,
    color TEXT DEFAULT '#38bdf8',
    completed_today BOOLEAN DEFAULT FALSE,
    last_completed_date TEXT,
    completed_dates JSONB DEFAULT '[]'::JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.habits ADD COLUMN IF NOT EXISTS completed_dates JSONB DEFAULT '[]'::JSONB;

-- 8. TABEL PEMBERITAHUAN APLIKASI (announcements) - Dibuat oleh Admin, dibaca oleh semua pengguna
CREATE TABLE IF NOT EXISTS public.announcements (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    type TEXT DEFAULT 'info',
    is_active BOOLEAN DEFAULT TRUE,
    is_pinned BOOLEAN DEFAULT FALSE,
    author_name TEXT DEFAULT 'Admin Ascend',
    author_email TEXT,
    action_url TEXT,
    action_label TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    expires_at TIMESTAMPTZ
);

-- 8B. TABEL KALENDER JADWAL ACARA (calendar_events)
CREATE TABLE IF NOT EXISTS public.calendar_events (
    id TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT DEFAULT '',
    event_date TEXT NOT NULL,
    event_time TEXT,
    category TEXT NOT NULL DEFAULT 'pribadi',
    completed BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 8C. TABEL PENILAIAN & SARAN PENGGUNA (user_feedbacks)
CREATE TABLE IF NOT EXISTS public.user_feedbacks (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT,
    full_name TEXT,
    avatar_url TEXT,
    rating INT NOT NULL CHECK (rating >= 1 AND rating <= 5),
    suggestions TEXT DEFAULT '',
    tags TEXT[] DEFAULT ARRAY[]::TEXT[],
    submitted_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 9. INDEX QUERY PERFORMA TINGGI
CREATE INDEX IF NOT EXISTS idx_journals_user_id ON public.journals(user_id);
CREATE INDEX IF NOT EXISTS idx_agendas_user_id ON public.agendas(user_id);
CREATE INDEX IF NOT EXISTS idx_wallets_user_id ON public.wallets(user_id);
CREATE INDEX IF NOT EXISTS idx_targets_user_id ON public.targets(user_id);
CREATE INDEX IF NOT EXISTS idx_targets_user_deadline ON public.targets(user_id, deadline_date) WHERE completed = FALSE;
CREATE INDEX IF NOT EXISTS idx_habits_user_id ON public.habits(user_id);
CREATE INDEX IF NOT EXISTS idx_announcements_active ON public.announcements(is_active, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_calendar_events_user_date ON public.calendar_events(user_id, event_date);
CREATE INDEX IF NOT EXISTS idx_calendar_events_pending_reminder ON public.calendar_events(user_id, event_date, event_time) WHERE completed = FALSE;
CREATE INDEX IF NOT EXISTS idx_user_feedbacks_updated_at ON public.user_feedbacks(updated_at DESC);

-- 10. KEAMANAN AKSES TINGKAT BARIS (ROW LEVEL SECURITY)
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.journals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agendas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.targets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.habits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calendar_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_feedbacks ENABLE ROW LEVEL SECURITY;

-- 10A. FUNGSI HELPER ROLE ADMIN RESMI & PROTEKSI KOLOM ROLE
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (
    COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin'
    OR (
      auth.uid() IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM public.user_profiles up
        WHERE up.id = auth.uid()
          AND up.role = 'admin'
      )
    )
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.protect_user_profile_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.role IS NULL OR NEW.role = '' THEN
      NEW.role := 'user';
    ELSIF NEW.role <> 'user' THEN
      IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
        NEW.role := 'user';
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.role IS DISTINCT FROM OLD.role THEN
    IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
      RAISE EXCEPTION 'Akses ditolak: hanya administrator yang dapat mengubah role pengguna.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_user_profile_role ON public.user_profiles;
CREATE TRIGGER trg_protect_user_profile_role
  BEFORE INSERT OR UPDATE ON public.user_profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_user_profile_role();

-- 10B. KEBIJAKAN AKSES PRIVAT (RLS POLICIES)
DROP POLICY IF EXISTS "Users can view own profile" ON public.user_profiles;
CREATE POLICY "Users can view own profile" ON public.user_profiles FOR SELECT
USING (
  auth.uid() = id
  OR public.is_admin()
);

DROP POLICY IF EXISTS "Users can insert own profile" ON public.user_profiles;
CREATE POLICY "Users can insert own profile" ON public.user_profiles FOR INSERT
WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update own profile" ON public.user_profiles;
CREATE POLICY "Users can update own profile" ON public.user_profiles FOR UPDATE
USING (auth.uid() = id OR public.is_admin())
WITH CHECK (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "Users can delete own profile" ON public.user_profiles;
CREATE POLICY "Users can delete own profile" ON public.user_profiles FOR DELETE
USING (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "Users can view own journals" ON public.journals;
CREATE POLICY "Users can view own journals" ON public.journals FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own journals" ON public.journals;
CREATE POLICY "Users can insert own journals" ON public.journals FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own journals" ON public.journals;
CREATE POLICY "Users can update own journals" ON public.journals FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own journals" ON public.journals;
CREATE POLICY "Users can delete own journals" ON public.journals FOR DELETE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view own agendas" ON public.agendas;
CREATE POLICY "Users can view own agendas" ON public.agendas FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own agendas" ON public.agendas;
CREATE POLICY "Users can insert own agendas" ON public.agendas FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own agendas" ON public.agendas;
CREATE POLICY "Users can update own agendas" ON public.agendas FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own agendas" ON public.agendas;
CREATE POLICY "Users can delete own agendas" ON public.agendas FOR DELETE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view own wallets" ON public.wallets;
CREATE POLICY "Users can view own wallets" ON public.wallets FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own wallets" ON public.wallets;
CREATE POLICY "Users can insert own wallets" ON public.wallets FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own wallets" ON public.wallets;
CREATE POLICY "Users can update own wallets" ON public.wallets FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own wallets" ON public.wallets;
CREATE POLICY "Users can delete own wallets" ON public.wallets FOR DELETE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view own targets" ON public.targets;
CREATE POLICY "Users can view own targets" ON public.targets FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own targets" ON public.targets;
CREATE POLICY "Users can insert own targets" ON public.targets FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own targets" ON public.targets;
CREATE POLICY "Users can update own targets" ON public.targets FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own targets" ON public.targets;
CREATE POLICY "Users can delete own targets" ON public.targets FOR DELETE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view own habits" ON public.habits;
CREATE POLICY "Users can view own habits" ON public.habits FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own habits" ON public.habits;
CREATE POLICY "Users can insert own habits" ON public.habits FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own habits" ON public.habits;
CREATE POLICY "Users can update own habits" ON public.habits FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own habits" ON public.habits;
CREATE POLICY "Users can delete own habits" ON public.habits FOR DELETE USING (auth.uid() = user_id);

-- Kebijakan Akses Pengumuman Aplikasi (announcements)
-- Semua pengguna terautentikasi / publik dapat melihat pengumuman yang aktif
DROP POLICY IF EXISTS "Anyone can view active announcements" ON public.announcements;
CREATE POLICY "Anyone can view active announcements" ON public.announcements FOR SELECT
USING (
  is_active = TRUE
  OR public.is_admin()
);

-- Hanya Admin (role = 'admin') yang dapat membuat, memperbarui, dan menghapus pengumuman
DROP POLICY IF EXISTS "Admins can insert announcements" ON public.announcements;
CREATE POLICY "Admins can insert announcements" ON public.announcements FOR INSERT
WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can update announcements" ON public.announcements;
CREATE POLICY "Admins can update announcements" ON public.announcements FOR UPDATE
USING (public.is_admin())
WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can delete announcements" ON public.announcements;
CREATE POLICY "Admins can delete announcements" ON public.announcements FOR DELETE
USING (public.is_admin());

-- Kebijakan Akses Kalender Jadwal Acara (calendar_events) - Strict user_id RLS
DROP POLICY IF EXISTS "Users can view own calendar events" ON public.calendar_events;
CREATE POLICY "Users can view own calendar events" ON public.calendar_events FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own calendar events" ON public.calendar_events;
CREATE POLICY "Users can insert own calendar events" ON public.calendar_events FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own calendar events" ON public.calendar_events;
CREATE POLICY "Users can update own calendar events" ON public.calendar_events FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own calendar events" ON public.calendar_events;
CREATE POLICY "Users can delete own calendar events" ON public.calendar_events FOR DELETE USING (auth.uid() = user_id);

-- Kebijakan Akses Penilaian & Saran Pengguna (user_feedbacks)
DROP POLICY IF EXISTS "Users and admin can view feedbacks" ON public.user_feedbacks;
DROP POLICY IF EXISTS "Admin or owner can view feedbacks" ON public.user_feedbacks;
CREATE POLICY "Users and admin can view feedbacks" ON public.user_feedbacks FOR SELECT
USING (
  auth.uid() = user_id
  OR public.is_admin()
);

DROP POLICY IF EXISTS "Users can insert own feedback" ON public.user_feedbacks;
CREATE POLICY "Users can insert own feedback" ON public.user_feedbacks FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own feedback" ON public.user_feedbacks;
CREATE POLICY "Users can update own feedback" ON public.user_feedbacks FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own feedback" ON public.user_feedbacks;
CREATE POLICY "Users can delete own feedback" ON public.user_feedbacks FOR DELETE USING (auth.uid() = user_id);

-- 11. SUPABASE REALTIME REPLICATION (SINKRONISASI REALTIME HP <-> LAPTOP)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    CREATE PUBLICATION supabase_realtime;
  END IF;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.user_profiles, public.journals, public.agendas, public.wallets, public.targets, public.habits, public.announcements, public.calendar_events, public.user_feedbacks;
  EXCEPTION
    WHEN duplicate_object THEN NULL;
    WHEN others THEN NULL;
  END;
END $$;

-- 12. OTOMATIS INISIALISASI PROFIL PENGGUNA BARU DARI AUTH.USERS
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.user_profiles (id, email, full_name, role, streak_days)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(
      NULLIF(NEW.raw_user_meta_data->>'full_name', ''),
      NULLIF(NEW.raw_user_meta_data->>'name', ''),
      NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
      'Pengguna Baru'
    ),
    'user',
    0
  )
  ON CONFLICT (id) DO UPDATE
  SET
    email = COALESCE(EXCLUDED.email, public.user_profiles.email),
    full_name = COALESCE(NULLIF(public.user_profiles.full_name, ''), EXCLUDED.full_name);
  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 13. SUPABASE STORAGE: PRIVATE BUCKET 'profiles' UNTUK FOTO PROFIL PENGGUNA
-- Membuat bucket 'profiles' dengan akses private (public = false)
INSERT INTO storage.buckets (id, name, public)
VALUES ('profiles', 'profiles', false)
ON CONFLICT (id) DO UPDATE SET public = false;

-- Kebijakan Akses: Pengguna dapat mengunggah file foto ke foldernya sendiri (folder nama: auth.uid())
DROP POLICY IF EXISTS "Users can upload their own profile avatar" ON storage.objects;
CREATE POLICY "Users can upload their own profile avatar"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'profiles' AND 
  (storage.foldername(name))[1] = auth.uid()::text
);

-- Kebijakan Akses: Pengguna dapat membaca foto profil mereka sendiri
DROP POLICY IF EXISTS "Users can view their own profile avatar" ON storage.objects;
CREATE POLICY "Users can view their own profile avatar"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'profiles' AND 
  (storage.foldername(name))[1] = auth.uid()::text
);

-- Kebijakan Akses: Pengguna dapat memperbarui atau menghapus foto profil mereka sendiri
DROP POLICY IF EXISTS "Users can update and delete their own profile avatar" ON storage.objects;
CREATE POLICY "Users can update and delete their own profile avatar"
ON storage.objects FOR ALL
TO authenticated
USING (
  bucket_id = 'profiles' AND 
  (storage.foldername(name))[1] = auth.uid()::text
);

-- 14. TABEL ARSIP LAPORAN PDF BULANAN (pdf_reports)
CREATE TABLE IF NOT EXISTS public.pdf_reports (
    id TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    period_year INT NOT NULL,
    period_month INT NOT NULL,
    file_name TEXT NOT NULL,
    storage_path TEXT NOT NULL,
    file_size BIGINT DEFAULT 0,
    status TEXT DEFAULT 'Tersedia',
    expires_at TIMESTAMPTZ,
    error_log TEXT,
    summary_data JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Row Level Security (RLS) untuk tabel pdf_reports
ALTER TABLE public.pdf_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own pdf reports" ON public.pdf_reports;
CREATE POLICY "Users can view own pdf reports" 
ON public.pdf_reports FOR SELECT 
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own pdf reports" ON public.pdf_reports;
CREATE POLICY "Users can insert own pdf reports" 
ON public.pdf_reports FOR INSERT 
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own pdf reports" ON public.pdf_reports;
CREATE POLICY "Users can update own pdf reports" 
ON public.pdf_reports FOR UPDATE 
USING (auth.uid() = user_id) 
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own pdf reports" ON public.pdf_reports;
CREATE POLICY "Users can delete own pdf reports" 
ON public.pdf_reports FOR DELETE 
USING (auth.uid() = user_id);

-- 15. SUPABASE STORAGE: BUCKET 'monthly-reports' UNTUK ARSIP PDF BULANAN
INSERT INTO storage.buckets (id, name, public)
VALUES ('monthly-reports', 'monthly-reports', false)
ON CONFLICT (id) DO UPDATE SET public = false;

-- Kebijakan Akses: Pengguna dapat mengunggah laporan bulanan ke folder mereka (folder: auth.uid())
DROP POLICY IF EXISTS "Users can upload their own monthly reports" ON storage.objects;
CREATE POLICY "Users can upload their own monthly reports"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'monthly-reports' AND 
  (storage.foldername(name))[1] = auth.uid()::text
);

-- Kebijakan Akses: Pengguna dapat membaca laporan bulanan mereka sendiri
DROP POLICY IF EXISTS "Users can view their own monthly reports" ON storage.objects;
CREATE POLICY "Users can view their own monthly reports"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'monthly-reports' AND 
  (storage.foldername(name))[1] = auth.uid()::text
);

-- Kebijakan Akses: Pengguna dapat menghapus laporan bulanan mereka sendiri
DROP POLICY IF EXISTS "Users can delete their own monthly reports" ON storage.objects;
CREATE POLICY "Users can delete their own monthly reports"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'monthly-reports' AND 
  (storage.foldername(name))[1] = auth.uid()::text
);

-- Kebijakan Akses Tambahan: Memungkinkan akses upload dan download jika user belum login (guest mode)
DROP POLICY IF EXISTS "Allow anon upload monthly reports" ON storage.objects;
CREATE POLICY "Allow anon upload monthly reports"
ON storage.objects FOR INSERT
TO anon
WITH CHECK (
  bucket_id = 'monthly-reports'
);

DROP POLICY IF EXISTS "Allow anon view monthly reports" ON storage.objects;
CREATE POLICY "Allow anon view monthly reports"
ON storage.objects FOR SELECT
TO anon
USING (
  bucket_id = 'monthly-reports'
);

DROP POLICY IF EXISTS "Allow anon delete monthly reports" ON storage.objects;
CREATE POLICY "Allow anon delete monthly reports"
ON storage.objects FOR DELETE
TO anon
USING (
  bucket_id = 'monthly-reports'
);

-- 16. SINKRONISASI PENGGUNA BARU & PENETAPAN ROLE ADMIN RESMI DI DATABASE SUPABASE
-- Backfill pengguna yang sudah terdaftar di auth.users namun belum memiliki baris di user_profiles (default 'user')
INSERT INTO public.user_profiles (id, email, full_name, role, streak_days)
SELECT
  u.id,
  u.email,
  COALESCE(
    NULLIF(u.raw_user_meta_data->>'full_name', ''),
    NULLIF(u.raw_user_meta_data->>'name', ''),
    NULLIF(split_part(COALESCE(u.email, ''), '@', 1), ''),
    'Pengguna Baru'
  ),
  'user',
  0
FROM auth.users u
WHERE NOT EXISTS (
  SELECT 1 FROM public.user_profiles up WHERE up.id = u.id
)
ON CONFLICT (id) DO NOTHING;

-- Menetapkan role 'admin' secara resmi di kolom public.user_profiles.role (bukan pengecekan di kode frontend).
INSERT INTO public.user_profiles (id, email, full_name, role)
SELECT
  u.id,
  u.email,
  COALESCE(u.raw_user_meta_data->>'full_name', split_part(u.email, '@', 1)),
  'admin'
FROM auth.users u
WHERE LOWER(u.email) = 'kamalizudin36@gmail.com'
ON CONFLICT (id) DO UPDATE SET role = 'admin';

-- 17. TABEL LANGGANAN PUSH NOTIFICATION VAPID (push_subscriptions)
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
    id TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    endpoint TEXT NOT NULL UNIQUE,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    subscription JSONB NOT NULL,
    user_agent TEXT,
    timezone TEXT DEFAULT 'Asia/Jakarta',
    notification_prefs JSONB DEFAULT '{"enabled":true,"calendarReminders":true,"habitReminders":false,"agendaReminders":true,"agendaPreCutoffReminder":true,"closedMonthKeys":[]}'::JSONB,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.push_subscriptions ADD COLUMN IF NOT EXISTS user_agent TEXT;
ALTER TABLE public.push_subscriptions ADD COLUMN IF NOT EXISTS timezone TEXT DEFAULT 'Asia/Jakarta';
ALTER TABLE public.push_subscriptions ADD COLUMN IF NOT EXISTS notification_prefs JSONB DEFAULT '{"enabled":true,"calendarReminders":true,"habitReminders":false,"agendaReminders":true,"agendaPreCutoffReminder":true,"closedMonthKeys":[]}'::JSONB;
ALTER TABLE public.push_subscriptions ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE;
ALTER TABLE public.push_subscriptions ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE public.push_subscriptions ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- Bersihkan baris duplikat lama yang memiliki endpoint sama (pertahankan baris terbaru & id aslinya)
WITH ranked_subscriptions AS (
  SELECT
    ctid,
    ROW_NUMBER() OVER (
      PARTITION BY endpoint
      ORDER BY updated_at DESC NULLS LAST, created_at DESC NULLS LAST, id DESC
    ) AS rn
  FROM public.push_subscriptions
)
DELETE FROM public.push_subscriptions p
USING ranked_subscriptions r
WHERE p.ctid = r.ctid
  AND r.rn > 1;

-- Pastikan constraint UNIQUE(endpoint) terpasang walau tabel pernah dibuat tanpa constraint tersebut
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'push_subscriptions'
      AND c.contype IN ('u', 'p')
      AND pg_get_constraintdef(c.oid) ILIKE '%(endpoint)%'
  ) THEN
    ALTER TABLE public.push_subscriptions
      ADD CONSTRAINT push_subscriptions_endpoint_key UNIQUE (endpoint);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.set_push_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_push_subscriptions_updated_at ON public.push_subscriptions;
CREATE TRIGGER trg_push_subscriptions_updated_at
  BEFORE UPDATE ON public.push_subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.set_push_updated_at();

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user_id ON public.push_subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_active ON public.push_subscriptions(is_active) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user_active ON public.push_subscriptions(user_id, is_active);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.push_subscriptions TO authenticated;
GRANT ALL ON TABLE public.push_subscriptions TO service_role;

DROP POLICY IF EXISTS "Users can view own push subscriptions" ON public.push_subscriptions;
CREATE POLICY "Users can view own push subscriptions"
ON public.push_subscriptions FOR SELECT
TO authenticated
USING (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "Users can insert own push subscriptions" ON public.push_subscriptions;
CREATE POLICY "Users can insert own push subscriptions"
ON public.push_subscriptions FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own push subscriptions" ON public.push_subscriptions;
CREATE POLICY "Users can update own push subscriptions"
ON public.push_subscriptions FOR UPDATE
TO authenticated
USING (auth.uid() = user_id OR public.is_admin())
WITH CHECK (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "Users can delete own push subscriptions" ON public.push_subscriptions;
CREATE POLICY "Users can delete own push subscriptions"
ON public.push_subscriptions FOR DELETE
TO authenticated
USING (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "Service role full access push subscriptions" ON public.push_subscriptions;
CREATE POLICY "Service role full access push subscriptions"
ON public.push_subscriptions FOR ALL
TO service_role
USING (true)
WITH CHECK (true);

-- Fungsi RPC aman untuk upsert berdasarkan endpoint sambil mempertahankan id lama & transfer user_id tanpa duplikat
CREATE OR REPLACE FUNCTION public.upsert_my_push_subscription(
  p_endpoint TEXT,
  p_p256dh TEXT,
  p_auth TEXT,
  p_subscription JSONB,
  p_user_agent TEXT DEFAULT NULL,
  p_timezone TEXT DEFAULT 'Asia/Jakarta',
  p_notification_prefs JSONB DEFAULT '{}'::JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_endpoint TEXT := BTRIM(COALESCE(p_endpoint, ''));
  v_existing_id TEXT;
  v_prev_user_id UUID;
  v_target_id TEXT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Autentikasi diperlukan untuk menyimpan push subscription.';
  END IF;
  IF v_endpoint = '' THEN
    RAISE EXCEPTION 'Endpoint push subscription tidak boleh kosong.';
  END IF;

  SELECT id, user_id
  INTO v_existing_id, v_prev_user_id
  FROM public.push_subscriptions
  WHERE endpoint = v_endpoint
  ORDER BY updated_at DESC NULLS LAST, created_at DESC NULLS LAST, id DESC
  LIMIT 1;

  IF v_existing_id IS NOT NULL THEN
    DELETE FROM public.push_subscriptions
    WHERE endpoint = v_endpoint
      AND id <> v_existing_id;

    UPDATE public.push_subscriptions
    SET
      user_id = v_user_id,
      p256dh = p_p256dh,
      auth = p_auth,
      subscription = p_subscription,
      user_agent = p_user_agent,
      timezone = COALESCE(NULLIF(BTRIM(p_timezone), ''), 'Asia/Jakarta'),
      notification_prefs = COALESCE(p_notification_prefs, '{}'::JSONB),
      is_active = TRUE,
      updated_at = NOW()
    WHERE id = v_existing_id;

    RETURN jsonb_build_object(
      'id', v_existing_id,
      'action', 'updated',
      'reassigned', (v_prev_user_id IS DISTINCT FROM v_user_id)
    );
  END IF;

  v_target_id := 'push_' || substr(md5(v_endpoint), 1, 24);

  INSERT INTO public.push_subscriptions (
    id,
    user_id,
    endpoint,
    p256dh,
    auth,
    subscription,
    user_agent,
    timezone,
    notification_prefs,
    is_active,
    created_at,
    updated_at
  )
  VALUES (
    v_target_id,
    v_user_id,
    v_endpoint,
    p_p256dh,
    p_auth,
    p_subscription,
    p_user_agent,
    COALESCE(NULLIF(BTRIM(p_timezone), ''), 'Asia/Jakarta'),
    COALESCE(p_notification_prefs, '{}'::JSONB),
    TRUE,
    NOW(),
    NOW()
  )
  ON CONFLICT (endpoint) DO UPDATE SET
    user_id = EXCLUDED.user_id,
    p256dh = EXCLUDED.p256dh,
    auth = EXCLUDED.auth,
    subscription = EXCLUDED.subscription,
    user_agent = EXCLUDED.user_agent,
    timezone = EXCLUDED.timezone,
    notification_prefs = EXCLUDED.notification_prefs,
    is_active = TRUE,
    updated_at = NOW()
  RETURNING id INTO v_target_id;

  RETURN jsonb_build_object(
    'id', v_target_id,
    'action', 'created',
    'reassigned', FALSE
  );
END;
$$;

REVOKE ALL ON FUNCTION public.upsert_my_push_subscription(TEXT, TEXT, TEXT, JSONB, TEXT, TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.upsert_my_push_subscription(TEXT, TEXT, TEXT, JSONB, TEXT, TEXT, JSONB) TO authenticated, service_role;

-- 18. TABEL LOG PENGIRIMAN PUSH TERJADWAL & ANTI-DUPLIKASI (push_notification_logs)
CREATE TABLE IF NOT EXISTS public.push_notification_logs (
    id TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    dedup_key TEXT NOT NULL,
    notification_type TEXT NOT NULL,
    metadata JSONB DEFAULT '{}'::JSONB,
    sent_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (user_id, dedup_key)
);

ALTER TABLE public.push_notification_logs ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}'::JSONB;
ALTER TABLE public.push_notification_logs ADD COLUMN IF NOT EXISTS sent_at TIMESTAMPTZ DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_push_notification_logs_user_dedup ON public.push_notification_logs(user_id, dedup_key);
CREATE INDEX IF NOT EXISTS idx_push_notification_logs_user_sent_at ON public.push_notification_logs(user_id, sent_at DESC);
CREATE INDEX IF NOT EXISTS idx_push_notification_logs_sent_at ON public.push_notification_logs(sent_at DESC);

ALTER TABLE public.push_notification_logs ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.push_notification_logs TO authenticated;
GRANT ALL ON TABLE public.push_notification_logs TO service_role;

DROP POLICY IF EXISTS "Users can view own push notification logs" ON public.push_notification_logs;
CREATE POLICY "Users can view own push notification logs"
ON public.push_notification_logs FOR SELECT
TO authenticated
USING (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "Users can insert own push notification logs" ON public.push_notification_logs;
CREATE POLICY "Users can insert own push notification logs"
ON public.push_notification_logs FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own push notification logs" ON public.push_notification_logs;
CREATE POLICY "Users can update own push notification logs"
ON public.push_notification_logs FOR UPDATE
TO authenticated
USING (auth.uid() = user_id OR public.is_admin())
WITH CHECK (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "Users can delete own push notification logs" ON public.push_notification_logs;
CREATE POLICY "Users can delete own push notification logs"
ON public.push_notification_logs FOR DELETE
TO authenticated
USING (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "Service role full access push notification logs" ON public.push_notification_logs;
CREATE POLICY "Service role full access push notification logs"
ON public.push_notification_logs FOR ALL
TO service_role
USING (true)
WITH CHECK (true);

-- 19. TABEL STATUS PENUTUPAN BULAN PENGGUNA (monthly_closures - Format YYYY-MM)
CREATE TABLE IF NOT EXISTS public.monthly_closures (
    id TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    period_key TEXT NOT NULL CHECK (period_key ~ '^[0-9]{4}-[0-9]{2}$'),
    period_year INT NOT NULL,
    period_month INT NOT NULL CHECK (period_month BETWEEN 1 AND 12),
    closed_at TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (user_id, period_key)
);

CREATE INDEX IF NOT EXISTS idx_monthly_closures_user_period ON public.monthly_closures(user_id, period_key);

ALTER TABLE public.monthly_closures ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.monthly_closures TO authenticated;
GRANT ALL ON TABLE public.monthly_closures TO service_role;

DROP POLICY IF EXISTS "Users can view own monthly closures" ON public.monthly_closures;
CREATE POLICY "Users can view own monthly closures"
ON public.monthly_closures FOR SELECT
TO authenticated
USING (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "Users can insert own monthly closures" ON public.monthly_closures;
CREATE POLICY "Users can insert own monthly closures"
ON public.monthly_closures FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own monthly closures" ON public.monthly_closures;
CREATE POLICY "Users can update own monthly closures"
ON public.monthly_closures FOR UPDATE
TO authenticated
USING (auth.uid() = user_id OR public.is_admin())
WITH CHECK (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "Users can delete own monthly closures" ON public.monthly_closures;
CREATE POLICY "Users can delete own monthly closures"
ON public.monthly_closures FOR DELETE
TO authenticated
USING (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "Service role full access monthly closures" ON public.monthly_closures;
CREATE POLICY "Service role full access monthly closures"
ON public.monthly_closures FOR ALL
TO service_role
USING (true)
WITH CHECK (true);

-- Pastikan service_role juga memiliki akses penuh pada tabel data pendukung penjadwal notifikasi
GRANT ALL ON TABLE public.user_profiles TO service_role;
GRANT ALL ON TABLE public.habits TO service_role;
GRANT ALL ON TABLE public.targets TO service_role;
GRANT ALL ON TABLE public.calendar_events TO service_role;
GRANT ALL ON TABLE public.pdf_reports TO service_role;
`;

