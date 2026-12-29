ALTER TYPE public.post_type ADD VALUE IF NOT EXISTS 'MOMENT_POST';
ALTER TYPE public.invite_visibility ADD VALUE IF NOT EXISTS 'PRIVATE';
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'POST_TAGGED';
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'POST_COMMENTED';

CREATE TABLE public.moment_venues (
  post_id uuid PRIMARY KEY REFERENCES public.posts(id) ON DELETE CASCADE ON UPDATE CASCADE,
  category_id uuid REFERENCES public.activity_categories(id) ON DELETE SET NULL ON UPDATE CASCADE,
  city varchar(100) NOT NULL,
  name varchar(140) NOT NULL,
  latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  provider_id varchar(300) NOT NULL,
  credit varchar(140)
);
CREATE INDEX moment_venues_city_latitude_longitude_idx ON public.moment_venues(city,latitude,longitude);
CREATE INDEX moment_venues_category_id_idx ON public.moment_venues(category_id);

CREATE TABLE public.post_friend_tags (
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE ON UPDATE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  removed_at timestamptz,
  PRIMARY KEY(post_id,user_id)
);
CREATE INDEX post_friend_tags_user_id_post_id_idx ON public.post_friend_tags(user_id,post_id);

CREATE TABLE public.post_comment_threads (
  reply_id uuid PRIMARY KEY REFERENCES public.post_comments(id) ON DELETE CASCADE ON UPDATE CASCADE,
  parent_id uuid NOT NULL REFERENCES public.post_comments(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CHECK (reply_id <> parent_id)
);
CREATE INDEX post_comment_threads_parent_id_idx ON public.post_comment_threads(parent_id);

CREATE TABLE public.business_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.business_profiles(id) ON DELETE CASCADE ON UPDATE CASCADE,
  event_id uuid REFERENCES public.business_events(id) ON DELETE SET NULL ON UPDATE CASCADE,
  content text NOT NULL CHECK (char_length(content) <= 1000),
  image_path text,
  show_venue boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (char_length(btrim(content)) > 0 OR image_path IS NOT NULL)
);
CREATE INDEX business_updates_business_id_created_at_idx ON public.business_updates(business_id,created_at);
CREATE INDEX business_updates_event_id_idx ON public.business_updates(event_id);

ALTER TABLE public.moment_venues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_friend_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_comment_threads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_updates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.moment_venues, public.post_friend_tags, public.post_comment_threads, public.business_updates FROM PUBLIC, anon, authenticated;
