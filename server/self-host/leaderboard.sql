-- The leaderboard of this instance, and the public profile pages it leads to.
-- Nothing here leaves the instance: the board is ranked from the usage its
-- own users uploaded, the moment it is asked for.
--
-- Who is on the board is each user's own choice, kept in one row per user. A
-- user without a row is on it: the board is public by default, and the row
-- appears the first time a user turns that off or saves a name.
--
-- Row security is on and no role is granted direct access. The functions that
-- read these tables do so with the server role; tokentracker-public-visibility
-- writes a user's own row, after checking the signed-in user itself.
CREATE TABLE IF NOT EXISTS public.tokentracker_user_settings (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  leaderboard_public boolean NOT NULL DEFAULT true,
  leaderboard_anonymous boolean NOT NULL DEFAULT false,
  display_name text,
  github_url text,
  show_github_url boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE public.tokentracker_user_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tokentracker_user_settings FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.tokentracker_user_settings TO project_admin;

-- A link by which a profile that is not on the board can still be shown.
-- Nothing makes one yet; the function that reads the switch reads this table
-- beside the settings, so it is here for it to find. One live link per user.
CREATE TABLE IF NOT EXISTS public.tokentracker_public_views (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  token_hash text NOT NULL,
  revoked_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (user_id,token_hash)
);
CREATE UNIQUE INDEX IF NOT EXISTS tokentracker_public_views_live_idx
  ON public.tokentracker_public_views(user_id) WHERE revoked_at IS NULL;
ALTER TABLE public.tokentracker_public_views ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tokentracker_public_views FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.tokentracker_public_views TO project_admin;

-- What a user is called and shown as: the name set here, else the account's
-- own, else the first part of its address. The account's address and profile
-- are InsForge's, so the role installing this must be able to read them.
DO $check$ BEGIN
  IF NOT has_column_privilege(current_user,'auth.users','email','SELECT')
    OR NOT has_column_privilege(current_user,'auth.users','profile','SELECT') THEN
    RAISE EXCEPTION 'The leaderboard names users by their account: the role installing it must be able to read auth.users.email and auth.users.profile';
  END IF;
END $check$;
CREATE OR REPLACE VIEW public.tokentracker_user_profiles AS
SELECT u.id AS user_id,
  COALESCE(s.display_name,NULLIF(btrim(u.profile->>'name'),''),NULLIF(split_part(u.email,'@',1),'')) AS display_name,
  NULLIF(btrim(u.profile->>'avatar_url'),'') AS avatar_url
FROM auth.users u
LEFT JOIN public.tokentracker_user_settings s ON s.user_id=u.id;
REVOKE ALL ON public.tokentracker_user_profiles FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.tokentracker_user_profiles TO project_admin;

-- The board asks for a window of every user's usage at once, where the
-- account pages ask for one user's. The index they share leads with the user,
-- so this one leads with the hour.
CREATE INDEX IF NOT EXISTS tokentracker_hourly_time_idx ON public.tokentracker_hourly(hour_start);

-- One row per user, source, model and pricing tier over a window, for every
-- user with usage in it. The rows are counted the way account_usage_grouped
-- counts them — account-level sources once across all devices, machine-level
-- sources once per machine among the user's live devices — so the board
-- agrees with what each user's own account page shows. Prices are not
-- computed here: the function that reads this prices the rows itself. Nor is
-- who is on the board: the function asks with every request, so that a user's
-- choice shows the moment it is made.
CREATE OR REPLACE FUNCTION public.self_host_leaderboard_rows(p_from timestamptz,p_to timestamptz)
RETURNS jsonb LANGUAGE sql STABLE
SET search_path TO public, pg_temp
SET statement_timeout TO '8s'
AS $func$
  WITH base AS MATERIALIZED (
    SELECT h.user_id, h.device_id, h.hour_start, h.source, h.model,
      h.total_tokens::bigint AS total_tokens,
      h.input_tokens::bigint AS input_tokens,
      h.output_tokens::bigint AS output_tokens,
      h.cached_input_tokens::bigint AS cached_input_tokens,
      h.cache_creation_input_tokens::bigint AS cache_creation_input_tokens,
      h.reasoning_output_tokens::bigint AS reasoning_output_tokens,
      h.total_cost_usd, h.updated_at
    FROM public.tokentracker_hourly h
    WHERE h.hour_start >= p_from AND h.hour_start < p_to
      AND (
        h.source = 'cursor'
        OR (
          h.source NOT IN ('cursor', 'trae-cn')
          AND EXISTS (SELECT 1 FROM public.tokentracker_devices d
            WHERE d.id = h.device_id AND d.revoked_at IS NULL)
        )
      )
  ), hourly AS (
    (SELECT DISTINCT ON (h.user_id, COALESCE(dm.machine_cluster_id, h.device_id::text), h.hour_start, h.source, h.model)
      h.user_id, h.hour_start, h.source, h.model,
      h.total_tokens, h.input_tokens, h.output_tokens,
      h.cached_input_tokens, h.cache_creation_input_tokens,
      h.reasoning_output_tokens, h.total_cost_usd
    FROM base h
    LEFT JOIN public.tokentracker_device_machine dm ON dm.device_id = h.device_id
    WHERE h.source NOT IN ('cursor', 'trae-cn')
    ORDER BY h.user_id, COALESCE(dm.machine_cluster_id, h.device_id::text),
      h.hour_start, h.source, h.model, h.total_tokens DESC, h.updated_at DESC)

    UNION ALL

    (SELECT DISTINCT ON (h.user_id, h.hour_start, h.source, h.model)
      h.user_id, h.hour_start, h.source, h.model,
      h.total_tokens, h.input_tokens, h.output_tokens,
      h.cached_input_tokens, h.cache_creation_input_tokens,
      h.reasoning_output_tokens, h.total_cost_usd
    FROM base h
    WHERE h.source = 'cursor'
    ORDER BY h.user_id, h.hour_start, h.source, h.model, h.total_tokens DESC, h.updated_at DESC)

    UNION ALL

    (SELECT s.user_id, s.bucket_start, s.source, s.model,
      SUM(s.total_tokens)::bigint, SUM(s.input_tokens)::bigint, SUM(s.output_tokens)::bigint,
      SUM(s.cached_input_tokens)::bigint, SUM(s.cache_creation_input_tokens)::bigint,
      SUM(s.reasoning_output_tokens)::bigint, NULL::numeric
    FROM public.tokentracker_account_session_states s
    WHERE s.bucket_start >= p_from AND s.bucket_start < p_to
      AND s.source = 'trae-cn'
    GROUP BY s.user_id, s.bucket_start, s.source, s.model)
  ), located AS (
    SELECT h.*, public.leaderboard_pricing_tier(h.model, h.hour_start) AS pricing_tier FROM hourly h
  )
  SELECT COALESCE(jsonb_agg(to_jsonb(r) ORDER BY r.user_id, r.source, r.model, r.pricing_tier), '[]'::jsonb) FROM (
    SELECT user_id, source, model, pricing_tier,
      SUM(total_tokens)::bigint AS total_tokens,
      SUM(input_tokens)::bigint AS input_tokens,
      SUM(output_tokens)::bigint AS output_tokens,
      SUM(cached_input_tokens)::bigint AS cached_input_tokens,
      SUM(cache_creation_input_tokens)::bigint AS cache_creation_input_tokens,
      SUM(reasoning_output_tokens)::bigint AS reasoning_output_tokens,
      SUM(total_cost_usd) AS total_cost_usd
    FROM located
    GROUP BY user_id, source, model, pricing_tier
  ) r
$func$;
REVOKE ALL ON FUNCTION public.self_host_leaderboard_rows(timestamptz,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.self_host_leaderboard_rows(timestamptz,timestamptz) TO project_admin;

-- What the board shows of the users it lists: whether each is on it, whether
-- each goes without a name, and the name, the picture and the link to show.
-- A user that has left the board is said so by leaderboard_public, so a
-- profile page can be closed to everybody but its own user. An id that is no
-- account's has no row: an account that is gone is not on the board.
CREATE OR REPLACE FUNCTION public.self_host_leaderboard_users(p_user_ids uuid[])
RETURNS jsonb LANGUAGE sql STABLE
SET search_path TO public, pg_temp
SET statement_timeout TO '8s'
AS $func$
  SELECT COALESCE(jsonb_agg(to_jsonb(r) - 'ord' ORDER BY r.ord), '[]'::jsonb) FROM (
    SELECT u.ord, u.user_id,
      COALESCE(s.leaderboard_public, true) AS leaderboard_public,
      COALESCE(s.leaderboard_anonymous, false) AS leaderboard_anonymous,
      s.github_url,
      COALESCE(s.show_github_url, false) AS show_github_url,
      p.display_name, p.avatar_url
    FROM unnest(p_user_ids) WITH ORDINALITY AS u(user_id, ord)
    JOIN public.tokentracker_user_profiles p ON p.user_id = u.user_id
    LEFT JOIN public.tokentracker_user_settings s ON s.user_id = u.user_id
  ) r
$func$;
REVOKE ALL ON FUNCTION public.self_host_leaderboard_users(uuid[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.self_host_leaderboard_users(uuid[]) TO project_admin;
