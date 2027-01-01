-- Only the edge function can access this table. No account ID is published.
CREATE TABLE public.tokentracker_themes (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  pack jsonb NOT NULL CHECK (jsonb_typeof(pack) = 'object' AND octet_length(pack::text) <= 20000),
  published_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX tokentracker_themes_owner ON public.tokentracker_themes(owner_id);
ALTER TABLE public.tokentracker_themes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tokentracker_themes FROM PUBLIC, anon, authenticated;

-- The caller supplies only a verified owner or NULL for an anonymous read.
CREATE FUNCTION public.self_host_themes(p_user uuid, p_action text, p_id integer, p_pack jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  new_id integer;
  entries jsonb;
BEGIN
  IF p_action = 'list' THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'pack', pack, 'mine', coalesce(owner_id = p_user, false),
      'publishedAt', published_at
    ) ORDER BY id DESC), '[]'::jsonb) INTO entries
    FROM (SELECT * FROM public.tokentracker_themes
          WHERE p_id IS NULL OR id < p_id ORDER BY id DESC LIMIT 13) page;
    RETURN jsonb_build_object('items', entries - 12, 'more', jsonb_array_length(entries) > 12);
  END IF;
  IF p_user IS NULL THEN RETURN jsonb_build_object('error', 'unauthorized'); END IF;
  IF p_action = 'remove' THEN
    DELETE FROM public.tokentracker_themes WHERE owner_id = p_user AND id = p_id;
    IF NOT FOUND THEN RETURN jsonb_build_object('error', 'missing'); END IF;
    RETURN jsonb_build_object('ok', true);
  END IF;
  IF p_action = 'publish' THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(p_user::text, 23));
    IF (SELECT count(*) FROM public.tokentracker_themes WHERE owner_id = p_user) >= 30 THEN
      RETURN jsonb_build_object('error', 'limit');
    END IF;
    INSERT INTO public.tokentracker_themes(owner_id, pack) VALUES (p_user, p_pack) RETURNING id INTO new_id;
    RETURN jsonb_build_object('id', new_id);
  END IF;
  RETURN jsonb_build_object('error', 'action');
END $$;
REVOKE ALL ON FUNCTION public.self_host_themes(uuid,text,integer,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.self_host_themes(uuid,text,integer,jsonb) TO project_admin;
