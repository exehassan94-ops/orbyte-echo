BEGIN;
CREATE TABLE public.website_evidence (
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id),
 business text NOT NULL,
 city text NOT NULL,
 sector text NOT NULL,
 actor_id uuid NOT NULL,
 captured_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 evidence jsonb,
 removed_at timestamptz,
 removed_by uuid,
 PRIMARY KEY(workspace_id,business,city,sector),
 CHECK ((removed_at IS NULL AND removed_by IS NULL AND evidence IS NOT NULL AND jsonb_typeof(evidence)='object')
 OR (removed_at IS NOT NULL AND removed_by IS NOT NULL AND evidence IS NULL))
);
ALTER TABLE public.website_evidence ENABLE ROW LEVEL SECURITY;
CREATE POLICY website_scope ON public.website_evidence FOR SELECT TO echo_identity USING (
 workspace_id::text=current_setting('echo.workspace_id',true) AND (SELECT public.lead_limit()) IS NOT NULL
);
CREATE POLICY website_capture ON public.website_evidence FOR INSERT TO echo_identity WITH CHECK (
 workspace_id::text=current_setting('echo.workspace_id',true) AND actor_id::text=current_setting('echo.user_id',true)
 AND (SELECT public.lead_limit()) IS NOT NULL AND removed_at IS NULL
);
CREATE POLICY website_remove ON public.website_evidence FOR UPDATE TO echo_identity USING (
 workspace_id::text=current_setting('echo.workspace_id',true) AND (SELECT public.lead_limit()) IS NOT NULL AND removed_at IS NULL
) WITH CHECK (
 workspace_id::text=current_setting('echo.workspace_id',true) AND removed_by::text=current_setting('echo.user_id',true)
 AND removed_at IS NOT NULL AND evidence IS NULL
);
GRANT SELECT,INSERT,UPDATE(evidence,removed_at,removed_by) ON public.website_evidence TO echo_identity;
COMMIT;
