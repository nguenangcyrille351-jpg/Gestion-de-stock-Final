/*
# Enrich cash history with traceability

## Summary
Enhances the cash register audit trail so a manager can reconstruct exactly
what happened in the till on any given date. Today the cash_transactions
table only stores a raw user_id and an optional reference_id pointing at a
sale, which the frontend cannot join to a name or a customer. This migration
adds the columns needed to render a full, filterable history without extra
round-trips, and it records sale cancellations as cash-out movements so
refunds/annulments are traceable.

## Modified tables
### cash_transactions
- `reference_number` (text, nullable) — human-readable reference of the
  source operation (e.g. invoice number for a sale). Backfilled for existing
  sale-linked rows.
- `payment_method` (text, nullable) — mode of paiement copied from the sale
  (cash, card, transfer, check) so the history shows how money moved.
- `customer_name` (text, nullable) — name of the customer when the operation
  is tied to a sale; denormalized for fast display and export.

## New triggers / functions
- `backfill_cash_reference_number` — one-shot UPDATE that fills
  reference_number and customer_name for existing sale-linked rows by
  joining sales + customers.
- `add_cash_from_sale` (updated) — now also copies reference_number
  (invoice_number), payment_method and customer_name into the new
  cash_transactions row.
- `add_cash_out_on_sale_cancel` — new trigger that inserts a cash-out
  transaction when a sale moves to 'cancelled', recording the refund as a
  traceable operation referencing the original invoice. Only fires once per
  sale (guarded by a reference_id uniqueness check).

## Security
- No new tables. RLS on cash_transactions is unchanged: all authenticated
  users can read, the inserting user owns inserts, admins can update/delete.
- The new trigger functions run as SECURITY DEFINER so they can write into
  cash_transactions regardless of the caller's role, exactly like the existing
  add_cash_from_sale trigger.

## Notes
1. Existing rows are backfilled and keep their data; no data is deleted.
2. A cancellation cash-out row is only created once per sale thanks to the
   reference_id guard, so re-saving a cancelled sale does not double-count.
3. payment_method values mirror those allowed on sales (free text today),
   so no CHECK constraint is added to avoid rejecting legacy rows.
*/

ALTER TABLE public.cash_transactions
  ADD COLUMN IF NOT EXISTS reference_number text;
ALTER TABLE public.cash_transactions
  ADD COLUMN IF NOT EXISTS payment_method text;
ALTER TABLE public.cash_transactions
  ADD COLUMN IF NOT EXISTS customer_name text;

-- Backfill existing sale-linked rows with readable reference + customer
UPDATE public.cash_transactions c
SET
  reference_number = s.invoice_number,
  payment_method = s.payment_method,
  customer_name = cust.name
FROM public.sales s
LEFT JOIN public.customers cust ON cust.id = s.customer_id
WHERE c.reference_type = 'sale'
  AND c.reference_id = s.id;

-- Replace the sale trigger with an enriched version
CREATE OR REPLACE FUNCTION public.add_cash_from_sale()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_customer text;
BEGIN
  IF NEW.status = 'completed' THEN
    SELECT name INTO v_customer FROM public.customers WHERE id = NEW.customer_id;

    INSERT INTO public.cash_transactions (
      type, amount, description, category,
      reference_type, reference_id, reference_number,
      payment_method, customer_name, user_id
    )
    VALUES (
      'in',
      NEW.total,
      'Vente ' || NEW.invoice_number,
      'Ventes',
      'sale',
      NEW.id,
      NEW.invoice_number,
      NEW.payment_method,
      v_customer,
      NEW.user_id
    )
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

-- Trigger already exists; no need to recreate.

-- Record a cash-out when a sale is cancelled (refund / annulment)
CREATE OR REPLACE FUNCTION public.add_cash_out_on_sale_cancel()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_customer text;
  v_already boolean;
BEGIN
  IF OLD.status <> 'cancelled' AND NEW.status = 'cancelled' THEN
    -- Guard: only one cancellation cash-out per sale
    SELECT EXISTS (
      SELECT 1 FROM public.cash_transactions
      WHERE reference_type = 'sale_cancel'
        AND reference_id = NEW.id
    ) INTO v_already;

    IF NOT v_already THEN
      SELECT name INTO v_customer FROM public.customers WHERE id = NEW.customer_id;

      INSERT INTO public.cash_transactions (
        type, amount, description, category,
        reference_type, reference_id, reference_number,
        payment_method, customer_name, user_id
      )
      VALUES (
        'out',
        NEW.total,
        'Annulation vente ' || NEW.invoice_number,
        'Annulations',
        'sale_cancel',
        NEW.id,
        NEW.invoice_number,
        NEW.payment_method,
        v_customer,
        NEW.user_id
      );
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_sale_cancelled_add_cash_out ON sales;
CREATE TRIGGER on_sale_cancelled_add_cash_out
  AFTER UPDATE ON sales
  FOR EACH ROW WHEN (OLD.status <> 'cancelled' AND NEW.status = 'cancelled')
  EXECUTE FUNCTION public.add_cash_out_on_sale_cancel();

CREATE INDEX IF NOT EXISTS idx_cash_transactions_ref_num ON public.cash_transactions(reference_number);
CREATE INDEX IF NOT EXISTS idx_cash_transactions_customer ON public.cash_transactions(customer_name);
