BEGIN;
CREATE TABLE public.companies (
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id),
 id uuid NOT NULL DEFAULT gen_random_uuid(),
 name text NOT NULL CHECK(length(name) BETWEEN 1 AND 120),
 normalized text NOT NULL,
 PRIMARY KEY(workspace_id,id), UNIQUE(workspace_id,normalized)
);
CREATE TABLE public.leads (
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id),
 id uuid NOT NULL DEFAULT gen_random_uuid(),
 name text NOT NULL CHECK(length(name) BETWEEN 1 AND 120),
 email text CHECK(email=lower(email) AND length(email) BETWEEN 3 AND 254),
 phone text CHECK(phone ~ '^[+][1-9][0-9]{7,14}$'),
 company_id uuid,
 owner_id uuid,
 stage text NOT NULL DEFAULT 'New' CHECK(stage IN ('New','Qualified','Proposal','Won','Lost')),
 version uuid NOT NULL DEFAULT gen_random_uuid(),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,id), UNIQUE(workspace_id,email), UNIQUE(workspace_id,phone),
 CHECK(email IS NOT NULL OR phone IS NOT NULL),
 FOREIGN KEY(workspace_id,company_id) REFERENCES public.companies(workspace_id,id),
 FOREIGN KEY(workspace_id,owner_id) REFERENCES public.memberships(workspace_id,user_id)
);
CREATE INDEX lead_order ON public.leads(workspace_id,created_at,id);
CREATE TABLE public.lead_events (
 workspace_id uuid NOT NULL,
 lead_id uuid NOT NULL,
 version uuid NOT NULL,
 stage text NOT NULL,
 owner_id uuid,
 actor_id uuid,
 kind text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,lead_id,version),
 FOREIGN KEY(workspace_id,lead_id) REFERENCES public.leads(workspace_id,id)
);
CREATE INDEX lead_history ON public.lead_events(workspace_id,lead_id,created_at);

CREATE FUNCTION public.record_lead() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF TG_WHEN='BEFORE' THEN
  NEW.version:=gen_random_uuid();
 ELSE
  INSERT INTO public.lead_events(workspace_id,lead_id,version,stage,owner_id,actor_id,kind)
  VALUES(NEW.workspace_id,NEW.id,NEW.version,NEW.stage,NEW.owner_id,
   nullif(current_setting('echo.user_id',true),'')::uuid,
   CASE WHEN TG_OP='INSERT' THEN 'Imported' WHEN NEW.owner_id IS NULL THEN 'Unassigned' ELSE 'Updated' END);
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.record_lead() FROM PUBLIC;
CREATE TRIGGER lead_version BEFORE UPDATE ON public.leads FOR EACH ROW EXECUTE FUNCTION public.record_lead();
CREATE TRIGGER lead_audit AFTER INSERT OR UPDATE ON public.leads FOR EACH ROW EXECUTE FUNCTION public.record_lead();


CREATE FUNCTION public.detach_leads() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 UPDATE public.leads SET owner_id=NULL WHERE workspace_id=OLD.workspace_id AND owner_id=OLD.user_id;
 RETURN OLD;
END $$;
REVOKE ALL ON FUNCTION public.detach_leads() FROM PUBLIC;
CREATE TRIGGER detach_removed BEFORE DELETE ON public.memberships FOR EACH ROW EXECUTE FUNCTION public.detach_leads();
CREATE TRIGGER detach_restricted AFTER UPDATE OF role ON public.memberships FOR EACH ROW
 WHEN (NEW.role IN ('analyst','billing')) EXECUTE FUNCTION public.detach_leads();

CREATE FUNCTION public.lead_limit() RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT p.leads FROM public.current_terms t JOIN public.plan_versions p USING(plan,version)
 WHERE t.workspace_id=nullif(current_setting('echo.workspace_id',true),'')::uuid AND public.can_manage('sales')
$$;
REVOKE ALL ON FUNCTION public.lead_limit() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.lead_limit() TO echo_identity;
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['companies','leads','lead_events'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY crm_scope ON public.%I TO echo_identity USING (
    workspace_id::text=current_setting(''echo.workspace_id'',true) AND (SELECT public.lead_limit()) IS NOT NULL)',t);
 END LOOP;
END $$;
GRANT SELECT,INSERT ON public.companies,public.leads TO echo_identity;
GRANT UPDATE(stage,owner_id) ON public.leads TO echo_identity;
GRANT SELECT ON public.lead_events TO echo_identity;
COMMIT;
