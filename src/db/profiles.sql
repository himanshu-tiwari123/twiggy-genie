CREATE TABLE public.profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  diet text NOT NULL CHECK (diet IN ('veg','jain','eggetarian','nonveg')),
  allergens text[] NOT NULL DEFAULT '{}',
  city text NOT NULL,
  address text NOT NULL DEFAULT '',
  budget integer NOT NULL CHECK (budget > 0),
  token_hash text UNIQUE,
  expires_at timestamptz,
  CHECK (
    (user_id IS NOT NULL AND token_hash IS NULL AND expires_at IS NULL)
    OR (user_id IS NULL AND token_hash IS NOT NULL AND expires_at IS NOT NULL)
  )
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.profiles FROM anon, authenticated;
GRANT SELECT (id,user_id,diet,allergens,city,address,budget),
      INSERT (user_id,diet,allergens,city,address,budget),
      UPDATE (user_id,diet,allergens,city,address,budget)
  ON public.profiles TO authenticated;

CREATE POLICY own_profile ON public.profiles FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);
