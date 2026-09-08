
CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pair_id uuid NOT NULL REFERENCES public.pairs(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  kind text NOT NULL,
  title text NOT NULL,
  body text,
  link text,
  source_id uuid,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX notifications_dedupe_idx ON public.notifications (recipient_id, kind, source_id) WHERE source_id IS NOT NULL;
CREATE INDEX notifications_recipient_idx ON public.notifications (recipient_id, created_at DESC);

GRANT SELECT, UPDATE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "read own notifications" ON public.notifications
  FOR SELECT TO authenticated
  USING (recipient_id = auth.uid() AND pair_id = public.current_pair_id());

CREATE POLICY "update own notifications" ON public.notifications
  FOR UPDATE TO authenticated
  USING (recipient_id = auth.uid() AND pair_id = public.current_pair_id())
  WITH CHECK (recipient_id = auth.uid() AND pair_id = public.current_pair_id());

CREATE OR REPLACE FUNCTION public.notify_partner(
  _pair_id uuid, _actor_id uuid, _kind text, _title text, _body text, _link text, _source_id uuid
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE _partner uuid;
BEGIN
  SELECT id INTO _partner FROM public.profiles
   WHERE pair_id = _pair_id AND id IS DISTINCT FROM _actor_id
   LIMIT 1;
  IF _partner IS NULL THEN RETURN; END IF;
  INSERT INTO public.notifications (pair_id, recipient_id, actor_id, kind, title, body, link, source_id)
  VALUES (_pair_id, _partner, _actor_id, _kind, _title, _body, _link, _source_id)
  ON CONFLICT DO NOTHING;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_on_message() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  PERFORM public.notify_partner(NEW.pair_id, NEW.sender_id, 'message', 'New message',
    left(NEW.body, 90), '/chat', NEW.id);
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_notify_message AFTER INSERT ON public.messages
FOR EACH ROW EXECUTE FUNCTION public.notify_on_message();

CREATE OR REPLACE FUNCTION public.notify_on_memory() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  PERFORM public.notify_partner(NEW.pair_id, NEW.author_id, 'memory', 'New memory added',
    NEW.title, '/memories', NEW.id);
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_notify_memory AFTER INSERT ON public.memories
FOR EACH ROW EXECUTE FUNCTION public.notify_on_memory();

CREATE OR REPLACE FUNCTION public.notify_on_mood() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  PERFORM public.notify_partner(NEW.pair_id, NEW.user_id, 'mood', 'Mood update',
    'Feeling ' || NEW.mood, '/', NEW.id);
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_notify_mood AFTER INSERT ON public.moods
FOR EACH ROW EXECUTE FUNCTION public.notify_on_mood();

CREATE OR REPLACE FUNCTION public.notify_on_plan_event() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  PERFORM public.notify_partner(NEW.pair_id, NEW.created_by, 'plan_event', 'New plan',
    NEW.title || ' on ' || to_char(NEW.event_date, 'Mon DD'), '/plans', NEW.id);
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_notify_plan_event AFTER INSERT ON public.plan_events
FOR EACH ROW EXECUTE FUNCTION public.notify_on_plan_event();

CREATE OR REPLACE FUNCTION public.notify_on_goal() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.notify_partner(NEW.pair_id, NEW.created_by, 'goal', 'New goal', NEW.title, '/plans', NEW.id);
  ELSIF NEW.completed_at IS NOT NULL AND OLD.completed_at IS NULL THEN
    PERFORM public.notify_partner(NEW.pair_id, NEW.completed_by, 'goal_done', 'Goal completed', NEW.title, '/plans', NEW.id);
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_notify_goal AFTER INSERT OR UPDATE ON public.plan_goals
FOR EACH ROW EXECUTE FUNCTION public.notify_on_goal();

CREATE OR REPLACE FUNCTION public.notify_on_task() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.notify_partner(NEW.pair_id, NEW.created_by, 'task', 'New task', NEW.title, '/plans', NEW.id);
  ELSIF NEW.completed_at IS NOT NULL AND OLD.completed_at IS NULL THEN
    PERFORM public.notify_partner(NEW.pair_id, NEW.completed_by, 'task_done', 'Task completed', NEW.title, '/plans', NEW.id);
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_notify_task AFTER INSERT OR UPDATE ON public.plan_tasks
FOR EACH ROW EXECUTE FUNCTION public.notify_on_task();

CREATE OR REPLACE FUNCTION public.notify_on_us_date() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  PERFORM public.notify_partner(NEW.pair_id, NEW.created_by, 'us_date', 'New important date',
    NEW.title || ' — ' || to_char(NEW.on_date, 'Mon DD'), '/us', NEW.id);
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_notify_us_date AFTER INSERT ON public.us_dates
FOR EACH ROW EXECUTE FUNCTION public.notify_on_us_date();

CREATE OR REPLACE FUNCTION public.notify_on_fun_answer() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  PERFORM public.notify_partner(NEW.pair_id, NEW.user_id, 'fun', 'Fun activity',
    'Your person answered something for you', '/fun', NEW.id);
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_notify_fun_answer AFTER INSERT ON public.fun_answers
FOR EACH ROW EXECUTE FUNCTION public.notify_on_fun_answer();

CREATE OR REPLACE FUNCTION public.notify_on_fun_challenge() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.completed_at IS NOT NULL AND OLD.completed_at IS NULL THEN
    PERFORM public.notify_partner(NEW.pair_id, NEW.completed_by, 'fun_challenge', 'Daily challenge done',
      'Your person completed today''s challenge', '/fun', NEW.id);
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_notify_fun_challenge AFTER UPDATE ON public.fun_challenges
FOR EACH ROW EXECUTE FUNCTION public.notify_on_fun_challenge();

ALTER TABLE public.notifications REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
