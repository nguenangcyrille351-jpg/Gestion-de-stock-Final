/*
# Create foundational tables for stock management

## Summary
Creates the core data model needed for the dashboard and all subsequent phases:
categories, brands, suppliers, products, customers, sales (+ sale_items),
repairs, and stock_movements. All tables use RLS scoped to authenticated users.
Admins get full CRUD; secretaire and magasinier get read + limited write where
their role needs it (sales, repairs, stock movements).

## New Tables

### categories
- id, name (unique), description, created_at

### brands
- id, name (unique), description, created_at

### suppliers
- id, name, contact_name, email, phone, address, created_at

### products
- id, reference (unique), barcode, name, category_id (FK), brand_id (FK),
  model, serial_number, purchase_price, sale_price, quantity, min_threshold,
  warranty, supplier_id (FK), image_url, description, created_at, updated_at

### customers
- id, name, email, phone, address, created_at

### sales
- id, invoice_number (unique), customer_id (FK nullable), user_id (default auth.uid()),
  subtotal, discount, tax_rate, tax_amount, total, payment_method, status,
  created_at

### sale_items
- id, sale_id (FK CASCADE), product_id (FK), quantity, unit_price, line_total

### repairs
- id, customer_id (FK), device, brand_id (FK nullable), model, serial_number,
  reported_issue, diagnosis, replaced_parts, technician, cost, status,
  created_at, updated_at

### stock_movements
- id, product_id (FK), user_id (default auth.uid()), movement_type (in/out/adjust),
  quantity, reason, reference_type, reference_id, created_at

## Security
- RLS enabled on all tables.
- All authenticated users can SELECT (staff need visibility into catalog/stock).
- INSERT/UPDATE/DELETE: admin can do everything. For role-specific writes
  (sales, sale_items, repairs, stock_movements), all authenticated users can
  insert so secretaire/magasinier can do their jobs. UPDATE/DELETE on most
  catalog tables is admin-only.
- stock quantity has a CHECK >= 0 to prevent negative stock.
*/

-- =========================================================
-- categories
-- =========================================================
CREATE TABLE IF NOT EXISTS categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  description text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "categories_select_authenticated" ON categories;
CREATE POLICY "categories_select_authenticated" ON categories FOR SELECT
  TO authenticated USING (true);
DROP POLICY IF EXISTS "categories_insert_admin" ON categories;
CREATE POLICY "categories_insert_admin" ON categories FOR INSERT
  TO authenticated WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "categories_update_admin" ON categories;
CREATE POLICY "categories_update_admin" ON categories FOR UPDATE
  TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "categories_delete_admin" ON categories;
CREATE POLICY "categories_delete_admin" ON categories FOR DELETE
  TO authenticated USING (public.is_admin());

-- =========================================================
-- brands
-- =========================================================
CREATE TABLE IF NOT EXISTS brands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  description text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE brands ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "brands_select_authenticated" ON brands;
CREATE POLICY "brands_select_authenticated" ON brands FOR SELECT
  TO authenticated USING (true);
DROP POLICY IF EXISTS "brands_insert_admin" ON brands;
CREATE POLICY "brands_insert_admin" ON brands FOR INSERT
  TO authenticated WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "brands_update_admin" ON brands;
CREATE POLICY "brands_update_admin" ON brands FOR UPDATE
  TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "brands_delete_admin" ON brands;
CREATE POLICY "brands_delete_admin" ON brands FOR DELETE
  TO authenticated USING (public.is_admin());

-- =========================================================
-- suppliers
-- =========================================================
CREATE TABLE IF NOT EXISTS suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  contact_name text,
  email text,
  phone text,
  address text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE suppliers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "suppliers_select_authenticated" ON suppliers;
CREATE POLICY "suppliers_select_authenticated" ON suppliers FOR SELECT
  TO authenticated USING (true);
