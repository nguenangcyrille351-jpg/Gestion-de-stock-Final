/*
# Add customer location and invoice signatures

1. Purpose
- Store the customer's neighborhood separately from the street address.
- Store the customer and seller signatures captured when a sale is finalized.
- Keep these values with the sale so a later invoice print/download remains accurate.

2. Modified Tables
- `customers.neighborhood` (text, optional): neighborhood or locality of the customer.
- `sales.customer_signature` (text, optional): signature drawing stored as a data URL.
- `sales.seller_signature` (text, optional): seller signature drawing stored as a data URL.

3. Security
- Existing row-level security policies remain in force for both tables.
- No existing data is removed or changed; all new fields are nullable.

4. Important Notes
- Existing customers and sales continue to work without these optional values.
- Signature images are only accepted from authenticated users through the existing sales policies.
*/

ALTER TABLE customers ADD COLUMN IF NOT EXISTS neighborhood text;
ALTER TABLE sales ADD COLUMN IF NOT EXISTS customer_signature text;
ALTER TABLE sales ADD COLUMN IF NOT EXISTS seller_signature text;
