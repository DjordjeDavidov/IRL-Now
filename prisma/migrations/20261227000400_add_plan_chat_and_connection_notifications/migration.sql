CREATE TABLE public.plan_chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  activity_id uuid NOT NULL REFERENCES public.activities(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  message text NOT NULL CHECK (char_length(btrim(message)) BETWEEN 1 AND 4000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_plan_chat_messages_activity_time ON public.plan_chat_messages (activity_id, created_at DESC, id);
CREATE INDEX idx_plan_chat_messages_sender_id ON public.plan_chat_messages (sender_id);

CREATE TABLE public.plan_chat_reads (
  activity_id uuid NOT NULL REFERENCES public.activities(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  last_read_at timestamptz NOT NULL,
  PRIMARY KEY (activity_id, user_id)
);

CREATE INDEX idx_plan_chat_reads_user_id ON public.plan_chat_reads (user_id);

ALTER TABLE public.plan_chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plan_chat_reads ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.plan_chat_messages, public.plan_chat_reads FROM PUBLIC, anon, authenticated;

ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'CONNECTION_REQUESTED';
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'CONNECTION_ACCEPTED';