DROP POLICY IF EXISTS "suppliers_insert_admin" ON suppliers;
CREATE POLICY "suppliers_insert_admin" ON suppliers FOR INSERT
  TO authenticated WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "suppliers_update_admin" ON suppliers;
CREATE POLICY "suppliers_update_admin" ON suppliers FOR UPDATE
  TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "suppliers_delete_admin" ON suppliers;
CREATE POLICY "suppliers_delete_admin" ON suppliers FOR DELETE
  TO authenticated USING (public.is_admin());

-- =========================================================
-- products
-- =========================================================
CREATE TABLE IF NOT EXISTS products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference text NOT NULL UNIQUE,
  barcode text,
  name text NOT NULL,
  category_id uuid REFERENCES categories(id) ON DELETE SET NULL,
  brand_id uuid REFERENCES brands(id) ON DELETE SET NULL,
  model text,
  serial_number text,
  purchase_price numeric(12,2) NOT NULL DEFAULT 0 CHECK (purchase_price >= 0),
  sale_price numeric(12,2) NOT NULL DEFAULT 0 CHECK (sale_price >= 0),
  quantity integer NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  min_threshold integer NOT NULL DEFAULT 5 CHECK (min_threshold >= 0),
  warranty text,
  supplier_id uuid REFERENCES suppliers(id) ON DELETE SET NULL,
  image_url text,
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE products ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "products_select_authenticated" ON products;
CREATE POLICY "products_select_authenticated" ON products FOR SELECT
  TO authenticated USING (true);
DROP POLICY IF EXISTS "products_insert_admin" ON products;
CREATE POLICY "products_insert_admin" ON products FOR INSERT
  TO authenticated WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "products_update_admin" ON products;
CREATE POLICY "products_update_admin" ON products FOR UPDATE
  TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "products_delete_admin" ON products;
CREATE POLICY "products_delete_admin" ON products FOR DELETE
  TO authenticated USING (public.is_admin());

CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_brand ON products(brand_id);
CREATE INDEX IF NOT EXISTS idx_products_supplier ON products(supplier_id);
CREATE INDEX IF NOT EXISTS idx_products_quantity ON products(quantity);

-- =========================================================
-- customers
-- =========================================================
CREATE TABLE IF NOT EXISTS customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text,
  phone text,
  address text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "customers_select_authenticated" ON customers;
CREATE POLICY "customers_select_authenticated" ON customers FOR SELECT
  TO authenticated USING (true);
DROP POLICY IF EXISTS "customers_insert_authenticated" ON customers;
CREATE POLICY "customers_insert_authenticated" ON customers FOR INSERT
  TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "customers_update_admin" ON customers;
CREATE POLICY "customers_update_admin" ON customers FOR UPDATE
  TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "customers_delete_admin" ON customers;
CREATE POLICY "customers_delete_admin" ON customers FOR DELETE
  TO authenticated USING (public.is_admin());

-- =========================================================
-- sales + sale_items
-- =========================================================
CREATE TABLE IF NOT EXISTS sales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number text NOT NULL UNIQUE,
  customer_id uuid REFERENCES customers(id) ON DELETE SET NULL,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  subtotal numeric(12,2) NOT NULL DEFAULT 0,
  discount numeric(12,2) NOT NULL DEFAULT 0,
  tax_rate numeric(5,2) NOT NULL DEFAULT 0,
  tax_amount numeric(12,2) NOT NULL DEFAULT 0,
  total numeric(12,2) NOT NULL DEFAULT 0,
  payment_method text,
  status text NOT NULL DEFAULT 'completed' CHECK (status IN ('completed','cancelled','pending')),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE sales ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "sales_select_authenticated" ON sales;
CREATE POLICY "sales_select_authenticated" ON sales FOR SELECT
  TO authenticated USING (true);
DROP POLICY IF EXISTS "sales_insert_authenticated" ON sales;
CREATE POLICY "sales_insert_authenticated" ON sales FOR INSERT
  TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "sales_update_admin" ON sales;
