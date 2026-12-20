-- What a user wears of their achievements: the badge worn as a title, shown
-- beside their name on the board and on their profile, and the few chosen to
-- be shown first on the profile. Both are kept in the settings row step 17
-- made, and both are each user's own choice: tokentracker-public-visibility
-- saves them for the signed-in user alone, after checking who is asking.
--
-- What may be worn is decided here and nowhere else. A title is a badge its
-- user holds, and the showcase is at most six badges its user holds, each
-- once — so no function that writes the two can be talked into naming a badge
-- the user does not have, and a badge is never shown at a tier above the one
-- it is held at, since the tier is read from the badges with every ask.
--
-- The badge of places is given on a board large enough for a place to mean
-- something, and withheld on a smaller one, from this step on; see the end of
-- the file.
--
-- Appended like the steps before it: an installed step is never edited, so
-- existing installations keep their recorded checksums and pick this one up
-- on their next run of the installer.

-- ── The settings row ────────────────────────────────────────────────────────

-- Nothing worn is a NULL title and an empty list. The row appears, as before,
-- the first time a user saves anything; a user without one wears nothing.
ALTER TABLE public.tokentracker_user_settings
  ADD COLUMN IF NOT EXISTS badge_title text,
  ADD COLUMN IF NOT EXISTS showcase jsonb NOT NULL DEFAULT '[]'::jsonb;

-- ── What a user wears ───────────────────────────────────────────────────────

-- The title with the tier its badge is held at, and the showcase in the order
-- chosen. Each is there only while its badge is held: the tiers only move up,
-- so nothing is lost that way, and the read would leave it out regardless. The
-- answer is one row for a user who wears nothing too, with NULL and an empty
-- list, so that a caller never has to tell "nothing worn" from "no answer".
CREATE OR REPLACE FUNCTION public.self_host_badge_profile(p_user_id uuid)
RETURNS jsonb LANGUAGE sql STABLE
SET search_path TO public, pg_temp
AS $func$
  SELECT jsonb_build_object(
    'badge_title', (SELECT jsonb_build_object('id', s.badge_title, 'tier', b.tier)
      FROM public.tokentracker_user_settings s
      JOIN public.tokentracker_user_badges b
        ON b.user_id = s.user_id AND b.badge_id = s.badge_title AND b.tier >= 1
      WHERE s.user_id = p_user_id),
    'showcase', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', b.badge_id, 'tier', b.tier) ORDER BY o.ord)
      FROM public.tokentracker_user_settings s
      CROSS JOIN LATERAL jsonb_array_elements_text(s.showcase) WITH ORDINALITY AS o(id, ord)
      JOIN public.tokentracker_user_badges b
        ON b.user_id = s.user_id AND b.badge_id = o.id AND b.tier >= 1
      WHERE s.user_id = p_user_id), '[]'::jsonb));
$func$;
REVOKE ALL ON FUNCTION public.self_host_badge_profile(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.self_host_badge_profile(uuid) TO project_admin;

-- Saves both at once: a caller that changes one sends the other as it was.
-- What names a badge the user does not hold is refused — the statement fails
-- and nothing is written, the other field included — and the error says which
-- of the two it was. A NULL title wears none; an empty list shows none first.
CREATE OR REPLACE FUNCTION public.self_host_badge_profile_save(
  p_user_id uuid, p_badge_title text, p_showcase text[])
RETURNS jsonb LANGUAGE plpgsql VOLATILE
SET search_path TO public, pg_temp
AS $func$
DECLARE
  v_showcase text[] := COALESCE(p_showcase, '{}');
  v_count int; v_held int; v_once int;
BEGIN
  IF p_badge_title IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.tokentracker_user_badges b
    WHERE b.user_id = p_user_id AND b.badge_id = p_badge_title AND b.tier >= 1) THEN
    RAISE EXCEPTION 'badge_title: a title is a badge its user holds' USING ERRCODE = '22023';
  END IF;
  SELECT count(*), count(b.badge_id), count(DISTINCT e.id)
    INTO v_count, v_held, v_once
  FROM unnest(v_showcase) WITH ORDINALITY AS e(id, ord)
  LEFT JOIN public.tokentracker_user_badges b
    ON b.user_id = p_user_id AND b.badge_id = e.id AND b.tier >= 1;
  IF v_count > 6 OR v_held < v_count OR v_once < v_count THEN
    RAISE EXCEPTION 'showcase: at most six badges its user holds, each once' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.tokentracker_user_settings (user_id, badge_title, showcase, updated_at)
    VALUES (p_user_id, p_badge_title, to_jsonb(v_showcase), clock_timestamp())
  ON CONFLICT (user_id) DO UPDATE
    SET badge_title = EXCLUDED.badge_title, showcase = EXCLUDED.showcase, updated_at = EXCLUDED.updated_at;
  RETURN public.self_host_badge_profile(p_user_id);
