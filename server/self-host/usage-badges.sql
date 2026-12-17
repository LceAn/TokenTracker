-- The twelve achievements the official cloud works out, worked out by the
-- instance itself.
--
-- Upstream has one place where those badges are defined and evaluated —
-- scripts/ops/user-badges.sql, in the npm package — and manifest.cjs takes its
-- parts from there as they are, when the install file is built: the catalog
-- that holds every threshold, the table that keeps a user's badges, the
-- numbering that says who reached a tier first, the two reads, and the
-- arithmetic that turns days of usage into badges. Nothing of it is copied
-- into this folder, so a badge is the same badge on both, and a threshold is
-- still written in one file.
--
-- What the official cloud feeds that arithmetic with, a private instance does
-- not have: a rollup a job maintains, and a snapshot of the board. Three pieces
-- take their place, and they are this bundle's own:
--   self_host_usage_deduped   the usage rows, counted the way the board counts
--                             them. The board's own function is made to read
--                             them from here too, so both read one definition;
--   self_host_badges_refresh  upstream's arithmetic over those rows, the place
--                             on the board read from the board as it stands;
--   tokentracker_badge_state  what the usage was when that last ran.
--
-- There is no job. The refresh runs when the board or a badge view is asked
-- for, and only when the usage has changed since the last time — so a badge is
-- current by the next ask, as the board is — or when ten minutes have passed,
-- which catches what changes no usage row: a device revoked, a user leaving
-- the board.
--
-- As upstream: a tier only moves up, a badge once earned stays earned, the days
-- are UTC days, and the thresholds are the official cloud's. They were made for
-- a board of many more users than a private instance has, where nobody holds a
-- place within the first hundred: on a board of a few, every place is.

{{storage}}

-- ── The state of the refresh ────────────────────────────────────────────────

-- One row: when the badges were last worked out, and what the usage was then.
-- Row security is on and no role is granted direct access, as above.
CREATE TABLE IF NOT EXISTS public.tokentracker_badge_state (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  refreshed_at timestamptz NOT NULL,
  usage jsonb NOT NULL
);
ALTER TABLE public.tokentracker_badge_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tokentracker_badge_state FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.tokentracker_badge_state TO project_admin;

-- ── The usage rows the board counts ─────────────────────────────────────────

-- One row per user, machine, hour, source and model over a window, counted the
-- way the board has always counted them: account-level sources once across all
-- devices, machine-level sources once per machine among the user's live
-- devices, Cursor once per account, and TRAE CN by its session states. This
-- was the first half of self_host_leaderboard_rows (step 17); it stands alone
-- so that the board and the badges read the same rows.
CREATE OR REPLACE FUNCTION public.self_host_usage_deduped(p_from timestamptz,p_to timestamptz)
RETURNS TABLE(user_id uuid,hour_start timestamptz,source text,model text,
  total_tokens bigint,input_tokens bigint,output_tokens bigint,cached_input_tokens bigint,
  cache_creation_input_tokens bigint,reasoning_output_tokens bigint,total_cost_usd numeric)
