BEGIN;

CREATE TABLE public.connections (
  user_low_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  user_high_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  requester_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  requested_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz,
  PRIMARY KEY (user_low_id, user_high_id),
  CHECK (user_low_id < user_high_id),
  CHECK (requester_id IN (user_low_id, user_high_id))
);
CREATE INDEX connections_user_high_id_idx ON public.connections(user_high_id);
CREATE INDEX connections_requester_id_idx ON public.connections(requester_id);

CREATE TABLE public.business_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name varchar(100) NOT NULL,
  category varchar(40) NOT NULL,
  description text NOT NULL,
  logo_url text,
  cover_url text,
  address varchar(255) NOT NULL,
  city varchar(100) NOT NULL,
  country varchar(100) NOT NULL,
  latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  website_url text,
  public_contact varchar(120),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX business_profiles_owner_id_idx ON public.business_profiles(owner_id);

CREATE TABLE public.business_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.business_profiles(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES public.activity_categories(id) ON DELETE RESTRICT,
  title varchar(140) NOT NULL,
  description text NOT NULL,
  image_url text,
  start_time timestamptz NOT NULL,
  timezone varchar(80) NOT NULL,
  price varchar(100),
  booking_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX business_events_business_id_start_time_idx ON public.business_events(business_id, start_time);
CREATE INDEX business_events_category_id_idx ON public.business_events(category_id);
CREATE INDEX business_events_start_time_idx ON public.business_events(start_time);

CREATE TABLE public.activity_business_links (
  activity_id uuid PRIMARY KEY REFERENCES public.activities(id) ON DELETE CASCADE,
  business_event_id uuid REFERENCES public.business_events(id) ON DELETE CASCADE,
  business_id uuid REFERENCES public.business_profiles(id) ON DELETE CASCADE,
  CHECK (num_nonnulls(business_event_id, business_id) = 1)
);
CREATE INDEX activity_business_links_business_event_id_idx ON public.activity_business_links(business_event_id);
CREATE INDEX activity_business_links_business_id_idx ON public.activity_business_links(business_id);

ALTER TABLE public.connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_business_links ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.connections, public.business_profiles, public.business_events, public.activity_business_links FROM PUBLIC;
DO $$
DECLARE role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = role_name) THEN
      EXECUTE format('REVOKE ALL ON public.connections, public.business_profiles, public.business_events, public.activity_business_links FROM %I', role_name);
    END IF;
  END LOOP;
END $$;

COMMIT;
