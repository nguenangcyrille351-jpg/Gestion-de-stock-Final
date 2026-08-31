/*
# Create role_permissions table for dynamic authorization

## Summary
Adds a `role_permissions` table that stores which resources each role can access,
replacing the hardcoded ROLE_PERMISSIONS in the frontend. This allows admins to
customize permissions per role directly from the Settings page.

## New Tables

### role_permissions
- `id` (uuid, primary key)
- `role` (text, not null) — one of: admin, secretaire, magasinier
- `resource` (text, not null) — e.g. 'dashboard', 'products', 'sales'
- `created_at` (timestamptz, default now())
- Unique constraint on (role, resource) to prevent duplicates

## Security
- RLS enabled on role_permissions.
- All authenticated users can SELECT (they need to know their own permissions).
- Only admins can INSERT, UPDATE, DELETE.
*/

CREATE TABLE IF NOT EXISTS role_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  role text NOT NULL CHECK (role IN ('admin', 'secretaire', 'magasinier')),
  resource text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (role, resource)
);

ALTER TABLE role_permissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "role_permissions_select_authenticated" ON role_permissions;
CREATE POLICY "role_permissions_select_authenticated"
ON role_permissions FOR SELECT
TO authenticated
USING (true);

DROP POLICY IF EXISTS "role_permissions_insert_admin_only" ON role_permissions;
CREATE POLICY "role_permissions_insert_admin_only"
ON role_permissions FOR INSERT
TO authenticated
WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "role_permissions_update_admin_only" ON role_permissions;
CREATE POLICY "role_permissions_update_admin_only"
ON role_permissions FOR UPDATE
TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "role_permissions_delete_admin_only" ON role_permissions;
CREATE POLICY "role_permissions_delete_admin_only"
ON role_permissions FOR DELETE
TO authenticated
USING (public.is_admin());

CREATE INDEX IF NOT EXISTS idx_role_permissions_role ON role_permissions(role);

-- Seed default permissions from the hardcoded values
INSERT INTO role_permissions (role, resource)
SELECT 'admin', r FROM (VALUES
  ('dashboard'), ('products'), ('categories'), ('brands'), ('suppliers'),
  ('purchases'), ('stock'), ('sales'), ('customers'), ('repairs'),
  ('reports'), ('notifications'), ('settings')
) AS t(r)
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions (role, resource)
SELECT 'secretaire', r FROM (VALUES
  ('dashboard'), ('products'), ('sales'), ('customers'), ('repairs'),
  ('notifications')
) AS t(r)
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions (role, resource)
SELECT 'magasinier', r FROM (VALUES
  ('dashboard'), ('products'), ('stock'), ('notifications')
) AS t(r)
ON CONFLICT DO NOTHING;
