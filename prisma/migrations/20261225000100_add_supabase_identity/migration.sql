ALTER TABLE public.users
  ADD COLUMN supabase_auth_id UUID,
  ADD COLUMN auth_tokens_valid_after TIMESTAMPTZ(6);

CREATE UNIQUE INDEX users_supabase_auth_id_key ON public.users (supabase_auth_id);
