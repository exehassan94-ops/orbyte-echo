BEGIN;
CREATE TABLE public.discovery_runs (
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id),
 request_id uuid NOT NULL,
 actor_id uuid NOT NULL,
 city text NOT NULL CHECK(city IN ('All','Delhi','Pune','Mumbai')),
 sector text NOT NULL CHECK(sector IN ('All','Retail','Health')),
 budget integer NOT NULL CHECK(budget BETWEEN 1 AND 6),
 used integer NOT NULL CHECK(used BETWEEN 0 AND budget),
 results jsonb NOT NULL CHECK(jsonb_typeof(results)='array' AND jsonb_array_length(results)<=used
 AND jsonb_array_length(jsonb_path_query_array(results,'$[*].sources[*]'))=used),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,request_id)
);
CREATE INDEX discovery_recent ON public.discovery_runs(workspace_id,created_at,request_id);
ALTER TABLE public.discovery_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY discovery_read ON public.discovery_runs FOR SELECT TO echo_identity USING (
 workspace_id::text=current_setting('echo.workspace_id',true) AND (SELECT public.lead_limit()) IS NOT NULL
);
CREATE POLICY discovery_append ON public.discovery_runs FOR INSERT TO echo_identity WITH CHECK (
 workspace_id::text=current_setting('echo.workspace_id',true) AND actor_id::text=current_setting('echo.user_id',true)
 AND (SELECT public.lead_limit()) IS NOT NULL
);
GRANT SELECT,INSERT ON public.discovery_runs TO echo_identity;
COMMIT;
