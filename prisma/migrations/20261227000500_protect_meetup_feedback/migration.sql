ALTER TABLE public.meetup_feedback ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.meetup_feedback FROM PUBLIC, anon, authenticated;
