-- ============================================================
-- HomeServe — Copy Google profile data into new profiles
-- Migration: 034_google_profile_fields.sql
--
-- Google sign-ups send `name` (and usually `full_name`) plus `avatar_url` / `picture` in the
-- user metadata. handle_new_user() (latest: 018) only read `full_name` and never the photo.
--
-- Change: replace handle_new_user() so that
--   • full_name falls back: full_name → name → email → 'User'
--   • avatar_url is copied from avatar_url, else picture (same order as /auth/callback)
-- Unchanged: the role is still always 'homeowner' (018); SECURITY DEFINER; search_path;
-- ON CONFLICT DO NOTHING. Existing profiles are not touched; the trigger itself is not recreated.
-- ============================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.user_profiles (user_id, role, full_name, phone, email, avatar_url)
  VALUES (
    NEW.id,
    'homeowner'::public.user_role,
    COALESCE(
      NULLIF(NEW.raw_user_meta_data->>'full_name', ''),
      NULLIF(NEW.raw_user_meta_data->>'name', ''),
      NEW.email,
      'User'
    ),
    NEW.raw_user_meta_data->>'phone',
    NEW.email,
    COALESCE(
      NULLIF(NEW.raw_user_meta_data->>'avatar_url', ''),
      NULLIF(NEW.raw_user_meta_data->>'picture', '')
    )
  )
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$;