CREATE POLICY "sales_update_admin" ON sales FOR UPDATE
  TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "sales_delete_admin" ON sales;
CREATE POLICY "sales_delete_admin" ON sales FOR DELETE
  TO authenticated USING (public.is_admin());

CREATE INDEX IF NOT EXISTS idx_sales_customer ON sales(customer_id);
CREATE INDEX IF NOT EXISTS idx_sales_created ON sales(created_at DESC);

CREATE TABLE IF NOT EXISTS sale_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id uuid NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price numeric(12,2) NOT NULL DEFAULT 0,
  line_total numeric(12,2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE sale_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "sale_items_select_authenticated" ON sale_items;
CREATE POLICY "sale_items_select_authenticated" ON sale_items FOR SELECT
  TO authenticated USING (true);
DROP POLICY IF EXISTS "sale_items_insert_authenticated" ON sale_items;
CREATE POLICY "sale_items_insert_authenticated" ON sale_items FOR INSERT
  TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "sale_items_update_admin" ON sale_items;
CREATE POLICY "sale_items_update_admin" ON sale_items FOR UPDATE
  TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "sale_items_delete_admin" ON sale_items;
CREATE POLICY "sale_items_delete_admin" ON sale_items FOR DELETE
  TO authenticated USING (public.is_admin());

CREATE INDEX IF NOT EXISTS idx_sale_items_sale ON sale_items(sale_id);
CREATE INDEX IF NOT EXISTS idx_sale_items_product ON sale_items(product_id);

-- =========================================================
-- repairs
-- =========================================================
CREATE TABLE IF NOT EXISTS repairs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid REFERENCES customers(id) ON DELETE SET NULL,
  device text NOT NULL,
  brand_id uuid REFERENCES brands(id) ON DELETE SET NULL,
  model text,
  serial_number text,
  reported_issue text,
  diagnosis text,
  replaced_parts text,
  technician text,
  cost numeric(12,2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'received' CHECK (status IN ('received','diagnostic','repairing','completed','delivered')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE repairs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "repairs_select_authenticated" ON repairs;
CREATE POLICY "repairs_select_authenticated" ON repairs FOR SELECT
  TO authenticated USING (true);
DROP POLICY IF EXISTS "repairs_insert_authenticated" ON repairs;
CREATE POLICY "repairs_insert_authenticated" ON repairs FOR INSERT
  TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "repairs_update_authenticated" ON repairs;
CREATE POLICY "repairs_update_authenticated" ON repairs FOR UPDATE
  TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "repairs_delete_admin" ON repairs;
CREATE POLICY "repairs_delete_admin" ON repairs FOR DELETE
  TO authenticated USING (public.is_admin());

CREATE INDEX IF NOT EXISTS idx_repairs_customer ON repairs(customer_id);
CREATE INDEX IF NOT EXISTS idx_repairs_status ON repairs(status);
CREATE INDEX IF NOT EXISTS idx_repairs_created ON repairs(created_at DESC);

-- =========================================================
-- stock_movements
-- =========================================================
CREATE TABLE IF NOT EXISTS stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  movement_type text NOT NULL CHECK (movement_type IN ('in','out','adjust')),
  quantity integer NOT NULL,
  reason text,
  reference_type text,
  reference_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE stock_movements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "stock_movements_select_authenticated" ON stock_movements;
CREATE POLICY "stock_movements_select_authenticated" ON stock_movements FOR SELECT
  TO authenticated USING (true);
DROP POLICY IF EXISTS "stock_movements_insert_authenticated" ON stock_movements;
CREATE POLICY "stock_movements_insert_authenticated" ON stock_movements FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "stock_movements_delete_admin" ON stock_movements;
CREATE POLICY "stock_movements_delete_admin" ON stock_movements FOR DELETE
  TO authenticated USING (public.is_admin());

CREATE INDEX IF NOT EXISTS idx_stock_movements_product ON stock_movements(product_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_created ON stock_movements(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_movements_type ON stock_movements(movement_type);
