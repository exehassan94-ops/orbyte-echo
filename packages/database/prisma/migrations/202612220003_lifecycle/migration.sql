BEGIN;
-- Each immutable paid term, including historical checkouts, issues one invoice and grant.
CREATE TABLE public.invoices (
  workspace_id uuid NOT NULL,
  request_id uuid NOT NULL,
  invoice_id uuid NOT NULL DEFAULT gen_random_uuid(),
  PRIMARY KEY(workspace_id,invoice_id),
  UNIQUE(workspace_id,request_id),
  FOREIGN KEY(workspace_id,request_id) REFERENCES public.fake_checkouts(workspace_id,request_id)
);
CREATE TABLE public.monthly_grants (
  workspace_id uuid NOT NULL,
  invoice_id uuid NOT NULL,
  minutes integer NOT NULL CHECK(minutes>0),
  PRIMARY KEY(workspace_id,invoice_id),
  FOREIGN KEY(workspace_id,invoice_id) REFERENCES public.invoices(workspace_id,invoice_id)
);
CREATE TABLE public.billing_events (
  event_id uuid PRIMARY KEY,
  workspace_id uuid NOT NULL,
  invoice_id uuid NOT NULL,
  kind text NOT NULL CHECK(kind IN ('renewed','failed','cancelled','refunded')),
  received_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  FOREIGN KEY(workspace_id,invoice_id) REFERENCES public.invoices(workspace_id,invoice_id)
);
CREATE INDEX billing_events_invoice_idx ON public.billing_events(workspace_id,invoice_id,kind);
CREATE FUNCTION public.issue_invoice() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE issued uuid;
BEGIN
  INSERT INTO public.invoices(workspace_id,request_id) VALUES(NEW.workspace_id,NEW.request_id)
    RETURNING invoice_id INTO issued;
  INSERT INTO public.monthly_grants
    SELECT NEW.workspace_id,issued,minutes FROM public.plan_versions
    WHERE plan=NEW.plan AND version=NEW.version;
  RETURN NEW;
