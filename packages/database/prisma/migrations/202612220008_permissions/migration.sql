BEGIN;
CREATE TABLE public.consents (
 workspace_id uuid NOT NULL,
 lead_id uuid NOT NULL,
 id uuid NOT NULL DEFAULT gen_random_uuid(),
 actor_id uuid NOT NULL,
 recipient text NOT NULL CHECK(length(recipient)>0),
 purpose text NOT NULL CHECK(purpose IN ('sales','follow-up')),
 scope text NOT NULL CHECK(scope IN ('demo','quote')),
 channel text NOT NULL CHECK(channel IN ('voice','email')),
 source text NOT NULL CHECK(source IN ('signed-form','verified-opt-in')),
 reference text NOT NULL CHECK(reference ~ '^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,95}$'),
 granted_at timestamptz NOT NULL,
 expires_at timestamptz NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK(granted_at<=recorded_at AND granted_at<expires_at),
 PRIMARY KEY(workspace_id,lead_id,id),
 UNIQUE(workspace_id,reference),
 FOREIGN KEY(workspace_id,lead_id) REFERENCES public.leads(workspace_id,id)
);
CREATE INDEX consent_lookup ON public.consents(workspace_id,lead_id,channel,purpose,scope,recorded_at);

CREATE TABLE public.withdrawals (
 workspace_id uuid NOT NULL,
 lead_id uuid NOT NULL,
 consent_id uuid NOT NULL,
 actor_id uuid NOT NULL,
 withdrawn_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,lead_id,consent_id),
 FOREIGN KEY(workspace_id,lead_id,consent_id) REFERENCES public.consents(workspace_id,lead_id,id)
);
CREATE TABLE public.suppressions (
 workspace_id uuid NOT NULL,
 lead_id uuid NOT NULL,
 actor_id uuid NOT NULL,
 suppressed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,lead_id),
 FOREIGN KEY(workspace_id,lead_id) REFERENCES public.leads(workspace_id,id)
);

-- Negative preferences must remain writable after subscription expiry.
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['consents','withdrawals','suppressions'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY permission_read ON public.%I FOR SELECT TO echo_identity USING (
    workspace_id::text=current_setting(''echo.workspace_id'',true) AND (SELECT public.can_manage(''sales'')))',t);
  EXECUTE format('CREATE POLICY permission_write ON public.%I FOR INSERT TO echo_identity WITH CHECK (
    workspace_id::text=current_setting(''echo.workspace_id'',true) AND actor_id::text=current_setting(''echo.user_id'',true)
    AND (SELECT public.can_manage(''sales'')))',t);
 END LOOP;
END $$;
CREATE POLICY consent_binding ON public.consents AS RESTRICTIVE FOR INSERT TO echo_identity WITH CHECK (
 EXISTS(SELECT FROM public.leads l WHERE l.workspace_id=consents.workspace_id AND l.id=consents.lead_id
 AND consents.recipient=CASE consents.channel WHEN 'voice' THEN l.phone ELSE l.email END)
 AND NOT EXISTS(SELECT FROM public.suppressions s WHERE s.workspace_id=consents.workspace_id AND s.lead_id=consents.lead_id)
);
GRANT SELECT,INSERT ON public.consents,public.withdrawals,public.suppressions TO echo_identity;
COMMIT;
