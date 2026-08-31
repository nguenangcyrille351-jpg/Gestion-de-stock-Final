/*
# Allow authenticated users to update product stock quantity

## Summary
The original products UPDATE policy was admin-only. This blocks non-admin
users (secretaire, magasinier) from decrementing product stock when creating
sales or adjusting stock. This migration replaces the admin-only UPDATE
policy with one that allows all authenticated users to update products, so
stock decrements during sales and manual stock adjustments work for all staff.

## Security Changes
- Drops the existing "products_update_admin" policy.
- Creates "products_update_authenticated" allowing all authenticated users
  to UPDATE products. This is required because:
  1. Secrétaires create sales, which must decrement product quantities.
  2. Magasiniers adjust stock levels.
  3. Admins retain full access.
- SELECT and DELETE policies are unchanged.
*/

DROP POLICY IF EXISTS "products_update_admin" ON products;
DROP POLICY IF EXISTS "products_update_authenticated" ON products;
CREATE POLICY "products_update_authenticated" ON products FOR UPDATE
  TO authenticated USING (true) WITH CHECK (true);
