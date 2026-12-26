-- The models a user merged into one row, kept per account so that every
-- device signed in to the account shows the same rows.
--
-- A group says which spellings of one model are the same model: the name to
-- show and the other spellings that fold into it. The dashboard's settings
-- page edits the list; tokentracker-model-groups checks it (the same rules as
-- src/lib/model-groups.js) and replaces it whole on each save.
--
-- One row per account. Row security is on and no role is granted direct
-- access: the function reaches rows with the server role and scopes every
-- read and write by the signed-in user it verified.
CREATE TABLE IF NOT EXISTS public.tokentracker_model_groups (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  groups jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK (jsonb_typeof(groups) = 'array')
);
ALTER TABLE public.tokentracker_model_groups ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tokentracker_model_groups FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.tokentracker_model_groups TO project_admin;
