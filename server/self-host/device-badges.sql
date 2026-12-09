-- The three badges a device computes from its own project usage — how many
-- projects it opened, the most tokens it poured into one of them, the small
-- hours it worked in — kept per account, so that every device signed in to
-- that account shows the best any of them has done.
--
-- The usage a badge is computed from never leaves the device: a device
-- reports the result alone, and only once it is signed in. What is kept is
-- the tier, the metric and the hour at which each tier was first reached. No
-- project, no device and no serial number is kept.
--
-- One row per account and badge. A badge that is not earned yet has a row
-- too, so that its progress shows on the other devices.
--
-- Row security is on and no role is granted direct access. The function below
-- reaches the table with the server role; tokentracker-device-badges calls it
-- for a signed-in user it has checked itself, with a report it has checked.
CREATE TABLE IF NOT EXISTS public.tokentracker_user_device_badges (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  badge_id text NOT NULL,
  tier smallint NOT NULL DEFAULT 0 CHECK (tier BETWEEN 0 AND 4),
  metric_value numeric NOT NULL DEFAULT 0,
  achieved jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, badge_id)
);
ALTER TABLE public.tokentracker_user_device_badges ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tokentracker_user_device_badges FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.tokentracker_user_device_badges TO project_admin;

-- Merges what a device reports into its account's rows, then answers with all
-- of that account's rows. Called without a report, it only answers.
--
-- A row only ever moves forward. The tier and the metric are the greater of
-- what was there and what is reported. The hour a tier was first reached is
-- the earlier of the two, and the one there is when only one is: a device
-- that has not reached a tier does not clear it. The hours are kept in one
-- written form, so that the earlier one is also the lesser one.
--
-- A report that moves nothing leaves the row as it is, the hour it was last
-- changed included.
--
-- The merge is one statement, so two devices reporting at the same time both
-- count: each waits for the other's row and merges into what it left.
--
-- Security definer because the table is closed to every client role; the
-- function is too, and is called only by tokentracker-device-badges.
CREATE OR REPLACE FUNCTION public.tokentracker_device_badges_merge(p_user_id uuid,p_report jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $f$
DECLARE
  v_rows jsonb;
BEGIN
  INSERT INTO public.tokentracker_user_device_badges AS badge (user_id,badge_id,tier,metric_value,achieved)
  SELECT p_user_id,report.id,report.tier,report.metric_value,report.achieved
  FROM jsonb_to_recordset(coalesce(p_report->'achievements','[]'::jsonb))
    AS report(id text,tier smallint,metric_value numeric,achieved jsonb)
  ON CONFLICT (user_id,badge_id) DO UPDATE SET
    tier = GREATEST(badge.tier,EXCLUDED.tier),
    metric_value = GREATEST(badge.metric_value,EXCLUDED.metric_value),
    achieved = jsonb_build_object(
      'bronze',LEAST(badge.achieved->>'bronze',EXCLUDED.achieved->>'bronze'),
      'silver',LEAST(badge.achieved->>'silver',EXCLUDED.achieved->>'silver'),
      'gold',LEAST(badge.achieved->>'gold',EXCLUDED.achieved->>'gold'),
      'diamond',LEAST(badge.achieved->>'diamond',EXCLUDED.achieved->>'diamond')),
    updated_at = now()
  -- Only what the report moves: a higher tier, a higher metric, or an hour
  -- for a tier that had none or that was reached earlier.
  WHERE EXCLUDED.tier > badge.tier
    OR EXCLUDED.metric_value > badge.metric_value
    OR EXISTS (SELECT 1 FROM jsonb_each_text(EXCLUDED.achieved) AS reached(tier_name,reached_at)
      WHERE reached.reached_at IS NOT NULL
        AND (badge.achieved->>reached.tier_name IS NULL
          OR reached.reached_at < badge.achieved->>reached.tier_name));
  SELECT jsonb_build_object('achievements',coalesce(jsonb_agg(jsonb_build_object(
    'id',b.badge_id,'tier',b.tier,'metric_value',b.metric_value,
    'achieved',b.achieved,'updated_at',b.updated_at) ORDER BY b.badge_id),'[]'::jsonb))
  INTO v_rows
  FROM public.tokentracker_user_device_badges b
  WHERE b.user_id = p_user_id;
  RETURN v_rows;
END $f$;
REVOKE ALL ON FUNCTION public.tokentracker_device_badges_merge(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.tokentracker_device_badges_merge(uuid,jsonb) TO project_admin;
