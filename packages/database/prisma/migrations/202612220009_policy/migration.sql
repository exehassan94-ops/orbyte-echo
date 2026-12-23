BEGIN;
-- Daily simulated call window, interpreted in the workspace timezone.
ALTER TABLE public.workspaces
 ADD COLUMN call_start time(0) NOT NULL DEFAULT '10:00',
 ADD COLUMN call_end time(0) NOT NULL DEFAULT '18:00',
 ADD CONSTRAINT call_window CHECK(call_start<call_end AND call_end<TIME '24:00' AND extract(second FROM call_start)=0 AND extract(second FROM call_end)=0);

CREATE TABLE public.policy_decisions (
 workspace_id uuid NOT NULL,
 lead_id uuid NOT NULL,
 id uuid NOT NULL DEFAULT gen_random_uuid(),
 sequence_no bigint GENERATED ALWAYS AS IDENTITY,
 actor_id uuid NOT NULL,
 kind text NOT NULL CHECK(kind IN ('preview','verify-source','verify-recipient','resolved')),
 channel text NOT NULL,
 purpose text NOT NULL,
 scope text NOT NULL,
 reasons text[] NOT NULL,
 consent_id uuid,
 timezone text NOT NULL,
 window_start text NOT NULL,
 window_end text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,lead_id,id),
 FOREIGN KEY(workspace_id,lead_id) REFERENCES public.leads(workspace_id,id),
 FOREIGN KEY(workspace_id,lead_id,consent_id) REFERENCES public.consents(workspace_id,lead_id,id),
 CHECK(CASE WHEN kind='preview' THEN channel IN ('email','voice') AND purpose IN ('sales','follow-up')
 AND scope IN ('demo','quote') AND 'delivery-disabled'=ANY(reasons)
 ELSE channel='' AND scope='' AND purpose='' AND consent_id IS NULL AND cardinality(reasons)=0 END)
);
CREATE INDEX decision_order ON public.policy_decisions(workspace_id,lead_id,created_at,id);
ALTER TABLE public.policy_decisions ENABLE ROW LEVEL SECURITY;
CREATE POLICY decision_scope ON public.policy_decisions FOR SELECT TO echo_identity USING (
 workspace_id::text=current_setting('echo.workspace_id',true) AND (SELECT public.lead_limit()) IS NOT NULL
);
CREATE POLICY decision_append ON public.policy_decisions FOR INSERT TO echo_identity WITH CHECK (
 workspace_id::text=current_setting('echo.workspace_id',true) AND actor_id::text=current_setting('echo.user_id',true)
 AND (SELECT public.lead_limit()) IS NOT NULL
);
GRANT SELECT,INSERT ON public.policy_decisions TO echo_identity;
COMMIT;
