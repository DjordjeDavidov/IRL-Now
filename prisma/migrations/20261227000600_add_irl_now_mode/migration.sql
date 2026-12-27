CREATE TABLE public.now_interest_catalog (
  interest_id uuid PRIMARY KEY REFERENCES public.interests(id) ON DELETE CASCADE,
  key varchar(120) NOT NULL,
  categories text[] NOT NULL,
  aliases text[] NOT NULL,
  specific boolean NOT NULL
);
CREATE INDEX now_interest_catalog_key_idx ON public.now_interest_catalog(key);

CREATE TABLE public.now_interest_favorites (
  user_id uuid NOT NULL, interest_id uuid NOT NULL,
  PRIMARY KEY (user_id, interest_id),
  FOREIGN KEY (user_id, interest_id) REFERENCES public.user_interests(user_id, interest_id) ON DELETE CASCADE
);

CREATE TABLE public.now_interest_suggestions (
  normalized varchar(80) PRIMARY KEY, label varchar(80) NOT NULL,
  proposed_by uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  proposed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX now_interest_suggestions_proposed_by_proposed_at_idx ON public.now_interest_suggestions(proposed_by, proposed_at);

CREATE TABLE public.now_plan_interests (
  activity_id uuid NOT NULL REFERENCES public.activities(id) ON DELETE CASCADE,
  interest_id uuid NOT NULL REFERENCES public.interests(id) ON DELETE CASCADE,
  PRIMARY KEY (activity_id, interest_id)
);
CREATE INDEX now_plan_interests_interest_id_idx ON public.now_plan_interests(interest_id);

CREATE TABLE public.now_availability (
  user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(), evaluated_at timestamptz,
  mode varchar(10) NOT NULL CHECK (mode IN ('ONLINE','IN_PERSON','BOTH')),
  city varchar(90) NOT NULL, area varchar(80) NOT NULL,
  travel_km int NOT NULL CHECK (travel_km BETWEEN 0 AND 20),
  setting varchar(10) NOT NULL CHECK (setting IN ('ANY','INDOOR','OUTDOOR')),
  free_only boolean NOT NULL, use_profile boolean NOT NULL, interest_ids uuid[] NOT NULL CHECK (cardinality(interest_ids) <= 20)
);
CREATE INDEX now_availability_expires_at_idx ON public.now_availability(expires_at);
CREATE INDEX now_availability_evaluated_at_updated_at_user_id_idx ON public.now_availability(evaluated_at,updated_at,user_id);

CREATE TABLE public.now_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  interest_id uuid NOT NULL REFERENCES public.interests(id) ON DELETE RESTRICT,
  interest_key varchar(120) NOT NULL,
  mode varchar(10) NOT NULL CHECK (mode IN ('ONLINE','IN_PERSON')),
  city varchar(90) NOT NULL, area varchar(80) NOT NULL,
  setting varchar(10) NOT NULL CHECK (setting IN ('ANY','INDOOR','OUTDOOR')),
  status varchar(12) NOT NULL DEFAULT 'RECRUITING' CHECK (status IN ('RECRUITING','CLOSED','STARTED','ENDED','CANCELLED')),
  capacity int NOT NULL CHECK (capacity BETWEEN 2 AND 12),
  starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL CHECK (ends_at > starts_at),
  chat_opened_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), decision varchar(500)
);
CREATE INDEX now_groups_status_starts_at_id_idx ON public.now_groups(status, starts_at, id);
CREATE INDEX now_groups_interest_key_mode_city_status_starts_at_idx ON public.now_groups(interest_key, mode, city, status, starts_at);

CREATE TABLE public.now_group_members (
  group_id uuid NOT NULL REFERENCES public.now_groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  state varchar(10) NOT NULL DEFAULT 'INVITED' CHECK (state IN ('INVITED','ACCEPTED','DECLINED','LEFT','EXPIRED')),
  offered_until timestamptz NOT NULL, accepted_at timestamptz, last_read_at timestamptz, catch_up jsonb,
  PRIMARY KEY (group_id, user_id), CHECK (state <> 'ACCEPTED' OR accepted_at IS NOT NULL)
);
CREATE INDEX now_group_members_user_id_state_offered_until_idx ON public.now_group_members(user_id,state,offered_until);
CREATE INDEX now_group_members_group_id_state_offered_until_idx ON public.now_group_members(group_id,state,offered_until);

