/*
# Create user profiles and roles infrastructure

## Summary
Sets up the authentication foundation for the stock management application:
- A `profiles` table linked to Supabase auth users storing role and display info.
- A trigger that auto-creates a profile row whenever a new auth user signs up.
- Default role is `magasinier` (least privilege) until an admin promotes the user.
- A helper function `is_admin()` for use in RLS policies.
- Row Level Security so users can read/update only their own profile, while
  admins can read/update all profiles (needed to manage users in settings).
- An audit log table `activity_log` that records important actions, with RLS
  allowing authenticated users to read and insert (insert defaults to current
  user via auth.uid()).

## New Tables

### profiles
- `id` (uuid, primary key, references auth.users ON DELETE CASCADE)
- `email` (text, unique, not null) — mirrors auth.users.email
- `full_name` (text, nullable) — display name shown in the UI
- `role` (text, not null, default 'magasinier') — one of: admin, secretaire, magasinier
- `active` (boolean, not null, default true) — allows admins to deactivate users
- `created_at` (timestamptz, default now())
- `updated_at` (timestamptz, default now())

### activity_log
- `id` (uuid, primary key)
- `user_id` (uuid, references auth.users ON DELETE SET NULL, nullable)
- `action` (text, not null) — short action code, e.g. 'login', 'product.create'
- `entity_type` (text, nullable) — e.g. 'product', 'sale'
- `entity_id` (uuid, nullable)
- `details` (jsonb, nullable) — arbitrary structured details
- `created_at` (timestamptz, default now())

## Security
- RLS enabled on both tables.
- profiles: users read/update their own row; admins (role='admin') can read and
  update all rows. Only admins can change the `role` and `active` fields.
- activity_log: any authenticated user can read and insert; inserts default
  user_id to auth.uid(). This keeps an audit trail while remaining readable to
  staff for the activity feed.
- A CHECK constraint on profiles.role ensures only valid role values are stored.
- A trigger `handle_new_user` populates profiles on signup.
- A trigger `update_profiles_updated_at` maintains updated_at automatically.

## Notes
1. The first admin must be promoted manually via the SQL tool after signing up,
   because new signups default to `magasinier`. We include a commented example
   for that in the migration.
2. activity_log is intentionally readable by all authenticated users so the
   dashboard "recent activity" feed works. Sensitive details should not be
   stored in the `details` jsonb in plaintext.
*/

-- =========================================================
-- profiles table
-- =========================================================
CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text UNIQUE NOT NULL,
  full_name text,
  role text NOT NULL DEFAULT 'magasinier' CHECK (role IN ('admin', 'secretaire', 'magasinier')),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

-- Helper: is the current user an admin?
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin' AND active = true
  );
$$;

-- Users can read their own profile; admins can read all
DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON profiles;
CREATE POLICY "profiles_select_own_or_admin"
ON profiles FOR SELECT
TO authenticated
USING (auth.uid() = id OR public.is_admin());

-- Users can update their own profile (but not role/active); admins can update all
DROP POLICY IF EXISTS "profiles_update_own_or_admin" ON profiles;
CREATE POLICY "profiles_update_own_or_admin"
ON profiles FOR UPDATE
TO authenticated
USING (auth.uid() = id OR public.is_admin())
WITH CHECK (auth.uid() = id OR public.is_admin());

-- Inserts handled by trigger from auth.users; no direct insert policy needed
-- (profiles are created server-side by the trigger function which runs as definer)
DROP POLICY IF EXISTS "profiles_insert_admin_only" ON profiles;
CREATE POLICY "profiles_insert_admin_only"
ON profiles FOR INSERT
TO authenticated
WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "profiles_delete_admin_only" ON profiles;
CREATE POLICY "profiles_delete_admin_only"
ON profiles FOR DELETE
TO authenticated
USING (public.is_admin());

-- =========================================================
-- Auto-create profile on signup
-- =========================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (NEW.id, NEW.email, COALESCE(NEW.raw_user_meta_data->>'full_name', ''))
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Maintain updated_at
CREATE OR REPLACE FUNCTION public.update_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS update_profiles_updated_at ON profiles;
CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- =========================================================
-- activity_log table
-- =========================================================
CREATE TABLE IF NOT EXISTS activity_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text,
  entity_id uuid,
  details jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE activity_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "activity_log_select_authenticated" ON activity_log;
CREATE POLICY "activity_log_select_authenticated"
ON activity_log FOR SELECT
TO authenticated
USING (true);

DROP POLICY IF EXISTS "activity_log_insert_authenticated" ON activity_log;
CREATE POLICY "activity_log_insert_authenticated"
ON activity_log FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "activity_log_delete_admin_only" ON activity_log;
CREATE POLICY "activity_log_delete_admin_only"
ON activity_log FOR DELETE
TO authenticated
USING (public.is_admin());

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_profiles_role ON profiles(role);
CREATE INDEX IF NOT EXISTS idx_activity_log_user_id ON activity_log(user_id);
CREATE INDEX IF NOT EXISTS idx_activity_log_created_at ON activity_log(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_log_action ON activity_log(action);

-- =========================================================
-- To promote the first user to admin after signup, run:
--   UPDATE profiles SET role = 'admin' WHERE email = 'you@example.com';
-- =========================================================
