-- An item has an immutable numeric public permalink. Reuse the original RPC
-- signature so the previous client and the independently updated UI coexist.
ALTER TABLE public.tokentracker_themes ADD COLUMN hidden_at timestamptz;
CREATE INDEX tokentracker_public_themes ON public.tokentracker_themes (id DESC) WHERE hidden_at IS NULL;

CREATE TABLE public.tokentracker_theme_stars (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  theme_id integer NOT NULL REFERENCES public.tokentracker_themes(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, theme_id)
);
CREATE INDEX tokentracker_theme_stars_item ON public.tokentracker_theme_stars(theme_id);
CREATE TABLE public.tokentracker_theme_reports (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  theme_id integer NOT NULL REFERENCES public.tokentracker_themes(id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (reason IN ('spam','rights','other')),
  reported_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  reviewed_at timestamptz,
  PRIMARY KEY (user_id, theme_id)
);
CREATE INDEX tokentracker_theme_reports_item ON public.tokentracker_theme_reports(theme_id);

-- One bounded row per account and operation. Removing a design does not
-- reset the publish allowance. No request headers, email or IP are stored.
CREATE TABLE public.tokentracker_theme_activity (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  operation text NOT NULL CHECK (operation IN ('publish','report','star')),
  started_at timestamptz NOT NULL,
  used integer NOT NULL CHECK (used > 0),
  PRIMARY KEY (user_id, operation)
);
ALTER TABLE public.tokentracker_theme_stars ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tokentracker_theme_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tokentracker_theme_activity ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tokentracker_theme_stars, public.tokentracker_theme_reports,
  public.tokentracker_theme_activity FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.self_host_themes(p_user uuid, p_action text, p_id integer, p_pack jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  new_id integer;
  entries jsonb;
  part text := coalesce(p_pack->>'part','');
  scope text := coalesce(p_pack->>'scope','');
  term text := lower(btrim(coalesce(p_pack->>'q','')));
  op text;
  stamp timestamptz;
  allowance integer;
  used_now integer;
BEGIN
  IF p_action IN ('list','get') THEN
    IF part NOT IN ('','dashboard','widget','pet') OR scope NOT IN ('','mine','starred') OR length(term) > 64 THEN
      RETURN jsonb_build_object('error','filter');
    END IF;
    IF scope <> '' AND p_user IS NULL THEN RETURN jsonb_build_object('error','unauthorized'); END IF;
    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', t.id, 'pack', t.pack, 'mine', coalesce(t.owner_id = p_user, false),
      'publishedAt', t.published_at,
      'stars', (SELECT count(*) FROM public.tokentracker_theme_stars s WHERE s.theme_id=t.id),
      'starred', EXISTS (SELECT FROM public.tokentracker_theme_stars s WHERE s.theme_id=t.id AND s.user_id=p_user)
    ) ORDER BY t.id DESC), '[]'::jsonb) INTO entries
    FROM (
      SELECT id, pack, owner_id, published_at FROM public.tokentracker_themes t
      WHERE hidden_at IS NULL
        AND CASE WHEN p_action = 'get' THEN t.id = p_id ELSE (p_id IS NULL OR t.id < p_id) END
        AND (part = '' OR t.pack ? part)
        AND (scope <> 'mine' OR t.owner_id = p_user)
        AND (scope <> 'starred' OR EXISTS (SELECT FROM public.tokentracker_theme_stars s
             WHERE s.theme_id=t.id AND s.user_id=p_user))
        AND (term = '' OR strpos(lower(concat_ws(' ',t.pack->>'name',t.pack->>'author',t.pack->>'description')),term) > 0)
      ORDER BY t.id DESC LIMIT 13
    ) t;
    IF p_action='get' AND jsonb_array_length(entries)=0 THEN RETURN jsonb_build_object('error','missing'); END IF;
    RETURN jsonb_build_object('items', entries - 12, 'more', jsonb_array_length(entries) > 12);
  END IF;
  IF p_user IS NULL OR NOT EXISTS (SELECT FROM auth.users WHERE id=p_user) THEN
    RETURN jsonb_build_object('error','unauthorized');
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_user::text,23));
  IF p_action='remove' THEN
    DELETE FROM public.tokentracker_themes WHERE owner_id=p_user AND id=p_id;
    IF NOT FOUND THEN RETURN jsonb_build_object('error','missing'); END IF;
    RETURN jsonb_build_object('ok',true);
  END IF;
  IF p_action IS NULL OR p_action NOT IN ('publish','star','unstar','report') THEN
    RETURN jsonb_build_object('error','action');
  END IF;
  IF p_action <> 'publish' THEN
    PERFORM 1 FROM public.tokentracker_themes WHERE id=p_id AND hidden_at IS NULL FOR KEY SHARE;
    IF NOT FOUND THEN RETURN jsonb_build_object('error','missing'); END IF;
  END IF;
  op := CASE WHEN p_action='unstar' THEN 'star' ELSE p_action END;
  stamp := clock_timestamp();
  allowance := CASE op WHEN 'publish' THEN 8 WHEN 'report' THEN 12 ELSE 180 END;
  INSERT INTO public.tokentracker_theme_activity AS a(user_id,operation,started_at,used)
    VALUES(p_user,op,stamp,1)
    ON CONFLICT (user_id,operation) DO UPDATE SET
      started_at=CASE WHEN a.started_at<=stamp-interval '1 hour' THEN stamp ELSE a.started_at END,
      used=CASE WHEN a.started_at<=stamp-interval '1 hour' THEN 1 ELSE a.used+1 END
      WHERE a.started_at<=stamp-interval '1 hour' OR a.used < allowance
    RETURNING used INTO used_now;
  IF used_now IS NULL THEN RETURN jsonb_build_object('error','rate'); END IF;
  IF op='publish' THEN
    IF (SELECT count(*) FROM public.tokentracker_themes WHERE owner_id=p_user) >= 30 THEN
      RETURN jsonb_build_object('error','limit');
    END IF;
    INSERT INTO public.tokentracker_themes(owner_id,pack) VALUES(p_user,p_pack) RETURNING id INTO new_id;
    RETURN jsonb_build_object('id',new_id);
  ELSIF op='report' THEN
    INSERT INTO public.tokentracker_theme_reports(user_id,theme_id,reason)
      VALUES(p_user,p_id,p_pack->>'reason') ON CONFLICT DO NOTHING;
    RETURN jsonb_build_object('ok',true);
  ELSIF p_action='star' THEN
    INSERT INTO public.tokentracker_theme_stars(user_id,theme_id) VALUES(p_user,p_id) ON CONFLICT DO NOTHING;
  ELSE
    DELETE FROM public.tokentracker_theme_stars WHERE user_id=p_user AND theme_id=p_id;
  END IF;
  RETURN jsonb_build_object('starred',p_action='star','stars',
    (SELECT count(*) FROM public.tokentracker_theme_stars WHERE theme_id=p_id));
END $$;
REVOKE ALL ON FUNCTION public.self_host_themes(uuid,text,integer,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.self_host_themes(uuid,text,integer,jsonb) TO project_admin;
