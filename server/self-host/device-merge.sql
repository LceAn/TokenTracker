-- Merging one device record into another.
--
-- A machine signs in twice under two names or two identities, or a history
-- brought over from another server stands beside the machine's own: the device
-- list shows two rows, and the account total counts the same usage twice. The
-- readers already keep one row per hour, source and model across the devices
-- of an account, which covers two snapshots of one hour. It does not cover a
-- day total filed under a single hour by an import, nor usage the two sides
-- file under different sources: those add up, and only the account's owner can
-- say that two rows are one machine. This folds the old record into the one in
-- use.
--
-- Usage is weighed a UTC day at a time, all sources and models together. A day
-- both records have is one day of one machine: the merged total for it is the
-- larger of the two, never the sum. Where the old record has more than its
-- target on such a day, the difference is added and spread over that day's
-- rows in their own proportions, so that the total is right and so is the
-- split between sources and models. A day only the old record has is moved as
-- it is. Which record is merged into which therefore makes no difference to
-- the totals.
--
-- Two machines are not meant to be merged: of a day they both worked, only the
-- larger would be kept.
--
-- What is not counted again is kept whole in the record of the merge, so that
-- an administrator can put it back. The old record is revoked, never deleted,
-- and its tokens move to its target: a client still holding one goes on
-- uploading into the record that remains instead of signing in as a third row.

CREATE TABLE IF NOT EXISTS public.tokentracker_device_merges (
  merge_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  environment text NOT NULL,
  -- No foreign key on the two devices: the record outlives the rows it names.
  source_device_id uuid NOT NULL,
  target_device_id uuid NOT NULL,
  source_name text NOT NULL,
  target_name text NOT NULL,
  merged_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  source_rows bigint NOT NULL,
  source_tokens bigint NOT NULL,
  target_tokens bigint NOT NULL,
  duplicate_rows bigint NOT NULL,
  duplicate_tokens bigint NOT NULL,
  added_rows bigint NOT NULL,
  added_tokens bigint NOT NULL,
  affected_days date[] NOT NULL DEFAULT '{}',
  -- The rows that were not counted again, as they stood on the old record.
  dropped jsonb NOT NULL DEFAULT '[]'::jsonb,
  CHECK (source_device_id <> target_device_id)
);
ALTER TABLE public.tokentracker_device_merges ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tokentracker_device_merges FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.tokentracker_device_merges TO project_admin;

-- A row that carries a cost report (cost_coverage: the grok and cursor rows
-- that filed one) keeps its report when usage is added to it. The check on the
-- table has the report's total equal the cost of its row, so what is added
-- joins the tokens the report does not cover and brings no cost of its own.
CREATE OR REPLACE FUNCTION public.tokentracker_merge_unreported_tokens(
  v jsonb, p_input bigint, p_cached bigint, p_cache_write bigint, p_output bigint, p_reasoning bigint
) RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path = pg_catalog, pg_temp AS $f$
  SELECT jsonb_set(jsonb_set(v,'{missing_events}',to_jsonb(greatest((v->>'missing_events')::numeric,1))),
    '{unreported_tokens}', v->'unreported_tokens' || jsonb_build_object(
      'input_tokens',(v->'unreported_tokens'->>'input_tokens')::numeric+p_input,
      'cached_input_tokens',(v->'unreported_tokens'->>'cached_input_tokens')::numeric+p_cached,
      'cache_creation_input_tokens',(v->'unreported_tokens'->>'cache_creation_input_tokens')::numeric+p_cache_write,
      'output_tokens',(v->'unreported_tokens'->>'output_tokens')::numeric+p_output,
      'reasoning_output_tokens',(v->'unreported_tokens'->>'reasoning_output_tokens')::numeric+p_reasoning))
