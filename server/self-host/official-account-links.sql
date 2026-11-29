-- Which official cloud account a user of this instance has bound to their
-- account here. The binding is kept for a later "sync to the official cloud":
-- the free tier there takes a daily upload from one device, and somebody who
-- runs on a private instance may still want their place on the official
-- leaderboard. Only the account's identity is kept, never a token or a
-- password: tokentracker-official-link checks a short-lived access token with
-- the official cloud and stores what that answers.
--
-- One row per account on this instance, and one per official account, so an
-- official account cannot be claimed by two accounts here. The row appears
-- the first time an account asks to bind — the official cloud has to be asked
-- about a token before there is anything to store — so it also carries how
-- many times that account has asked in the current window. The function
-- below counts atomically; the link function stops asking the official cloud
-- once an account has used up a window, so a loop here never becomes a stream
-- of requests there.
--
-- Row security is on and no role is granted direct access. The link function
-- reaches rows with the server role and scopes every read and write by the
-- signed-in user.
CREATE TABLE IF NOT EXISTS public.tokentracker_official_account_links (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  official_user_id text UNIQUE,
  official_email text,
  official_display_name text NOT NULL DEFAULT '',
  linked_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  attempt_count integer NOT NULL DEFAULT 0,
  attempt_window_started_at timestamptz
);
ALTER TABLE public.tokentracker_official_account_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tokentracker_official_account_links FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.tokentracker_official_account_links TO project_admin;

-- Counts one verification attempt for the account and returns how many it has
-- made in the current ten-minute window, starting the window over when the
-- last one has closed. Security definer because the table is closed to every
-- client role; the function is too, and is called only by the link function.
CREATE OR REPLACE FUNCTION public.tokentracker_official_link_attempt(p_user_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  v_now timestamptz := clock_timestamp();
  v_count integer;
BEGIN
  INSERT INTO public.tokentracker_official_account_links AS link (user_id,attempt_count,attempt_window_started_at)
  VALUES (p_user_id,1,v_now)
  ON CONFLICT (user_id) DO UPDATE SET
    attempt_window_started_at = CASE
      WHEN link.attempt_window_started_at IS NULL OR link.attempt_window_started_at + interval '10 minutes' <= v_now
      THEN EXCLUDED.attempt_window_started_at ELSE link.attempt_window_started_at END,
    attempt_count = CASE
      WHEN link.attempt_window_started_at IS NULL OR link.attempt_window_started_at + interval '10 minutes' <= v_now
      THEN 1 ELSE link.attempt_count + 1 END
  RETURNING attempt_count INTO v_count;
  RETURN v_count;
END $f$;
REVOKE ALL ON FUNCTION public.tokentracker_official_link_attempt(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.tokentracker_official_link_attempt(uuid) TO project_admin;
