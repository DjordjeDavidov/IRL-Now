BEGIN;

CREATE TABLE public.onboarding_states (
  user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  intent varchar(8) NOT NULL CHECK (intent IN ('PERSONAL', 'BUSINESS')),
  step integer NOT NULL DEFAULT 1 CHECK (step BETWEEN 1 AND 5),
  version integer NOT NULL DEFAULT 0,
  draft jsonb NOT NULL DEFAULT '{}'::jsonb,
  age_confirmed_at timestamptz,
  business_completed_at timestamptz
);

CREATE TABLE public.business_access (
  business_id uuid NOT NULL REFERENCES public.business_profiles(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  inviter_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role varchar(12) NOT NULL CHECK (role IN ('MANAGER', 'OWNER')),
  issued_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz,
  PRIMARY KEY (business_id, user_id),
  CHECK (user_id <> inviter_id),
  CHECK (role = 'MANAGER' OR accepted_at IS NULL)
);
CREATE INDEX business_access_user_id_idx ON public.business_access(user_id);
CREATE INDEX business_access_inviter_id_idx ON public.business_access(inviter_id);

CREATE TABLE public.business_notification_preferences (
  business_id uuid NOT NULL REFERENCES public.business_profiles(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  email_updates boolean NOT NULL DEFAULT false,
  PRIMARY KEY (business_id, user_id)
);
CREATE INDEX business_notification_preferences_user_id_idx ON public.business_notification_preferences(user_id);

ALTER TABLE public.onboarding_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_notification_preferences ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.onboarding_states, public.business_access, public.business_notification_preferences FROM PUBLIC;
DO $roles$
DECLARE role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = role_name) THEN
      EXECUTE format('REVOKE ALL ON public.onboarding_states, public.business_access, public.business_notification_preferences FROM %I', role_name);
    END IF;
  END LOOP;
END $roles$;

COMMIT;
