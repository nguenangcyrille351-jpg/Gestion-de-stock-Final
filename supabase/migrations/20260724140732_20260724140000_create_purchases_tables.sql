/*
# Create purchases and purchase_items tables

## Summary
Creates the data model for purchase order management. A purchase represents an
order placed to a supplier for one or more products. Each purchase contains
line items (purchase_items) linking products with quantities and unit prices.
When a purchase is marked as "received", product stock quantities are
automatically incremented and stock_movements entries are created.

## New Tables

### purchases
- id (uuid, primary key)
- reference (text, unique) — human-readable purchase order number e.g. PO-0001
- supplier_id (uuid, FK to suppliers, ON DELETE SET NULL)
- user_id (uuid, NOT NULL, default auth.uid(), FK to auth.users)
- status (text, NOT NULL, default 'pending') — pending, received, cancelled
- total (numeric(12,2), NOT NULL, default 0)
- notes (text, nullable)
- created_at (timestamptz, default now())

### purchase_items
- id (uuid, primary key)
- purchase_id (uuid, NOT NULL, FK to purchases ON DELETE CASCADE)
- product_id (uuid, NOT NULL, FK to products ON DELETE RESTRICT)
- quantity (integer, NOT NULL, CHECK > 0)
- unit_price (numeric(12,2), NOT NULL, default 0)
- line_total (numeric(12,2), NOT NULL, default 0)

## Security
- RLS enabled on both tables.
- All authenticated users can SELECT (staff need visibility into purchases).
- INSERT/UPDATE: all authenticated users can insert purchases and items, and
  update purchase status (magasinier receives orders, secretaire can create).
- DELETE: admin only.
- user_id defaults to auth.uid() so inserts that omit it still satisfy RLS.

## Important Notes
1. Stock is updated via the application layer when a purchase transitions to
   "received" — the frontend increments product.quantity and inserts
   stock_movements rows.
2. The reference column is unique to prevent duplicate purchase order numbers.
*/

-- =========================================================
-- purchases
-- =========================================================
CREATE TABLE IF NOT EXISTS purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference text NOT NULL UNIQUE,
  supplier_id uuid REFERENCES suppliers(id) ON DELETE SET NULL,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','received','cancelled')),
  total numeric(12,2) NOT NULL DEFAULT 0,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE purchases ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "purchases_select_authenticated" ON purchases;
CREATE POLICY "purchases_select_authenticated" ON purchases FOR SELECT
  TO authenticated USING (true);
DROP POLICY IF EXISTS "purchases_insert_authenticated" ON purchases;
CREATE POLICY "purchases_insert_authenticated" ON purchases FOR INSERT
  TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "purchases_update_authenticated" ON purchases;
CREATE POLICY "purchases_update_authenticated" ON purchases FOR UPDATE
  TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "purchases_delete_admin" ON purchases;
CREATE POLICY "purchases_delete_admin" ON purchases FOR DELETE
  TO authenticated USING (public.is_admin());

CREATE INDEX IF NOT EXISTS idx_purchases_supplier ON purchases(supplier_id);
CREATE INDEX IF NOT EXISTS idx_purchases_status ON purchases(status);
CREATE INDEX IF NOT EXISTS idx_purchases_created ON purchases(created_at DESC);

-- =========================================================
-- purchase_items
-- =========================================================
CREATE TABLE IF NOT EXISTS purchase_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_id uuid NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price numeric(12,2) NOT NULL DEFAULT 0,
  line_total numeric(12,2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE purchase_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "purchase_items_select_authenticated" ON purchase_items;
CREATE POLICY "purchase_items_select_authenticated" ON purchase_items FOR SELECT
  TO authenticated USING (true);
DROP POLICY IF EXISTS "purchase_items_insert_authenticated" ON purchase_items;
CREATE POLICY "purchase_items_insert_authenticated" ON purchase_items FOR INSERT
  TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "purchase_items_update_authenticated" ON purchase_items;
CREATE POLICY "purchase_items_update_authenticated" ON purchase_items FOR UPDATE
  TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "purchase_items_delete_admin" ON purchase_items;
CREATE POLICY "purchase_items_delete_admin" ON purchase_items FOR DELETE
  TO authenticated USING (public.is_admin());

CREATE INDEX IF NOT EXISTS idx_purchase_items_purchase ON purchase_items(purchase_id);
CREATE INDEX IF NOT EXISTS idx_purchase_items_product ON purchase_items(product_id);
