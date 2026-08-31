/*
# Add safe user-name lookup for audit trails

## Summary
The cash register history needs to show which user performed each operation.
The existing `profiles` SELECT policy (`profiles_select_own_or_admin`) only
lets a user read their own profile — so a non-admin viewing the cash history
cannot see the names of colleagues who recorded other transactions.

This migration adds a SECURITY DEFINER function `get_user_names(uuid[])`
that returns only display columns (id, full_name, email) for the supplied
user IDs. It is read-only, exposes no sensitive auth fields, and is callable
by any authenticated user so the audit trail is complete for every staff
member — not just admins.

## New functions
- `get_user_names(uuid[])` → TABLE(id uuid, full_name text, email text)
  SECURITY DEFINER, callable by `authenticated`.

## Security
- The function runs with owner privileges to bypass RLS on `profiles`,
  but only returns the three display columns needed for the UI. No passwords,
  metadata, role, or active status are exposed.
- GRANT EXECUTE only to `authenticated` (not `anon`), matching the app's
  sign-in requirement.

## Notes
1. Idempotent — uses `OR REPLACE`.
2. No data is modified or deleted.
*/

CREATE OR REPLACE FUNCTION public.get_user_names(p_user_ids uuid[])
RETURNS TABLE(id uuid, full_name text, email text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id, full_name, email
  FROM public.profiles
  WHERE id = ANY(p_user_ids);
$$;

REVOKE ALL ON FUNCTION public.get_user_names(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_user_names(uuid[]) TO authenticated;