CREATE TABLE public.now_group_messages (
  id uuid PRIMARY KEY, group_id uuid NOT NULL REFERENCES public.now_groups(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 4000), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX now_group_messages_group_id_created_at_id_idx ON public.now_group_messages(group_id,created_at,id);
CREATE INDEX now_group_messages_sender_id_idx ON public.now_group_messages(sender_id);

ALTER TABLE public.now_interest_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.now_interest_favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.now_interest_suggestions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.now_plan_interests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.now_availability ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.now_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.now_group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.now_group_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.now_interest_catalog, public.now_interest_favorites, public.now_interest_suggestions,
  public.now_plan_interests, public.now_availability, public.now_groups, public.now_group_members, public.now_group_messages
  FROM PUBLIC, anon, authenticated;

WITH catalog(key, label, categories, aliases, specific) AS (VALUES
  ('gaming','Gaming',ARRAY['Gaming'],ARRAY['video games','games'],false),
  ('sports','Sports',ARRAY['Sports'],ARRAY['sport','fitness'],false),
  ('outdoors','Outdoors',ARRAY['Adventure'],ARRAY['outdoor activities'],false),
  ('music','Music',ARRAY['Music'],ARRAY['music fans'],false),
  ('movies','Movies',ARRAY['Film'],ARRAY['films','cinema'],false),
  ('food','Food',ARRAY['Food & drink'],ARRAY['foodies'],false),
  ('travel','Travel',ARRAY['Travel'],ARRAY['trips'],false),
  ('technology','Technology',ARRAY['Technology'],ARRAY['tech'],false),
  ('league-of-legends','League of Legends',ARRAY['Gaming','Esports'],ARRAY['lol','league','league of legends'],true),
  ('valorant','Valorant',ARRAY['Gaming','Esports'],ARRAY['val'],true),
  ('counter-strike-2','Counter-Strike 2',ARRAY['Gaming','Esports'],ARRAY['cs2','cs 2','counter strike','counter strike 2'],true),
  ('gta-online','GTA Online',ARRAY['Gaming'],ARRAY['grand theft auto online','gta 5 online'],true),
  ('minecraft','Minecraft',ARRAY['Gaming','Creative'],ARRAY['mc'],true),
  ('the-sims','The Sims',ARRAY['Gaming','Creative'],ARRAY['sims','sims 4'],true),
  ('fortnite','Fortnite',ARRAY['Gaming','Esports'],ARRAY['fortnite battle royale'],true),
  ('dota-2','Dota 2',ARRAY['Gaming','Esports'],ARRAY['dota','dota2'],true),
  ('basketball','Basketball',ARRAY['Sports'],ARRAY['hoops'],true),
  ('football','Football',ARRAY['Sports'],ARRAY['soccer','fudbal'],true),
  ('tennis','Tennis',ARRAY['Sports'],ARRAY['tenis'],true),
  ('volleyball','Volleyball',ARRAY['Sports'],ARRAY['odbojka'],true),
  ('swimming','Swimming',ARRAY['Sports'],ARRAY['plivanje'],true),
  ('padel','Padel',ARRAY['Sports'],ARRAY['padel tennis'],true),
  ('table-tennis','Table tennis',ARRAY['Sports'],ARRAY['ping pong','ping-pong'],true),
  ('karting','Karting',ARRAY['Adventure','Sports'],ARRAY['go karting','go-karting','go kart'],true),
  ('hiking','Hiking',ARRAY['Adventure','Travel'],ARRAY['trekking','planinarenje'],true),
  ('skiing','Skiing',ARRAY['Adventure','Sports'],ARRAY['alpine skiing','skijanje'],true),
  ('snowboarding','Snowboarding',ARRAY['Adventure','Sports'],ARRAY['snowboard'],true),
  ('mountain-biking','Mountain biking',ARRAY['Adventure','Sports'],ARRAY['mtb','mountain bike'],true),
  ('bungee-jumping','Bungee jumping',ARRAY['Adventure'],ARRAY['bungee','bungy'],true),
  ('zipline','Zipline',ARRAY['Adventure'],ARRAY['zip lining','zip line'],true),
  ('rafting','Rafting',ARRAY['Adventure','Travel'],ARRAY['whitewater rafting'],true),
  ('live-music','Live music',ARRAY['Music','Nightlife'],ARRAY['concerts','gigs'],true),
  ('horror-movies','Horror movies',ARRAY['Film'],ARRAY['horror cinema','scary movies'],true),
  ('coffee','Coffee',ARRAY['Food & drink'],ARRAY['cafes','coffee outings'],true),
  ('cocktails','Cocktails',ARRAY['Food & drink','Nightlife'],ARRAY['cocktail bars','mixology'],true),
  ('sushi','Sushi',ARRAY['Food & drink'],ARRAY['sushi tasting'],true),
  ('board-games','Board games',ARRAY['Gaming','Creative'],ARRAY['tabletop games'],true),
  ('photography','Photography',ARRAY['Creative','Travel'],ARRAY['photo walks','street photography'],true),
  ('language-exchange','Language exchange',ARRAY['Creative','Travel'],ARRAY['language meetup'],true),
  ('coding','Coding',ARRAY['Technology','Creative'],ARRAY['programming','software development'],true),
  ('bowling','Bowling',ARRAY['Sports','Nightlife'],ARRAY['ten pin bowling'],true)
), added AS (
  INSERT INTO public.interests(name, slug)
  SELECT c.label,c.key FROM catalog c WHERE NOT EXISTS (
    SELECT 1 FROM public.interests i WHERE lower(i.name)=lower(c.label) OR i.slug=c.key OR lower(i.name)=ANY(c.aliases)
  ) ON CONFLICT DO NOTHING RETURNING id,name,slug
), matched AS (
  SELECT i.id,c.key,c.categories,c.aliases,c.specific,
    row_number() OVER (PARTITION BY i.id ORDER BY (i.slug=c.key) DESC,(lower(i.name)=lower(c.label)) DESC,c.key) AS priority
  FROM (SELECT id,name,slug FROM public.interests UNION ALL SELECT id,name,slug FROM added) i
  JOIN catalog c ON i.slug=c.key OR lower(i.name)=lower(c.label) OR lower(i.name)=ANY(c.aliases)
)
INSERT INTO public.now_interest_catalog(interest_id,key,categories,aliases,specific)
SELECT id,key,categories,aliases,specific FROM matched WHERE priority=1;
