BEGIN;
-- A plan is an immutable decision record. Approval is a separate fact and executes nothing.
CREATE TABLE public.assistant_plans (
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id),
 plan_id uuid NOT NULL DEFAULT gen_random_uuid(),
 assistant_id uuid NOT NULL,
 revision integer NOT NULL,
 actor_id uuid NOT NULL,
 tool text NOT NULL CHECK(tool IN ('quote_price','prepare_campaign')),
 amount integer NOT NULL CHECK(amount BETWEEN 1 AND 999999999),
 cost_paise integer NOT NULL CHECK(cost_paise>=0),
 tariff_version integer REFERENCES public.rate_versions(version),
 state text NOT NULL CHECK(state IN ('ready','denied','awaiting-approval')),
 reasons text[] NOT NULL DEFAULT '{}' CHECK(reasons <@ ARRAY['below-minimum','no-tariff','over-spend-cap']),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 expires_at timestamptz NOT NULL DEFAULT clock_timestamp()+interval '15 minutes',
 PRIMARY KEY(workspace_id,plan_id),
 FOREIGN KEY(workspace_id,assistant_id,revision) REFERENCES public.assistant_versions(workspace_id,assistant_id,revision),
 CHECK(tool<>'quote_price' OR (cost_paise=0 AND tariff_version IS NULL AND state<>'awaiting-approval')),
 CHECK(state<>'ready' OR (tool='quote_price' AND cardinality(reasons)=0)),
 CHECK(state<>'denied' OR cardinality(reasons)>0),
 CHECK(state<>'awaiting-approval' OR (tool='prepare_campaign' AND cost_paise>0 AND tariff_version IS NOT NULL AND cardinality(reasons)=0))
);
CREATE TABLE public.assistant_plan_approvals (
 workspace_id uuid NOT NULL,
 plan_id uuid NOT NULL,
 actor_id uuid NOT NULL,
 cost_paise integer NOT NULL CHECK(cost_paise>0),
 approved_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,plan_id),
 FOREIGN KEY(workspace_id,plan_id) REFERENCES public.assistant_plans(workspace_id,plan_id)
);
ALTER TABLE public.assistant_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assistant_plan_approvals ENABLE ROW LEVEL SECURITY;
CREATE POLICY plan_read ON public.assistant_plans FOR SELECT TO echo_identity USING (
 workspace_id::text=current_setting('echo.workspace_id',true) AND (SELECT public.assistant_limit()) IS NOT NULL
);
CREATE POLICY plan_write ON public.assistant_plans FOR INSERT TO echo_identity WITH CHECK (
 workspace_id::text=current_setting('echo.workspace_id',true) AND (SELECT public.assistant_limit()) IS NOT NULL
 AND actor_id::text=current_setting('echo.user_id',true)
 AND (tool='quote_price' OR (SELECT public.actor_role())='owner')
);
CREATE POLICY approval_read ON public.assistant_plan_approvals FOR SELECT TO echo_identity USING (
 workspace_id::text=current_setting('echo.workspace_id',true)
 AND (SELECT public.actor_role())='owner' AND (SELECT public.can_manage('sales'))
);
CREATE POLICY approval_write ON public.assistant_plan_approvals FOR INSERT TO echo_identity WITH CHECK (
 workspace_id::text=current_setting('echo.workspace_id',true)
 AND (SELECT public.actor_role())='owner' AND (SELECT public.can_manage('sales'))
 AND actor_id::text=current_setting('echo.user_id',true)
 AND EXISTS(SELECT FROM public.assistant_plans p WHERE p.workspace_id=assistant_plan_approvals.workspace_id
   AND p.plan_id=assistant_plan_approvals.plan_id AND p.state='awaiting-approval'
   AND p.cost_paise=assistant_plan_approvals.cost_paise AND p.expires_at>clock_timestamp())
);
GRANT SELECT,INSERT ON public.assistant_plans,public.assistant_plan_approvals TO echo_identity;
CREATE TRIGGER immutable BEFORE UPDATE OR DELETE ON public.assistant_plans
 FOR EACH ROW EXECUTE FUNCTION public.reject_billing_edit();
CREATE TRIGGER immutable BEFORE UPDATE OR DELETE ON public.assistant_plan_approvals
 FOR EACH ROW EXECUTE FUNCTION public.reject_billing_edit();
COMMIT;
