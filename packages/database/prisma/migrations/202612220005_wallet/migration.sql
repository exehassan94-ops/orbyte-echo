BEGIN;
-- Local voice fixture only. One credit is one billable minute.
CREATE TABLE public.rate_versions (
 version integer PRIMARY KEY CHECK(version>0),
 unit_ms integer NOT NULL CHECK(unit_ms=60000),
 paise integer NOT NULL CHECK(paise>0)
);
INSERT INTO public.rate_versions VALUES(1,60000,100);

CREATE TABLE public.credit_buckets (
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id),
 id uuid NOT NULL DEFAULT gen_random_uuid(),
 kind text NOT NULL CHECK(kind IN ('included','purchased','promotional')),
 units integer NOT NULL CHECK(units>0),
 invoice_id uuid,
 expires_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,id),
 UNIQUE(workspace_id,invoice_id),
 FOREIGN KEY(workspace_id,invoice_id) REFERENCES public.monthly_grants(workspace_id,invoice_id),
 CHECK((kind='included')=(invoice_id IS NOT NULL)),
 CHECK((kind='purchased')=(expires_at IS NULL))
);
CREATE FUNCTION public.bucket_from_grant() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 INSERT INTO public.credit_buckets(workspace_id,kind,units,invoice_id,expires_at)
 SELECT NEW.workspace_id,'included',NEW.minutes,NEW.invoice_id,c.ends_at
 FROM public.invoices i JOIN public.fake_checkouts c USING(workspace_id,request_id)
 WHERE i.workspace_id=NEW.workspace_id AND i.invoice_id=NEW.invoice_id;
 RETURN NEW;
END $$;
CREATE TRIGGER grant_bucket AFTER INSERT ON public.monthly_grants
FOR EACH ROW EXECUTE FUNCTION public.bucket_from_grant();
INSERT INTO public.credit_buckets(workspace_id,kind,units,invoice_id,expires_at)
 SELECT workspace_id,'included',minutes,invoice_id,ends_at FROM public.billing_terms;

CREATE TABLE public.wallet_operations (
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id),
 request_id uuid NOT NULL,
 actor_id uuid NOT NULL,
 kind text NOT NULL CHECK(kind IN ('hold','settle','release','adjust','replay','uncertain')),
 hold_id uuid,
 version integer REFERENCES public.rate_versions(version),
 payload jsonb NOT NULL,
 result jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,request_id),
 FOREIGN KEY(workspace_id,hold_id) REFERENCES public.wallet_operations(workspace_id,request_id),
 CHECK((kind IN ('settle','release'))=(hold_id IS NOT NULL)),
 CHECK((kind IN ('hold','settle','release'))=(version IS NOT NULL))
);
CREATE UNIQUE INDEX wallet_terminal ON public.wallet_operations(workspace_id,hold_id) WHERE hold_id IS NOT NULL;
CREATE TABLE public.ledger_entries (
 workspace_id uuid NOT NULL,
 request_id uuid NOT NULL,
 bucket_id uuid NOT NULL,
 ordinal integer NOT NULL CHECK(ordinal>=0),
 held integer NOT NULL,
 consumed integer NOT NULL CHECK(consumed>=0),
 adjustment integer NOT NULL,
 PRIMARY KEY(workspace_id,request_id,bucket_id),
 FOREIGN KEY(workspace_id,request_id) REFERENCES public.wallet_operations(workspace_id,request_id),
 FOREIGN KEY(workspace_id,bucket_id) REFERENCES public.credit_buckets(workspace_id,id),
 CHECK((adjustment<>0 AND held=0 AND consumed=0) OR
 (adjustment=0 AND held<>0 AND consumed<=greatest(0,-held)))
);
CREATE INDEX ledger_bucket ON public.ledger_entries(workspace_id,bucket_id);
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['credit_buckets','wallet_operations','ledger_entries'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY wallet_owner ON public.%I TO echo_identity USING (
   workspace_id::text=current_setting(''echo.workspace_id'',true)
   AND (SELECT public.actor_role())=''owner'' AND (SELECT public.can_manage(''sales'')))',t);
  EXECUTE format('CREATE TRIGGER immutable BEFORE UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.reject_billing_edit()',t);
 END LOOP;
END $$;
CREATE TRIGGER immutable BEFORE UPDATE OR DELETE ON public.rate_versions FOR EACH ROW EXECUTE FUNCTION public.reject_billing_edit();

CREATE VIEW public.wallet_balances WITH (security_invoker=true) AS
SELECT b.workspace_id,b.id,b.expires_at,b.kind,b.created_at,

 ((b.expires_at IS NULL OR b.expires_at>statement_timestamp())
 AND (b.invoice_id IS NULL OR EXISTS(SELECT FROM public.current_terms t WHERE t.workspace_id=b.workspace_id AND t.invoice_id=b.invoice_id AND t.state IN ('paid','cancelled')))) AS eligible,
 CASE WHEN (b.expires_at IS NULL OR b.expires_at>statement_timestamp())
 AND (b.invoice_id IS NULL OR EXISTS(SELECT FROM public.current_terms t WHERE t.workspace_id=b.workspace_id AND t.invoice_id=b.invoice_id AND t.state IN ('paid','cancelled')))
 THEN b.units+coalesce(sum(e.adjustment::bigint-e.held-e.consumed),0) ELSE 0 END AS available,
 coalesce(sum(e.held),0) AS held,coalesce(sum(e.consumed),0) AS consumed
 FROM public.credit_buckets b LEFT JOIN public.ledger_entries e ON b.workspace_id=e.workspace_id AND b.id=e.bucket_id
 GROUP BY b.workspace_id,b.id;
GRANT SELECT ON public.rate_versions,public.credit_buckets,public.wallet_balances,public.wallet_operations,public.ledger_entries TO echo_identity;
GRANT INSERT ON public.wallet_operations,public.ledger_entries TO echo_identity;
COMMIT;