$f$;
REVOKE ALL ON FUNCTION public.tokentracker_merge_unreported_tokens(jsonb,bigint,bigint,bigint,bigint,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.tokentracker_merge_unreported_tokens(jsonb,bigint,bigint,bigint,bigint,bigint) TO project_admin;

-- With p_preview the answer says what the merge would do and nothing changes
-- beyond what every account read does anyway. Called by tokentracker-device-merge
-- for a signed-in user it has checked itself; both records are looked up under
-- that user, so no account reaches the records of another.
CREATE OR REPLACE FUNCTION public.cloud_merge_device_usage(
  p_user_id uuid,p_environment text,p_source_device_id uuid,p_target_device_id uuid,p_preview boolean DEFAULT false
) RETURNS jsonb LANGUAGE plpgsql SET search_path=public,pg_temp AS $fn$
DECLARE
  v_source public.tokentracker_devices%ROWTYPE;
  v_target public.tokentracker_devices%ROWTYPE;
  v_source_slot uuid; v_target_slot uuid; v_slot uuid;
  v_source_rows bigint; v_source_tokens bigint; v_target_tokens bigint;
  v_duplicate_rows bigint; v_duplicate_tokens bigint;
  v_added_rows bigint; v_added_tokens bigint;
  v_report jsonb; v_dropped jsonb; v_days date[];
  v_plan text; v_now timestamptz:=clock_timestamp();
BEGIN
  IF p_user_id IS NULL OR p_source_device_id IS NULL OR p_target_device_id IS NULL
    OR p_environment IS NULL OR p_environment NOT IN ('live','sandbox')
    OR p_source_device_id=p_target_device_id THEN
    RETURN jsonb_build_object('ok',false,'code','cloud_device_merge_invalid_request','status',400);
  END IF;
  -- Same locks, in the same order, as cloud_reconcile_machines and
  -- cloud_ingest_usage. An upload waiting on them rechecks its token once the
  -- merge has committed, and lands in the record that remains.
  PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text||':'||p_environment,0));
  PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text||':cloud-device',0));
  SELECT * INTO v_source FROM public.tokentracker_devices
    WHERE id=p_source_device_id AND user_id=p_user_id AND revoked_at IS NULL FOR UPDATE;
  SELECT * INTO v_target FROM public.tokentracker_devices
    WHERE id=p_target_device_id AND user_id=p_user_id AND revoked_at IS NULL FOR UPDATE;
  IF v_source.id IS NULL OR v_target.id IS NULL THEN
    RETURN jsonb_build_object('ok',false,'code','cloud_device_not_found','status',404);
  END IF;
  -- As the usage reset does: refuse an installation that keeps archives, until
  -- this can invalidate their generations in the same transaction.
  IF to_regclass('public.tokentracker_usage_archive_manifest') IS NOT NULL
    OR to_regclass('public.tokentracker_usage_archive_generations') IS NOT NULL THEN
    RETURN jsonb_build_object('ok',false,'code','cloud_device_merge_archive_unsupported','status',409);
  END IF;
  -- hourly has no environment column. A record that also uploaded to another
  -- environment would be moved without knowing which of its rows are which.
  IF EXISTS (SELECT 1 FROM public.tokentracker_device_tokens WHERE user_id=p_user_id
    AND device_id IN (p_source_device_id,p_target_device_id)
    AND cloud_environment IS DISTINCT FROM p_environment) THEN
    RETURN jsonb_build_object('ok',false,'code','cloud_device_merge_environment_conflict','status',409);
  END IF;
  PERFORM public.cloud_reconcile_machines(p_user_id,p_environment);
  SELECT machine_id INTO v_source_slot FROM public.tokentracker_cloud_machine_aliases
    WHERE user_id=p_user_id AND environment=p_environment AND kind='device' AND alias=p_source_device_id::text;
  SELECT machine_id INTO v_target_slot FROM public.tokentracker_cloud_machine_aliases
    WHERE user_id=p_user_id AND environment=p_environment AND kind='device' AND alias=p_target_device_id::text;
  IF v_target_slot IS NULL OR NOT EXISTS (SELECT 1 FROM public.tokentracker_cloud_machines
    WHERE id=v_target_slot AND user_id=p_user_id AND environment=p_environment AND status='active') THEN
    RETURN jsonb_build_object('ok',false,'code','cloud_machine_paused','status',403);
  END IF;
  -- What the old record adds, row by row: only the days it has more than its
  -- target. Each row's share is its own proportion of the day; the first row
  -- of a day takes the tokens the rounding of the others left over, so that a
  -- day adds exactly the difference. The plan is one query, weighed once and
  -- carried out once, so the two cannot disagree. $1, $2 and $3 are the
  -- account, the old record and its target: EXECUTE does not see the function's
  -- variables.
  v_plan := $plan$
    SELECT d.hour_start, d.source, d.model, d.day,
      round(d.total_tokens::numeric*f.factor)
        + CASE WHEN row_number() OVER (PARTITION BY d.day ORDER BY d.total_tokens DESC,d.hour_start,d.source,d.model)=1
          THEN f.excess-sum(round(d.total_tokens::numeric*f.factor)) OVER (PARTITION BY d.day) ELSE 0 END AS added_tokens,
      round(d.input_tokens::numeric*f.factor) AS added_input_tokens,
      round(d.cached_input_tokens::numeric*f.factor) AS added_cached_tokens,
      round(d.cache_creation_input_tokens::numeric*f.factor) AS added_cache_write_tokens,
      round(d.output_tokens::numeric*f.factor) AS added_output_tokens,
      round(d.reasoning_output_tokens::numeric*f.factor) AS added_reasoning_tokens,
      CASE WHEN d.billable_total_tokens IS NULL THEN NULL
        ELSE round(d.billable_total_tokens::numeric*f.factor) END AS added_billable,
      -- The cents of a share of a row would not match the report it came from.
      round(d.total_cost_usd*f.factor,8) AS added_cost,
      round(d.conversations::numeric*f.factor) AS added_conversations,
      CASE WHEN f.factor=1 THEN d.cost_coverage END AS cost_coverage
    FROM (
      SELECT h.*, (h.hour_start AT TIME ZONE 'UTC')::date AS day FROM public.tokentracker_hourly h
      WHERE h.user_id=$1 AND h.device_id=$2) d
    JOIN (
      -- The days the old record has more than its target. Weighed inside, so
      -- that a day of no usage at all is never divided by.
      SELECT older.day, older.tokens-coalesce(newer.tokens,0) AS excess,
        (older.tokens-coalesce(newer.tokens,0))::numeric/older.tokens AS factor
      FROM (
        SELECT (hour_start AT TIME ZONE 'UTC')::date AS day, sum(total_tokens) AS tokens
        FROM public.tokentracker_hourly WHERE user_id=$1 AND device_id=$2 GROUP BY 1) older
      LEFT JOIN (
        SELECT (hour_start AT TIME ZONE 'UTC')::date AS day, sum(total_tokens) AS tokens
        FROM public.tokentracker_hourly WHERE user_id=$1 AND device_id=$3 GROUP BY 1) newer USING (day)
      WHERE older.tokens>coalesce(newer.tokens,0)) f
      ON f.day=d.day
  $plan$;
  EXECUTE format($q$
    SELECT jsonb_build_object(
      'source_rows',count(*),'source_tokens',coalesce(sum(h.total_tokens),0),
      'duplicate_rows',count(*) FILTER (WHERE p.hour_start IS NULL),
      'duplicate_tokens',coalesce(sum(h.total_tokens) FILTER (WHERE p.hour_start IS NULL),0),
      'added_rows',count(p.hour_start),'added_tokens',coalesce(sum(p.added_tokens),0),
      'target_tokens',(SELECT coalesce(sum(t.total_tokens),0) FROM public.tokentracker_hourly t
        WHERE t.user_id=$1 AND t.device_id=$3))
    FROM public.tokentracker_hourly h
    LEFT JOIN (%s) p ON p.hour_start=h.hour_start AND p.source=h.source AND p.model=h.model
    WHERE h.user_id=$1 AND h.device_id=$2
  $q$,v_plan) INTO v_report USING p_user_id,p_source_device_id,p_target_device_id;
  v_source_rows:=(v_report->>'source_rows')::bigint; v_source_tokens:=(v_report->>'source_tokens')::bigint;
  v_target_tokens:=(v_report->>'target_tokens')::bigint;
  v_duplicate_rows:=(v_report->>'duplicate_rows')::bigint;
  v_duplicate_tokens:=(v_report->>'duplicate_tokens')::bigint;
  v_added_rows:=(v_report->>'added_rows')::bigint; v_added_tokens:=(v_report->>'added_tokens')::bigint;
  IF p_preview THEN
    RETURN jsonb_build_object('ok',true,'preview',true,
      'source_device_id',p_source_device_id,'target_device_id',p_target_device_id,
      'source_rows',v_source_rows,'source_tokens',v_source_tokens,'target_tokens',v_target_tokens,
      'duplicate_rows',v_duplicate_rows,'duplicate_tokens',v_duplicate_tokens,
      'added_rows',v_added_rows,'added_tokens',v_added_tokens);
  END IF;
  -- What stays behind is kept whole before it goes.
  EXECUTE format($q$
    SELECT coalesce(jsonb_agg(to_jsonb(h) ORDER BY h.hour_start,h.source,h.model),'[]'::jsonb)
    FROM public.tokentracker_hourly h
    WHERE h.user_id=$1 AND h.device_id=$2
      AND NOT EXISTS (SELECT 1 FROM (%s) p WHERE p.hour_start=h.hour_start AND p.source=h.source AND p.model=h.model)
  $q$,v_plan) INTO v_dropped USING p_user_id,p_source_device_id,p_target_device_id;
  SELECT coalesce(array_agg(DISTINCT (hour_start AT TIME ZONE 'UTC')::date),'{}'::date[]) INTO v_days
    FROM public.tokentracker_hourly WHERE user_id=p_user_id AND device_id=p_source_device_id;
  -- A share landing on an hour, source and model the target already has adds
  -- to that row. The target's device replaces its own rows with its next
  -- snapshot of them, which is right: from then on its word is the whole row.
  EXECUTE format($q$
    INSERT INTO public.tokentracker_hourly AS h (user_id,device_id,hour_start,source,model,input_tokens,
      cached_input_tokens,cache_creation_input_tokens,output_tokens,reasoning_output_tokens,total_tokens,
      billable_total_tokens,total_cost_usd,conversations,cost_coverage,updated_at)
    SELECT $1,$3,p.hour_start,p.source,p.model,p.added_input_tokens,p.added_cached_tokens,p.added_cache_write_tokens,
      p.added_output_tokens,p.added_reasoning_tokens,p.added_tokens,p.added_billable,p.added_cost,p.added_conversations,
      p.cost_coverage,clock_timestamp()
    FROM (%s) p
    ON CONFLICT (user_id,device_id,hour_start,source,model) DO UPDATE SET
      input_tokens=h.input_tokens+EXCLUDED.input_tokens,
      cached_input_tokens=h.cached_input_tokens+EXCLUDED.cached_input_tokens,
      cache_creation_input_tokens=h.cache_creation_input_tokens+EXCLUDED.cache_creation_input_tokens,
      output_tokens=h.output_tokens+EXCLUDED.output_tokens,
      reasoning_output_tokens=h.reasoning_output_tokens+EXCLUDED.reasoning_output_tokens,
      total_tokens=h.total_tokens+EXCLUDED.total_tokens,
      billable_total_tokens=CASE WHEN h.billable_total_tokens IS NULL AND EXCLUDED.billable_total_tokens IS NULL THEN NULL
        ELSE coalesce(h.billable_total_tokens,0)+coalesce(EXCLUDED.billable_total_tokens,0) END,
      total_cost_usd=h.total_cost_usd+CASE WHEN h.cost_coverage IS NULL THEN EXCLUDED.total_cost_usd ELSE 0 END,
      conversations=h.conversations+EXCLUDED.conversations,
      cost_coverage=CASE WHEN h.cost_coverage IS NULL THEN NULL
        ELSE public.tokentracker_merge_unreported_tokens(h.cost_coverage,EXCLUDED.input_tokens,EXCLUDED.cached_input_tokens,
          EXCLUDED.cache_creation_input_tokens,EXCLUDED.output_tokens,EXCLUDED.reasoning_output_tokens) END,
      updated_at=EXCLUDED.updated_at
  $q$,v_plan) USING p_user_id,p_source_device_id,p_target_device_id;
  DELETE FROM public.tokentracker_hourly
    WHERE user_id=p_user_id AND device_id=p_source_device_id;
  UPDATE public.tokentracker_device_tokens SET device_id=p_target_device_id
    WHERE user_id=p_user_id AND device_id=p_source_device_id;
  -- The old record stops standing for a machine of its own. Its other aliases
  -- are kept and point at the slot that remains, so that a client still
  -- signing in under its old identity joins the same machine instead of
  -- adding one.
  DELETE FROM public.tokentracker_cloud_machine_aliases
    WHERE user_id=p_user_id AND environment=p_environment AND kind='device' AND alias=p_source_device_id::text;
  v_slot:=v_target_slot;
  IF v_source_slot IS NOT NULL AND v_source_slot<>v_target_slot THEN
    v_slot:=public.cloud_merge_machine_slots(p_user_id,p_environment,ARRAY[v_source_slot,v_target_slot]);
    -- The merge of two slots pauses the one kept if either was paused. The
    -- target was active to be merged into, and it is the record in use.
    UPDATE public.tokentracker_cloud_machines SET status='active'
      WHERE id=v_slot AND user_id=p_user_id AND environment=p_environment AND status='paused';
  END IF;
  DELETE FROM public.tokentracker_device_machine WHERE device_id=p_source_device_id;
  UPDATE public.tokentracker_devices SET revoked_at=v_now
    WHERE id=p_source_device_id AND user_id=p_user_id AND revoked_at IS NULL;
  -- A name the account chose for the old record is its choice for the machine:
  -- the record that remains takes it unless it carries a chosen name already.
  -- It takes the other's default name with it, so that a client known by it is
  -- still recognised.
  IF NOT v_target.name_customized AND v_source.name_customized THEN
    BEGIN
      UPDATE public.tokentracker_devices SET device_name=v_source.device_name, name_customized=true,
        default_device_name=coalesce(v_source.default_device_name,v_target.device_name)
        WHERE id=p_target_device_id AND user_id=p_user_id AND revoked_at IS NULL;
    EXCEPTION WHEN unique_violation THEN NULL;
    END;
  END IF;
  INSERT INTO public.tokentracker_device_merges(user_id,environment,source_device_id,target_device_id,
    source_name,target_name,merged_at,source_rows,source_tokens,target_tokens,duplicate_rows,duplicate_tokens,
    added_rows,added_tokens,affected_days,dropped)
  VALUES(p_user_id,p_environment,p_source_device_id,p_target_device_id,v_source.device_name,v_target.device_name,
    v_now,v_source_rows,v_source_tokens,v_target_tokens,v_duplicate_rows,v_duplicate_tokens,
    v_added_rows,v_added_tokens,v_days,v_dropped);
  RETURN jsonb_build_object('ok',true,'preview',false,
    'source_device_id',p_source_device_id,'target_device_id',p_target_device_id,
    'source_rows',v_source_rows,'source_tokens',v_source_tokens,'target_tokens',v_target_tokens,
    'duplicate_rows',v_duplicate_rows,'duplicate_tokens',v_duplicate_tokens,
    'added_rows',v_added_rows,'added_tokens',v_added_tokens);
END;
$fn$;
REVOKE ALL ON FUNCTION public.cloud_merge_device_usage(uuid,text,uuid,uuid,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.cloud_merge_device_usage(uuid,text,uuid,uuid,boolean) TO project_admin;
