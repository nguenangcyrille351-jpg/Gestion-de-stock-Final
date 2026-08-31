/*
# Add profile photos for managed users

## Summary
Adds an optional profile photo URL to each user profile and creates a public
storage bucket used only for displaying profile photos.

## Modified tables
- `profiles.avatar_url` (text, nullable) — public URL of the user's profile photo.

## Storage
- Creates the `avatars` bucket as public so profile images can be shown in the
  user list and application navigation.
- Uploads and replacements are performed by the administrator-only edge
  function with the service role; browser users do not receive upload access.

## Security
- Existing authenticated profile RLS remains in place.
- The bucket is readable for display, while write operations stay server-side.

## Notes
1. Existing profiles are unchanged and receive a null photo URL.
2. Photos are limited by the edge function to image files and a small size limit.
*/

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS avatar_url text;

INSERT INTO storage.buckets (id, name, public)
VALUES ('avatars', 'avatars', true)
ON CONFLICT (id) DO UPDATE SET public = true;
