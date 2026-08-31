/*
# Create cash management tables

## Summary
Adds a cash register (caisse) to track money flowing in and out of the business.
Every completed sale automatically creates a cash-in transaction. Administrators
can manually record cash-out transactions for expenses like detergent, bleach,
nutrition, or any other operational cost. The running balance is always
visible on the Caisse page and in the daily report.

## New Tables

### cash_transactions
- `id` (uuid, primary key)
- `type` (text, not null) — 'in' for money entering the register, 'out' for expenses
- `amount` (numeric, not null, must be > 0)
- `description` (text, not null) — what the expense or income is about
- `category` (text, nullable) — free-text grouping (e.g. "Produits ménagers", "Nutrition")
- `reference_type` (text, nullable) — 'sale', 'manual', etc.
- `reference_id` (uuid, nullable) — links to the source record (e.g. sale id)
- `user_id` (uuid, not null, defaults to auth.uid()) — who recorded the transaction
- `created_at` (timestamptz, default now())

## Security
- RLS enabled.
- All authenticated users can SELECT (staff need to see the cash balance).
- All authenticated users can INSERT (secretaries record sales, admins record expenses).
- UPDATE and DELETE are admin-only to prevent tampering with the audit trail.

## Notes
1. A trigger `add_cash_from_sale` automatically inserts a cash-in row whenever
   a completed sale is created, so the register always reflects sale revenue.
2. The running balance is computed client-side by summing all transactions.
3. Expense categories are free-text; common ones include detergent, bleach,
   nutrition, utilities, transport, etc.
*/

CREATE TABLE IF NOT EXISTS cash_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL CHECK (type IN ('in', 'out')),
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  description text NOT NULL,
  category text,
  reference_type text,
  reference_id uuid,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE cash_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "cash_select_authenticated" ON cash_transactions;
CREATE POLICY "cash_select_authenticated" ON cash_transactions FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "cash_insert_authenticated" ON cash_transactions;
CREATE POLICY "cash_insert_authenticated" ON cash_transactions FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "cash_update_admin" ON cash_transactions;
CREATE POLICY "cash_update_admin" ON cash_transactions FOR UPDATE
  TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "cash_delete_admin" ON cash_transactions;
CREATE POLICY "cash_delete_admin" ON cash_transactions FOR DELETE
  TO authenticated USING (public.is_admin());

CREATE INDEX IF NOT EXISTS idx_cash_transactions_created ON cash_transactions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cash_transactions_type ON cash_transactions(type);
CREATE INDEX IF NOT EXISTS idx_cash_transactions_ref ON cash_transactions(reference_type, reference_id);

-- =========================================================
-- Auto-create cash-in when a sale is completed
-- =========================================================
CREATE OR REPLACE FUNCTION public.add_cash_from_sale()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'completed' THEN
    INSERT INTO public.cash_transactions (type, amount, description, category, reference_type, reference_id, user_id)
    VALUES (
      'in',
      NEW.total,
      'Vente ' || NEW.invoice_number,
      'Ventes',
      'sale',
      NEW.id,
      NEW.user_id
    )
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_sale_created_add_cash ON sales;
CREATE TRIGGER on_sale_created_add_cash
  AFTER INSERT ON sales
  FOR EACH ROW EXECUTE FUNCTION public.add_cash_from_sale();

-- Also add cash when a sale is updated to completed
DROP TRIGGER IF EXISTS on_sale_updated_add_cash ON sales;
CREATE TRIGGER on_sale_updated_add_cash
  AFTER UPDATE ON sales
  FOR EACH ROW WHEN (OLD.status <> 'completed' AND NEW.status = 'completed')
  EXECUTE FUNCTION public.add_cash_from_sale();
