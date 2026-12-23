BEGIN;
CREATE TABLE public.plan_versions (
  plan text NOT NULL CHECK (plan IN ('Basic','Premium')),
  version integer NOT NULL CHECK (version > 0),
  amount_paise integer NOT NULL CHECK (amount_paise = CASE plan WHEN 'Basic' THEN 39900 ELSE 59900 END),
  assistants integer NOT NULL CHECK (assistants > 0),
  leads integer NOT NULL CHECK (leads > 0),
  campaigns integer NOT NULL CHECK (campaigns > 0),
  members integer NOT NULL CHECK (members > 0),
  minutes integer NOT NULL CHECK (minutes > 0),
  advanced boolean NOT NULL CHECK (advanced = (plan = 'Premium')),
  PRIMARY KEY(plan,version)
);
INSERT INTO public.plan_versions VALUES
  ('Basic',1,39900,1,1000,3,1,10,false),
  ('Premium',1,59900,5,10000,15,3,25,true);

-- A row is one successful simulated charge. Only plan versions carry prices.
CREATE TABLE public.fake_checkouts (
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id),
  request_id uuid NOT NULL,
  plan text NOT NULL,
  version integer NOT NULL,
  started_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  ends_at timestamptz GENERATED ALWAYS AS
    (((started_at AT TIME ZONE 'UTC') + interval '1 month') AT TIME ZONE 'UTC') STORED,
  PRIMARY KEY(workspace_id,request_id),
  FOREIGN KEY(plan,version) REFERENCES public.plan_versions(plan,version)
);
CREATE INDEX fake_checkouts_workspace_id_ends_at_idx ON public.fake_checkouts(workspace_id,ends_at);
CREATE FUNCTION public.reject_billing_edit() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
    RAISE EXCEPTION 'Billing records are immutable';
END $$;
CREATE TRIGGER immutable_plans BEFORE UPDATE OR DELETE ON public.plan_versions
FOR EACH ROW EXECUTE FUNCTION public.reject_billing_edit();
CREATE TRIGGER immutable_fake_checkouts BEFORE UPDATE OR DELETE ON public.fake_checkouts
FOR EACH ROW EXECUTE FUNCTION public.reject_billing_edit();

ALTER TABLE public.fake_checkouts ENABLE ROW LEVEL SECURITY;
CREATE POLICY checkout_owner_read ON public.fake_checkouts FOR SELECT TO echo_identity
    USING (workspace_id::text=current_setting('echo.workspace_id',true)
      AND (SELECT public.actor_role())='owner' AND (SELECT public.can_manage('sales')));
CREATE POLICY checkout_owner_create ON public.fake_checkouts FOR INSERT TO echo_identity
    WITH CHECK (workspace_id::text=current_setting('echo.workspace_id',true)
      AND (SELECT public.actor_role())='owner' AND (SELECT public.can_manage('sales')));
GRANT SELECT ON public.plan_versions, public.fake_checkouts TO echo_identity;
GRANT INSERT(workspace_id,request_id,plan,version) ON public.fake_checkouts TO echo_identity;

CREATE FUNCTION public.active_limits() RETURNS TABLE(members integer, advanced boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
  SELECT p.members,p.advanced
  FROM public.fake_checkouts c JOIN public.plan_versions p USING(plan,version)
  WHERE c.workspace_id = nullif(current_setting('echo.workspace_id',true),'')::uuid
    AND public.actor_role() IS NOT NULL
    AND c.started_at<=statement_timestamp() AND c.ends_at>statement_timestamp()
$$;
REVOKE ALL ON FUNCTION public.active_limits() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.active_limits() TO echo_identity;

-- Serialize even direct inserts. GENERATED ends_at is not available on NEW until AFTER INSERT.
CREATE FUNCTION public.check_fake_period() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(hashtextextended(NEW.workspace_id::text,0));
    IF EXISTS (SELECT FROM public.fake_checkouts c WHERE c.workspace_id=NEW.workspace_id
      AND c.started_at < ((NEW.started_at AT TIME ZONE 'UTC') + interval '1 month') AT TIME ZONE 'UTC'
      AND c.ends_at > NEW.started_at) THEN
        RAISE EXCEPTION 'Overlapping monthly checkout' USING ERRCODE='23P01';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER guard_checkout_period BEFORE INSERT ON public.fake_checkouts
FOR EACH ROW EXECUTE FUNCTION public.check_fake_period();

-- Invitation acceptance runs inside the existing security definer function.
CREATE FUNCTION public.member_capacity(target uuid) RETURNS integer
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$
  SELECT coalesce((SELECT p.members FROM public.fake_checkouts c
    JOIN public.plan_versions p USING(plan,version)
    WHERE c.workspace_id=target AND c.started_at<=statement_timestamp() AND c.ends_at>statement_timestamp()
    ORDER BY c.ends_at DESC LIMIT 1),1)
$$;
REVOKE ALL ON FUNCTION public.member_capacity(uuid) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.accept_invitation(token_digest text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
    target uuid := nullif(current_setting('echo.workspace_id', true), '')::uuid;
    actor uuid := nullif(current_setting('echo.user_id', true), '')::uuid;
    invited_role text;
BEGIN
    PERFORM pg_advisory_xact_lock(hashtextextended(target::text, 0));
    SELECT i.role INTO invited_role
    FROM public.invitations i
    JOIN public.auth_users recipient ON recipient.email = i.email
    JOIN public.auth_users inviter ON inviter.id = i.invited_by
    JOIN public.memberships m ON m.user_id = i.invited_by AND m.workspace_id = i.workspace_id
    WHERE i.workspace_id = target AND i.digest = token_digest
      AND recipient.id = actor AND recipient.verified
      AND i.email = current_setting('echo.email', true)
      AND i.expires_at > clock_timestamp()
      AND inviter.privileged AND inviter.verified AND m.role IN ('owner', 'administrator')
      AND (i.role <> 'administrator' OR (recipient.privileged AND m.role = 'owner'))
    FOR UPDATE OF i;
    IF NOT FOUND THEN RETURN 403; END IF;
    IF EXISTS (SELECT FROM public.memberships WHERE workspace_id = target AND user_id = actor)
       OR (SELECT count(*) FROM public.memberships WHERE workspace_id = target) >=
          public.member_capacity(target)
    THEN RETURN 409; END IF;
    DELETE FROM public.invitations WHERE workspace_id = target AND digest = token_digest;
    INSERT INTO public.memberships(workspace_id, user_id, role) VALUES (target, actor, invited_role);
    RETURN 200;
END
$$;
COMMIT;
