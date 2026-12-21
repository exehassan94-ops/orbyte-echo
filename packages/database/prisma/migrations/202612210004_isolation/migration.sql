BEGIN;

-- A workspace UUID alone grants no membership. This lookup bypasses RLS
-- only to avoid recursively invoking the membership policy.
CREATE FUNCTION public.actor_role() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
    SELECT m.role FROM public.memberships m
    WHERE m.workspace_id = nullif(current_setting('echo.workspace_id', true), '')::uuid
      AND m.user_id = nullif(current_setting('echo.user_id', true), '')::uuid
$$;
REVOKE ALL ON FUNCTION public.actor_role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.actor_role() TO echo_identity;

DROP POLICY workspace_scope ON public.workspaces;
DROP POLICY membership_scope ON public.memberships;
DROP POLICY invitation_scope ON public.invitations;

CREATE POLICY workspace_member ON public.workspaces FOR SELECT TO echo_identity
    USING (id::text = current_setting('echo.workspace_id', true)
           AND (SELECT public.actor_role()) IS NOT NULL);

CREATE POLICY workspace_create ON public.workspaces FOR INSERT TO echo_identity
    WITH CHECK (id::text = current_setting('echo.workspace_id', true)
                AND member_limit = 1 AND EXISTS (
                    SELECT FROM public.auth_users u
                    WHERE u.id::text = current_setting('echo.user_id', true)
                      AND u.privileged AND u.verified
                ));

-- Only API-created workspaces have a requesting owner. Keep bootstrap
-- fixtures independent. A failed owner assignment aborts the creation.
CREATE FUNCTION public.assign_owner() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
    INSERT INTO public.memberships(workspace_id, user_id, role)
    VALUES (NEW.id, current_setting('echo.user_id')::uuid, 'owner');
    RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION public.assign_owner() FROM PUBLIC;
CREATE TRIGGER assign_owner AFTER INSERT ON public.workspaces
    FOR EACH ROW WHEN (current_user = 'echo_identity')
    EXECUTE FUNCTION public.assign_owner();

REVOKE INSERT ON public.memberships FROM echo_identity;

CREATE POLICY view_roster ON public.memberships FOR SELECT TO echo_identity
    USING (workspace_id::text = current_setting('echo.workspace_id', true)
           AND (SELECT public.actor_role()) IS NOT NULL);

CREATE FUNCTION public.can_manage(target_role text) RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog AS $$
    SELECT target_role <> 'owner' AND
        CASE public.actor_role()
            WHEN 'owner' THEN true
            WHEN 'administrator' THEN target_role <> 'administrator'
            ELSE false
        END AND EXISTS (
            SELECT FROM public.auth_users u
            WHERE u.id::text = current_setting('echo.user_id', true)
              AND u.verified AND u.privileged
        )
