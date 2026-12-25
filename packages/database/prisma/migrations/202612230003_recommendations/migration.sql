BEGIN;
CREATE TABLE public.recommendations (
 workspace_id uuid NOT NULL,
 business text NOT NULL,
 city text NOT NULL,
 sector text NOT NULL,
 actor_id uuid NOT NULL,
 note text NOT NULL CHECK(length(note) BETWEEN 1 AND 300 AND btrim(note)<>'' AND note !~ '[[:cntrl:]]'),
 focus text NOT NULL CHECK(focus IN ('booking','follow-up','tour')),
 version uuid NOT NULL DEFAULT gen_random_uuid(),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,business,city,sector),
 FOREIGN KEY(workspace_id,business,city,sector) REFERENCES public.website_evidence(workspace_id,business,city,sector)
);
ALTER TABLE public.recommendations ENABLE ROW LEVEL SECURITY;
-- The referenced evidence must itself be visible through its tenant and entitlement policies.
CREATE POLICY recommendation_scope ON public.recommendations TO echo_identity USING (
 workspace_id::text=current_setting('echo.workspace_id',true)
 AND EXISTS(SELECT 1 FROM public.website_evidence e WHERE e.workspace_id=recommendations.workspace_id
 AND e.business=recommendations.business AND e.city=recommendations.city AND e.sector=recommendations.sector AND e.removed_at IS NULL)
) WITH CHECK (
 actor_id::text=current_setting('echo.user_id',true) AND workspace_id::text=current_setting('echo.workspace_id',true)
 AND EXISTS(SELECT 1 FROM public.website_evidence e WHERE e.workspace_id=recommendations.workspace_id
 AND e.business=recommendations.business AND e.city=recommendations.city AND e.sector=recommendations.sector AND e.removed_at IS NULL)
);
GRANT SELECT,INSERT,UPDATE(note,focus,version,updated_at,actor_id),DELETE ON public.recommendations TO echo_identity;
CREATE FUNCTION public.purge_recommendation() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 DELETE FROM public.recommendations WHERE workspace_id=OLD.workspace_id AND business=OLD.business AND city=OLD.city AND sector=OLD.sector;
 RETURN NEW;
END $$;
CREATE TRIGGER purge_recommendation BEFORE UPDATE OF removed_at ON public.website_evidence
 FOR EACH ROW WHEN (NEW.removed_at IS NOT NULL) EXECUTE FUNCTION public.purge_recommendation();
COMMIT;
