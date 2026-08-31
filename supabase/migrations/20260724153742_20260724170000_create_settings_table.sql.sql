/*
# Create company settings table

## Summary
Adds a singleton `settings` table to store company information that appears
on invoices and reports (name, address, phone, email, tax ID, logo URL,
default currency, default tax rate). Only one row is ever used (id = 1);
a seed row is inserted so the UI always has a record to read and update.

## New Tables

### settings
- `id` (int, primary key, always 1 — singleton pattern)
- `company_name` (text, not null, default 'StockPro')
- `company_address` (text, nullable)
- `company_phone` (text, nullable)
- `company_email` (text, nullable)
- `company_tax_id` (text, nullable) — SIRET / VAT number
- `company_logo_url` (text, nullable)
- `default_currency` (text, not null, default 'EUR')
- `default_tax_rate` (numeric, not null, default 20)
- `updated_at` (timestamptz, default now())

## Security
- RLS enabled on `settings`.
- Any authenticated user can SELECT (needed to show company info on invoices).
- Only admins can UPDATE (via is_admin() helper).
- No INSERT or DELETE policies — the singleton row is seeded in the migration.

## Notes
1. The seed row uses ON CONFLICT so re-running is safe.
2. The default tax rate is 20 (French standard VAT).
*/

CREATE TABLE IF NOT EXISTS settings (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  company_name text NOT NULL DEFAULT 'StockPro',
  company_address text,
  company_phone text,
  company_email text,
  company_tax_id text,
  company_logo_url text,
  default_currency text NOT NULL DEFAULT 'EUR',
  default_tax_rate numeric NOT NULL DEFAULT 20,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE settings ENABLE ROW LEVEL SECURITY;

-- Any authenticated user can read settings (needed for invoices/reports)
DROP POLICY IF EXISTS "settings_select_authenticated" ON settings;
CREATE POLICY "settings_select_authenticated"
ON settings FOR SELECT
TO authenticated
USING (true);

-- Only admins can update settings
DROP POLICY IF EXISTS "settings_update_admin_only" ON settings;
CREATE POLICY "settings_update_admin_only"
ON settings FOR UPDATE
TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

-- Seed the singleton row
INSERT INTO settings (id) VALUES (1)
ON CONFLICT (id) DO NOTHING;