END $$;
CREATE TRIGGER issue_invoice AFTER INSERT ON public.fake_checkouts
FOR EACH ROW EXECUTE FUNCTION public.issue_invoice();
INSERT INTO public.invoices(workspace_id,request_id) SELECT workspace_id,request_id FROM public.fake_checkouts;
INSERT INTO public.monthly_grants
  SELECT workspace_id,invoice_id,minutes FROM public.invoices
  JOIN public.fake_checkouts USING(workspace_id,request_id) JOIN public.plan_versions USING(plan,version);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['invoices','monthly_grants','billing_events'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('CREATE TRIGGER immutable BEFORE UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.reject_billing_edit()',t);
    EXECUTE format('CREATE POLICY billing_owner ON public.%I FOR SELECT TO echo_identity
      USING (workspace_id::text=current_setting(''echo.workspace_id'',true)
      AND (SELECT public.actor_role())=''owner'' AND (SELECT public.can_manage(''sales'')))',t);
    EXECUTE format('GRANT SELECT ON public.%I TO echo_identity',t);
  END LOOP;
END $$;

-- Time-derived expiry needs no scheduler. Grace never issues another allowance.
CREATE VIEW public.billing_terms WITH (security_invoker=true) AS
SELECT c.*,i.invoice_id,g.minutes,p.members,p.advanced,p.amount_paise,
  CASE
    WHEN 'refunded'=ANY(events) THEN 'refunded'
    WHEN 'renewed'=ANY(events) THEN 'renewed'
    WHEN 'cancelled'=ANY(events) THEN 'cancelled'
    WHEN c.ends_at>statement_timestamp() THEN 'paid'
    WHEN 'failed'=ANY(events) AND c.ends_at+interval '96 hours'>statement_timestamp()
      AND NOT EXISTS (SELECT FROM public.fake_checkouts n WHERE n.workspace_id=c.workspace_id AND n.started_at>=c.ends_at)
      THEN 'grace'
    ELSE 'expired'
  END AS state
FROM public.fake_checkouts c JOIN public.plan_versions p USING(plan,version)
JOIN public.invoices i USING(workspace_id,request_id)
JOIN public.monthly_grants g USING(workspace_id,invoice_id)
CROSS JOIN LATERAL (SELECT array_agg(e.kind) events FROM public.billing_events e
  WHERE e.workspace_id=i.workspace_id AND e.invoice_id=i.invoice_id) history;
GRANT SELECT ON public.billing_terms TO echo_identity;

CREATE VIEW public.current_terms WITH (security_invoker=true) AS
  SELECT * FROM public.billing_terms WHERE started_at<=statement_timestamp()
    AND (state='grace' OR (state IN ('paid','cancelled') AND ends_at>statement_timestamp()));
GRANT SELECT ON public.current_terms TO echo_identity;
CREATE OR REPLACE FUNCTION public.active_limits() RETURNS TABLE(members integer,advanced boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT t.members,t.advanced FROM public.current_terms t
 WHERE t.workspace_id=nullif(current_setting('echo.workspace_id',true),'')::uuid
 AND public.actor_role() IS NOT NULL
$$;
CREATE OR REPLACE FUNCTION public.member_capacity(target uuid) RETURNS integer
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT coalesce((SELECT members FROM public.current_terms WHERE workspace_id=target),1)
$$;

-- An invoice is the business key. Distinct delivery IDs cannot repeat the renewal.
CREATE FUNCTION public.apply_billing_event(w uuid,inv uuid,ev uuid,action text,amount integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE term public.billing_terms%ROWTYPE;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(w::text,0));
  SELECT * INTO term FROM public.billing_terms WHERE workspace_id=w AND invoice_id=inv;
  IF NOT FOUND OR amount IS DISTINCT FROM term.amount_paise THEN RETURN false; END IF;
  IF EXISTS(SELECT FROM public.billing_events WHERE event_id=ev) THEN
    RETURN EXISTS(SELECT FROM public.billing_events WHERE event_id=ev AND workspace_id=w AND invoice_id=inv AND kind=action);
  END IF;
  IF NOT EXISTS(SELECT FROM public.billing_events WHERE workspace_id=w AND invoice_id=inv AND kind=action) THEN
    IF action IN ('renewed','failed') THEN
      IF term.state NOT IN ('expired','grace') OR term.ends_at+interval '96 hours'<=clock_timestamp()
        OR EXISTS(SELECT FROM public.fake_checkouts WHERE workspace_id=w AND started_at>=term.ends_at)
        THEN RETURN false; END IF;
      IF action='renewed' THEN
        INSERT INTO public.fake_checkouts(workspace_id,request_id,plan,version,started_at)
          VALUES(w,gen_random_uuid(),term.plan,term.version,term.ends_at);
      END IF;
    ELSIF action='cancelled' AND term.state NOT IN ('paid','grace') AND
      (term.state<>'expired' OR term.ends_at+interval '96 hours'<=clock_timestamp()
       OR EXISTS(SELECT FROM public.fake_checkouts WHERE workspace_id=w AND started_at>=term.ends_at))
      THEN RETURN false;
    END IF;
  END IF;
  INSERT INTO public.billing_events(event_id,workspace_id,invoice_id,kind) VALUES(ev,w,inv,action);
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.apply_billing_event(uuid,uuid,uuid,text,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.apply_billing_event(uuid,uuid,uuid,text,integer) TO echo_identity_login;

CREATE FUNCTION public.cancel_renewal(inv uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE w uuid:=nullif(current_setting('echo.workspace_id',true),'')::uuid;
price integer;
BEGIN
  IF public.actor_role() IS DISTINCT FROM 'owner' OR public.can_manage('sales') IS NOT TRUE THEN RETURN false; END IF;
  SELECT amount_paise INTO price FROM public.billing_terms WHERE workspace_id=w AND invoice_id=inv;
  IF NOT FOUND THEN RETURN false; END IF;
  IF EXISTS(SELECT FROM public.billing_events WHERE workspace_id=w AND invoice_id=inv AND kind='cancelled') THEN RETURN true; END IF;
  RETURN public.apply_billing_event(w,inv,gen_random_uuid(),'cancelled',price);
END $$;
REVOKE ALL ON FUNCTION public.cancel_renewal(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cancel_renewal(uuid) TO echo_identity;

CREATE OR REPLACE FUNCTION public.check_fake_period() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(hashtextextended(NEW.workspace_id::text,0));
    IF EXISTS (SELECT FROM public.billing_terms c WHERE c.workspace_id=NEW.workspace_id
      AND c.state<>'refunded'
      AND c.started_at < ((NEW.started_at AT TIME ZONE 'UTC') + interval '1 month') AT TIME ZONE 'UTC'
      AND c.ends_at > NEW.started_at) THEN
        RAISE EXCEPTION 'Overlapping monthly checkout' USING ERRCODE='23P01';
    END IF;
    RETURN NEW;
END $$;
COMMIT;
