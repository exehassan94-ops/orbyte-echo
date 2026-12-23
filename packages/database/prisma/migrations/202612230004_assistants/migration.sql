BEGIN;
CREATE FUNCTION public.assistant_limit() RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT p.assistants FROM public.current_terms t JOIN public.plan_versions p USING(plan,version)
 WHERE t.workspace_id=nullif(current_setting('echo.workspace_id',true),'')::uuid AND public.can_manage('sales')
$$;
REVOKE ALL ON FUNCTION public.assistant_limit() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.assistant_limit() TO echo_identity;
CREATE TABLE public.assistant_versions (
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id),
 assistant_id uuid NOT NULL,
 revision integer NOT NULL CHECK(revision BETWEEN 1 AND 999999999),
 version uuid NOT NULL DEFAULT gen_random_uuid(),
 actor_id uuid NOT NULL,
 profile jsonb NOT NULL CHECK (
   jsonb_typeof(profile)='object' AND profile ?& ARRAY['pricePaise','minimumPaise','documents','faqs','name','service','language','escalation']
   AND jsonb_typeof(profile->'pricePaise')='string' AND jsonb_typeof(profile->'minimumPaise')='string'
   AND (profile->>'pricePaise') ~ '^[1-9][0-9]{0,8}$' AND (profile->>'minimumPaise') ~ '^[1-9][0-9]{0,8}$'
   AND (profile->>'minimumPaise')::integer <= (profile->>'pricePaise')::integer
   AND jsonb_array_length(profile->'documents')<=3 AND jsonb_array_length(profile->'faqs')<=8
 ),
 published_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,assistant_id,revision), UNIQUE(workspace_id,assistant_id,version)
);
ALTER TABLE public.assistant_versions ENABLE ROW LEVEL SECURITY;
CREATE POLICY assistant_scope ON public.assistant_versions TO echo_identity USING (
 workspace_id::text=current_setting('echo.workspace_id',true) AND (SELECT public.assistant_limit()) IS NOT NULL
) WITH CHECK (
 workspace_id::text=current_setting('echo.workspace_id',true) AND (SELECT public.assistant_limit()) IS NOT NULL
 AND actor_id::text=current_setting('echo.user_id',true)
);
GRANT SELECT,INSERT ON public.assistant_versions TO echo_identity;
COMMIT;
