BEGIN;
CREATE TABLE public.sandbox_orders (
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id),
 request_id uuid NOT NULL,
 reference uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
 plan text NOT NULL,
 version integer NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','failed','verified')),
 link_id text UNIQUE,
 CHECK (status<>'verified' OR link_id IS NOT NULL),
 PRIMARY KEY(workspace_id,request_id),
 FOREIGN KEY(plan,version) REFERENCES public.plan_versions(plan,version)
);
CREATE UNIQUE INDEX sandbox_pending ON public.sandbox_orders(workspace_id) WHERE status='pending';
ALTER TABLE public.sandbox_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY sandbox_owner ON public.sandbox_orders TO echo_identity
 USING(workspace_id::text=current_setting('echo.workspace_id',true)
 AND public.actor_role()='owner' AND public.can_manage('sales'));
GRANT SELECT,INSERT(workspace_id,request_id,plan,version),UPDATE(status,link_id) ON public.sandbox_orders TO echo_identity;
CREATE FUNCTION public.sandbox_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 IF OLD.status<>'pending' OR (OLD.link_id IS NOT NULL AND NEW.link_id IS DISTINCT FROM OLD.link_id) OR (NEW.status='pending' AND NEW.link_id IS NULL) THEN RAISE EXCEPTION 'Invalid sandbox transition'; END IF;
 IF NEW.status='verified' THEN
   INSERT INTO public.fake_checkouts(workspace_id,request_id,plan,version)
   VALUES(NEW.workspace_id,NEW.reference,NEW.plan,NEW.version);
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER finish_sandbox BEFORE UPDATE ON public.sandbox_orders
FOR EACH ROW EXECUTE FUNCTION public.sandbox_guard();

-- Refuse simulated renewals while a test payment is outstanding or for a test-issued month.
CREATE FUNCTION public.separate_sandbox() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF NEW.kind IN ('renewed','failed','refunded') AND EXISTS (
 SELECT FROM public.sandbox_orders o JOIN public.invoices i ON i.workspace_id=o.workspace_id
 WHERE i.workspace_id=NEW.workspace_id AND i.invoice_id=NEW.invoice_id
 AND (o.reference=i.request_id OR (o.status='pending' AND NEW.kind IN ('failed','renewed'))))
 THEN RAISE EXCEPTION 'Payment source conflict'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER separate_sandbox BEFORE INSERT ON public.billing_events
FOR EACH ROW EXECUTE FUNCTION public.separate_sandbox();
COMMIT;