$$;
REVOKE ALL ON FUNCTION public.can_manage(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_manage(text) TO echo_identity;

CREATE POLICY edit_member ON public.memberships FOR UPDATE TO echo_identity
    USING (workspace_id::text = current_setting('echo.workspace_id', true)
           AND public.can_manage(role))
    WITH CHECK (workspace_id::text = current_setting('echo.workspace_id', true)
                AND public.can_manage(role)
                AND (role <> 'administrator' OR EXISTS (
                    SELECT FROM public.auth_users u
                    WHERE u.id = user_id AND u.verified AND u.privileged
                )));

CREATE POLICY remove_member ON public.memberships FOR DELETE TO echo_identity
    USING (workspace_id::text = current_setting('echo.workspace_id', true)
           AND public.can_manage(role));

CREATE POLICY view_invitations ON public.invitations FOR SELECT TO echo_identity
    USING (workspace_id::text = current_setting('echo.workspace_id', true)
           AND (SELECT public.actor_role()) IN ('owner', 'administrator'));

CREATE POLICY create_invitation ON public.invitations FOR INSERT TO echo_identity
    WITH CHECK (workspace_id::text = current_setting('echo.workspace_id', true)
                AND invited_by::text = current_setting('echo.user_id', true)
                AND public.can_manage(role));

CREATE POLICY revoke_invitation ON public.invitations FOR DELETE TO echo_identity
    USING (workspace_id::text = current_setting('echo.workspace_id', true)
           AND public.can_manage(role));

-- A recipient is not yet a member. Check the invitation, capacity and
-- inviter without disclosing the roster or granting arbitrary writes.
CREATE FUNCTION public.accept_invitation(token_digest text) RETURNS integer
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
          (SELECT member_limit FROM public.workspaces WHERE id = target)
    THEN RETURN 409; END IF;
    DELETE FROM public.invitations WHERE workspace_id = target AND digest = token_digest;
    INSERT INTO public.memberships(workspace_id, user_id, role) VALUES (target, actor, invited_role);
    RETURN 200;
END
$$;
REVOKE ALL ON FUNCTION public.accept_invitation(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.accept_invitation(text) TO echo_identity;

DO $role$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'echo_worker') THEN
        CREATE ROLE echo_worker NOLOGIN NOINHERIT;
    END IF;
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'echo_worker_login') THEN
        CREATE ROLE echo_worker_login LOGIN NOINHERIT;
    END IF;
END
$role$;
GRANT echo_worker TO echo_worker_login WITH INHERIT FALSE, SET TRUE;
ALTER TABLE public.job_effects ENABLE ROW LEVEL SECURITY;
GRANT USAGE ON SCHEMA public TO echo_worker;
GRANT SELECT, INSERT ON public.job_effects TO echo_worker;
CREATE POLICY scoped_effects ON public.job_effects TO echo_worker
    USING (workspace_id::text = current_setting('echo.workspace_id', true))
    WITH CHECK (workspace_id::text = current_setting('echo.workspace_id', true));

-- Verify cluster-wide role attributes and memberships again on every rotation.
CREATE FUNCTION public.provision_worker(secret text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $body$
BEGIN
    IF (SELECT count(*) FROM pg_roles
        WHERE rolname IN ('echo_worker_login', 'echo_worker')
          AND rolcanlogin = (rolname = 'echo_worker_login')
          AND NOT (rolinherit OR rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls)
    ) <> 2 OR EXISTS (
        SELECT FROM pg_auth_members
        WHERE member IN ('echo_worker_login'::regrole, 'echo_worker'::regrole)
          AND (member <> 'echo_worker_login'::regrole OR roleid <> 'echo_worker'::regrole
               OR admin_option OR inherit_option OR NOT set_option)
    ) OR NOT pg_has_role('echo_worker_login', 'echo_worker', 'SET') THEN
        RAISE EXCEPTION 'Unsafe worker roles';
    END IF;
    IF secret IS NOT NULL THEN
        BEGIN
            EXECUTE format('ALTER ROLE echo_worker_login PASSWORD %L', secret);
        EXCEPTION WHEN OTHERS THEN
            RAISE EXCEPTION 'Worker login provisioning failed';
        END;
    END IF;
END
$body$;
REVOKE ALL ON FUNCTION public.provision_worker(text) FROM PUBLIC;
SELECT public.provision_worker();

-- Privilege and factor changes must invalidate pre-change credentials.
CREATE FUNCTION public.revoke_stale_credentials() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
    DELETE FROM public.auth_tokens WHERE user_id = NEW.id;
    RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION public.revoke_stale_credentials() FROM PUBLIC;
CREATE TRIGGER revoke_stale_credentials AFTER UPDATE OF privileged, mfa_secret, verified
    ON public.auth_users FOR EACH ROW
    WHEN (OLD.privileged IS DISTINCT FROM NEW.privileged
       OR OLD.mfa_secret IS DISTINCT FROM NEW.mfa_secret
       OR OLD.verified IS DISTINCT FROM NEW.verified)
    EXECUTE FUNCTION public.revoke_stale_credentials();

COMMIT;