LANGUAGE sql STABLE
SET search_path TO public, pg_temp
AS $func$
  SELECT h.user_id,h.hour_start,h.source,h.model,h.total_tokens,h.input_tokens,h.output_tokens,
    h.cached_input_tokens,h.cache_creation_input_tokens,h.reasoning_output_tokens,h.total_cost_usd
  FROM (
    (SELECT DISTINCT ON (h.user_id, COALESCE(dm.machine_cluster_id, h.device_id::text), h.hour_start, h.source, h.model)
      h.user_id, h.hour_start, h.source, h.model,
      h.total_tokens, h.input_tokens, h.output_tokens,
      h.cached_input_tokens, h.cache_creation_input_tokens,
      h.reasoning_output_tokens, h.total_cost_usd
    FROM (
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
    ) h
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
    FROM (
      SELECT h.user_id, h.device_id, h.hour_start, h.source, h.model,
        h.total_tokens::bigint AS total_tokens,
        h.input_tokens::bigint AS input_tokens,
        h.output_tokens::bigint AS output_tokens,
        h.cached_input_tokens::bigint AS cached_input_tokens,
        h.cache_creation_input_tokens::bigint AS cache_creation_input_tokens,
        h.reasoning_output_tokens::bigint AS reasoning_output_tokens,
        h.total_cost_usd, h.updated_at
      FROM public.tokentracker_hourly h
      WHERE h.hour_start >= p_from AND h.hour_start < p_to AND h.source = 'cursor'
    ) h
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
  ) h
$func$;
REVOKE ALL ON FUNCTION public.self_host_usage_deduped(timestamptz,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.self_host_usage_deduped(timestamptz,timestamptz) TO project_admin;

-- The board's rows, as step 17 made them, reading the rows above: the same
-- answer as before from the same counting.
CREATE OR REPLACE FUNCTION public.self_host_leaderboard_rows(p_from timestamptz,p_to timestamptz)
RETURNS jsonb LANGUAGE sql STABLE
SET search_path TO public, pg_temp
SET statement_timeout TO '8s'
AS $func$
  WITH located AS MATERIALIZED (
    SELECT h.*, public.leaderboard_pricing_tier(h.model, h.hour_start) AS pricing_tier
    FROM public.self_host_usage_deduped(p_from, p_to) h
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

-- ── The refresh ─────────────────────────────────────────────────────────────

-- Upstream's refresh, over the instance's own rows. Called by the board's two
-- functions before they read a badge, with nothing to gain from calling it
-- often: it returns at once unless the usage has changed since it last ran or
-- its last run is older than p_max_age_s. Two parts of upstream's statement
-- are not here and are marked where they go.
--
-- Returns how many rows it wrote; 0 when it had nothing to do.
CREATE OR REPLACE FUNCTION public.self_host_badges_refresh(p_max_age_s integer DEFAULT 600)
RETURNS bigint
LANGUAGE plpgsql
SET search_path TO public, pg_temp
SET work_mem TO '48MB'
SET hash_mem_multiplier TO '2'
SET statement_timeout TO '60s'
SET max_parallel_workers_per_gather TO '0'
AS $func$
DECLARE
  v_state public.tokentracker_badge_state%ROWTYPE;
  v_usage jsonb;
  v_through timestamptz;
  v_upserted bigint;
BEGIN
  -- One at a time. While another ask is computing, this one reads what is kept.
  IF NOT pg_try_advisory_xact_lock(hashtextextended('tokentracker:self-host-badges',0)) THEN
    RETURN 0;
  END IF;

  -- How many rows each usage table holds, and when the last of them was
  -- written. An upload always writes one or the other; so does a merge, a
  -- reset or an account that is gone. Read before anything else, so that it
  -- is the usage the arithmetic below is about to see.
  SELECT jsonb_build_array(
    (SELECT jsonb_build_array(count(*),extract(epoch FROM max(updated_at))::text) FROM public.tokentracker_hourly),
    (SELECT jsonb_build_array(count(*),extract(epoch FROM max(updated_at))::text) FROM public.tokentracker_account_session_states)
  ) INTO v_usage;
  SELECT * INTO v_state FROM public.tokentracker_badge_state WHERE id;
  -- Nothing to do while the usage is as it was and the last computation is young.
  IF FOUND AND v_usage = v_state.usage AND v_state.refreshed_at > clock_timestamp() - make_interval(secs => p_max_age_s) THEN
    RETURN 0;
  END IF;

  -- The days the board's own "total" board ranks: from its first day up to
  -- tomorrow, UTC.
  v_through := (date_trunc('day',clock_timestamp() AT TIME ZONE 'UTC') + interval '1 day') AT TIME ZONE 'UTC';

  WITH
  -- (user, source, model, day). Upstream reads a rollup and a deduped tail
  -- here, cut at a watermark; this is the whole history at once, deduped as the
  -- board dedupes it.
  usm AS (
    SELECT h.user_id, h.source, h.model, (h.hour_start AT TIME ZONE 'UTC')::date AS day,
           SUM(h.total_tokens)  AS tokens,
           SUM(h.output_tokens) AS output_tokens
    FROM public.self_host_usage_deduped('1970-01-01T00:00:00Z'::timestamptz, v_through) h
    GROUP BY h.user_id, h.source, h.model, (h.hour_start AT TIME ZONE 'UTC')::date
  ),
{{days}}
  -- Upstream reads the place from the newest snapshot of the total board,
  -- taken by a job shortly before. The board here has no snapshot: it is ranked
  -- for every ask, by tokens over everything ever uploaded and among the users
  -- on it, and this is that ranking as it stands.
  cur_rank AS (
    SELECT b.user_id,
           ROW_NUMBER() OVER (ORDER BY b.total_tokens DESC, b.user_id) AS rank
    FROM base b
    JOIN public.tokentracker_user_profiles p ON p.user_id = b.user_id
    LEFT JOIN public.tokentracker_user_settings s ON s.user_id = b.user_id
    WHERE COALESCE(s.leaderboard_public, true)
  ),
{{facts}}
  GET DIAGNOSTICS v_upserted = ROW_COUNT;

  -- The usage as it was read before the arithmetic ran: what arrived meanwhile
  -- counts as a change, and the next ask computes again.
  INSERT INTO public.tokentracker_badge_state AS st (id,refreshed_at,usage) VALUES (true,clock_timestamp(),v_usage)
  ON CONFLICT (id) DO UPDATE SET refreshed_at = EXCLUDED.refreshed_at, usage = EXCLUDED.usage;
  RETURN v_upserted;
END
$func$;
REVOKE ALL ON FUNCTION public.self_host_badges_refresh(integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.self_host_badges_refresh(integer) TO project_admin;

-- ── The reads ───────────────────────────────────────────────────────────────

-- Upstream's, as they are: the best three of a user's badges for a list, and
-- all of them for a profile — with the ones not earned yet only for their own
-- user. They name the tables without a schema, as upstream's role finds them;
-- the search path is pinned here for the roles an instance gives.
{{reads}}
ALTER FUNCTION public.user_badges_compact(uuid[]) SET search_path TO public, pg_temp;
ALTER FUNCTION public.user_badges_full(uuid, boolean) SET search_path TO public, pg_temp;

-- Once here, so that a board asked for before anybody's dashboard opens has
-- the badges of the usage an instance already holds.
SELECT public.self_host_badges_refresh(0);
