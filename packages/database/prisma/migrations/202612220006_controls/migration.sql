BEGIN;
CREATE TABLE public.wallet_controls (
 workspace_id uuid PRIMARY KEY REFERENCES public.workspaces(id),
 limit_paise integer NOT NULL DEFAULT 10000 CHECK(limit_paise BETWEEN 0 AND 100000000),
 threshold integer NOT NULL DEFAULT 2 CHECK(threshold BETWEEN 0 AND 1000000),
 version uuid,
 alerted boolean NOT NULL DEFAULT false
);
CREATE TABLE public.pack_invoices (
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id),
 request_id uuid NOT NULL,
 invoice_id uuid NOT NULL DEFAULT gen_random_uuid(),
 actor_id uuid NOT NULL,
 amount_paise integer NOT NULL DEFAULT 1000 CHECK(amount_paise=1000),
 minutes integer NOT NULL DEFAULT 10 CHECK(minutes=10),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,request_id),
 UNIQUE(workspace_id,invoice_id)
);
CREATE TABLE public.wallet_reviews (
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id),
 source_id uuid NOT NULL,
 reason text NOT NULL,
 opened_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,source_id,reason)
);
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['wallet_controls','pack_invoices','wallet_reviews'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY financial_owner ON public.%I TO echo_identity USING (
   workspace_id::text=current_setting(''echo.workspace_id'',true)
   AND (SELECT public.actor_role())=''owner'' AND (SELECT public.can_manage(''sales'')))',t);
 END LOOP;
END $$;
GRANT SELECT ON public.wallet_controls,public.pack_invoices,public.wallet_reviews TO echo_identity;
GRANT INSERT(workspace_id,request_id,actor_id) ON public.pack_invoices TO echo_identity;
GRANT INSERT(workspace_id,limit_paise,threshold,version),UPDATE(limit_paise,threshold,version) ON public.wallet_controls TO echo_identity;

CREATE FUNCTION public.wallet_month() RETURNS timestamptz LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT date_trunc('month',statement_timestamp(),'Asia/Kolkata')
$$;
CREATE VIEW public.voice_spend WITH (security_invoker=true) AS
SELECT h.workspace_id,
 coalesce(sum((t.result->>'paise')::bigint) FILTER (WHERE t.created_at>=public.wallet_month()),0) AS spent,
 coalesce(sum((h.result->>'paise')::bigint) FILTER (WHERE t.request_id IS NULL),0) AS reserved
FROM public.wallet_operations h LEFT JOIN public.wallet_operations t
 ON t.workspace_id=h.workspace_id AND t.hold_id=h.request_id
WHERE h.kind='hold' GROUP BY h.workspace_id;
GRANT SELECT ON public.voice_spend TO echo_identity;

CREATE TRIGGER immutable BEFORE UPDATE OR DELETE ON public.pack_invoices
 FOR EACH ROW EXECUTE FUNCTION public.reject_billing_edit();
CREATE FUNCTION public.issue_pack() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF NEW.actor_id::text IS DISTINCT FROM current_setting('echo.user_id',true)
 OR NOT EXISTS(SELECT FROM public.current_terms WHERE workspace_id=NEW.workspace_id AND state IN ('paid','cancelled'))
 OR (SELECT count(*) FROM public.pack_invoices WHERE workspace_id=NEW.workspace_id AND created_at>=public.wallet_month())>10
 THEN RAISE EXCEPTION 'Pack unavailable'; END IF;
 INSERT INTO public.credit_buckets(workspace_id,id,kind,units)
 VALUES(NEW.workspace_id,NEW.invoice_id,'purchased',NEW.minutes);
 RETURN NEW;
END $$;
CREATE TRIGGER issue_pack AFTER INSERT ON public.pack_invoices
 FOR EACH ROW EXECUTE FUNCTION public.issue_pack();

-- Alert once per crossing. No billing detail or payment identifiers enter the team inbox.
CREATE FUNCTION public.refresh_wallet_alert(w uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE low boolean; previous boolean;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(w::text,0));
 INSERT INTO public.wallet_controls(workspace_id) VALUES(w) ON CONFLICT DO NOTHING;
 SELECT c.alerted, (SELECT coalesce(sum(available),0) FROM public.wallet_balances WHERE workspace_id=w)<=c.threshold
 INTO previous,low FROM public.wallet_controls c WHERE c.workspace_id=w;
 IF low IS DISTINCT FROM previous THEN
  UPDATE public.wallet_controls SET alerted=low WHERE workspace_id=w;
  IF low THEN
   INSERT INTO public.workspace_notifications(workspace_id,message) VALUES(w,'Low balance. Ask the workspace owner to review calling credits.');
  END IF;
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.refresh_wallet_alert(uuid) FROM PUBLIC;
CREATE FUNCTION public.owner_wallet_alert() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF public.actor_role()='owner' AND public.can_manage('sales') THEN
   PERFORM public.refresh_wallet_alert(current_setting('echo.workspace_id')::uuid);
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.owner_wallet_alert() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.owner_wallet_alert() TO echo_identity;

-- The worker can inspect discrepancies but cannot post credits or decide an ambiguous charge.
CREATE FUNCTION public.wallet_targets() RETURNS SETOF uuid LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT DISTINCT workspace_id FROM public.credit_buckets ORDER BY workspace_id
$$;
CREATE FUNCTION public.reconcile_wallet() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE w uuid:=current_setting('echo.workspace_id')::uuid;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(w::text,0));
 PERFORM public.refresh_wallet_alert(w);
 DELETE FROM public.wallet_reviews WHERE workspace_id=w AND reason='unconfirmed'
 AND EXISTS(SELECT FROM public.wallet_operations t WHERE t.workspace_id=w AND t.hold_id=source_id);
 INSERT INTO public.wallet_reviews(workspace_id,source_id,reason)
 SELECT w,h.request_id,'unconfirmed' FROM public.wallet_operations h
 WHERE h.workspace_id=w AND h.kind='hold'
 AND (h.created_at<=statement_timestamp()-interval '1 hour' OR EXISTS(
  SELECT FROM public.wallet_operations u WHERE u.workspace_id=w AND u.kind='uncertain' AND u.payload->>'holdId'=h.request_id::text))
 AND NOT EXISTS(SELECT FROM public.wallet_operations t WHERE t.workspace_id=w AND t.hold_id=h.request_id)
 UNION ALL
 SELECT w,p.invoice_id,'pack mismatch' FROM public.pack_invoices p
 LEFT JOIN public.credit_buckets b ON b.workspace_id=p.workspace_id AND b.id=p.invoice_id
 WHERE p.workspace_id=w AND (b.kind IS DISTINCT FROM 'purchased' OR b.units IS DISTINCT FROM p.minutes)
 UNION ALL
 SELECT w,o.request_id,'usage mismatch' FROM public.wallet_operations o JOIN public.rate_versions r USING(version)
 LEFT JOIN public.ledger_entries e ON e.workspace_id=o.workspace_id AND e.request_id=o.request_id
 WHERE o.workspace_id=w AND o.kind IN ('settle','release')
 GROUP BY o.workspace_id,o.request_id,r.version
 HAVING coalesce(sum(e.consumed),0)*r.paise<>(o.result->>'paise')::bigint
 ON CONFLICT DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.wallet_targets(),public.reconcile_wallet() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.wallet_targets(),public.reconcile_wallet() TO echo_worker;

-- An included grant can arrive between sweeps. Re-arm the threshold immediately
-- when that grant restores the balance, even in its checkout statement.
CREATE FUNCTION public.rearm_grant_alert() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 UPDATE public.wallet_controls c SET alerted=false
 WHERE c.workspace_id=NEW.workspace_id AND c.alerted AND NEW.expires_at>clock_timestamp()
 AND c.threshold<NEW.units+(SELECT coalesce(sum(available),0) FROM public.wallet_balances
   WHERE workspace_id=NEW.workspace_id AND id<>NEW.id);
 RETURN NEW;
END $$;
CREATE TRIGGER rearm_grant_alert AFTER INSERT ON public.credit_buckets
 FOR EACH ROW WHEN (NEW.kind='included') EXECUTE FUNCTION public.rearm_grant_alert();
COMMIT;