END
$func$;
REVOKE ALL ON FUNCTION public.self_host_badge_profile_save(uuid,text,text[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.self_host_badge_profile_save(uuid,text,text[]) TO project_admin;

-- ── What the board shows of a user ──────────────────────────────────────────

-- Step 17's function as it was, with what the user wears as a title: the
-- badge and the tier it is held at. The key is in the answer only for a user
-- who wears one, so what the board shows of everybody else is as it was.
CREATE OR REPLACE FUNCTION public.self_host_leaderboard_users(p_user_ids uuid[])
RETURNS jsonb LANGUAGE sql STABLE
SET search_path TO public, pg_temp
SET statement_timeout TO '8s'
AS $func$
  SELECT COALESCE(jsonb_agg(
      to_jsonb(r) - 'ord' - 'title_id' - 'title_tier'
        || CASE WHEN r.title_id IS NULL THEN '{}'::jsonb
           ELSE jsonb_build_object('badge_title', jsonb_build_object('id', r.title_id, 'tier', r.title_tier)) END
      ORDER BY r.ord), '[]'::jsonb)
  FROM (
    SELECT u.ord, u.user_id,
      COALESCE(s.leaderboard_public, true) AS leaderboard_public,
      COALESCE(s.leaderboard_anonymous, false) AS leaderboard_anonymous,
      s.github_url,
      COALESCE(s.show_github_url, false) AS show_github_url,
      p.display_name, p.avatar_url,
      t.badge_id AS title_id, t.tier AS title_tier
    FROM unnest(p_user_ids) WITH ORDINALITY AS u(user_id, ord)
    JOIN public.tokentracker_user_profiles p ON p.user_id = u.user_id
    LEFT JOIN public.tokentracker_user_settings s ON s.user_id = u.user_id
    LEFT JOIN public.tokentracker_user_badges t
      ON t.user_id = u.user_id AND t.badge_id = s.badge_title AND t.tier >= 1
  ) r
$func$;
REVOKE ALL ON FUNCTION public.self_host_leaderboard_users(uuid[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.self_host_leaderboard_users(uuid[]) TO project_admin;

-- ── A place is a badge on a board large enough to have places ───────────────

-- The badge of places is won by a rank: a place within the first hundred is
-- bronze, by the official cloud's thresholds, which were set for a board of
-- hundreds. On a board of a few, every place is within it, and the badge says
-- nothing about anybody. So while the board holds fewer users than that lowest
-- threshold names, no tier of it is given and none is kept.
--
-- Step 20's refresh is kept as it was, under another name; the name the
-- functions call is the one around it here. It runs that, then looks at what
-- it gave. Every user the board ranks within the threshold holds the badge, so
-- the board need not be counted over the usage again: the holders are counted,
-- and where they are fewer than the threshold, the badge is taken from all of
-- them. A board that grows past the threshold gives it again, from the places
-- its users hold then; and a board that has given it once goes on giving it,
-- for what was earned on a board large enough is not taken away from those who
-- earned it when others leave.
DO $do$
BEGIN
  IF to_regprocedure('public.self_host_badges_refresh_ungated(integer)') IS NULL THEN
    ALTER FUNCTION public.self_host_badges_refresh(integer) RENAME TO self_host_badges_refresh_ungated;
  END IF;
END
$do$;

-- Returns what the refresh within it returns: how many rows it wrote, and 0
-- when it had nothing to do. The look at the badge of places is taken by every
-- call, computing or not, so that what an instance held before this step is
-- gone by the first ask after it.
CREATE OR REPLACE FUNCTION public.self_host_badges_refresh(p_max_age_s integer DEFAULT 600)
RETURNS bigint
LANGUAGE plpgsql
SET search_path TO public, pg_temp
AS $func$
DECLARE
  v_upserted bigint;
  v_needed numeric;
  v_holders bigint;
BEGIN
  v_upserted := public.self_host_badges_refresh_ungated(p_max_age_s);
  SELECT c.bronze INTO v_needed
  FROM public.tokentracker_badge_catalog c
  WHERE c.badge_id = 'podium' AND c.lower_is_better;
  IF v_needed IS NOT NULL THEN
    SELECT count(*) INTO v_holders
    FROM public.tokentracker_user_badges b
    WHERE b.badge_id = 'podium' AND b.tier >= 1;
    IF v_holders > 0 AND v_holders < v_needed THEN
      DELETE FROM public.tokentracker_user_badges b WHERE b.badge_id = 'podium';
    END IF;
  END IF;
  RETURN v_upserted;
END
$func$;
REVOKE ALL ON FUNCTION public.self_host_badges_refresh(integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.self_host_badges_refresh(integer) TO project_admin;

-- What the instance withholds, for a page to say why a badge stays locked: the
-- badge, and how many the board has to hold. Nothing, where nothing is.
CREATE OR REPLACE FUNCTION public.self_host_badge_gate()
RETURNS jsonb LANGUAGE sql STABLE
SET search_path TO public, pg_temp
AS $func$
  SELECT COALESCE(jsonb_agg(jsonb_build_object('id', c.badge_id, 'minimum_users', c.bronze)), '[]'::jsonb)
  FROM public.tokentracker_badge_catalog c
  WHERE c.badge_id = 'podium' AND c.lower_is_better
    AND c.bronze > (SELECT count(*) FROM public.tokentracker_user_badges b
                    WHERE b.badge_id = 'podium' AND b.tier >= 1)
$func$;
REVOKE ALL ON FUNCTION public.self_host_badge_gate() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.self_host_badge_gate() TO project_admin;

-- Worked out once more as the step runs, so that the badge of places is taken
-- from what an instance may hold from a board too small to give it.
SELECT public.self_host_badges_refresh(0);
