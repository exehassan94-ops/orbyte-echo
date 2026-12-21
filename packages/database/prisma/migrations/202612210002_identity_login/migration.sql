BEGIN;

-- The login has no password until both local targets have been migrated.
DO $role$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'echo_identity_login') THEN
        CREATE ROLE echo_identity_login LOGIN NOINHERIT;
    END IF;
END
$role$;

GRANT echo_identity TO echo_identity_login WITH INHERIT FALSE, SET TRUE;

-- Verify cluster-wide role attributes and memberships again on every rotation.
CREATE FUNCTION public.provision_identity(secret text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $body$
BEGIN
    IF (SELECT count(*) FROM pg_roles
        WHERE rolname IN ('echo_identity_login', 'echo_identity')
          AND rolcanlogin = (rolname = 'echo_identity_login')
          AND NOT (rolinherit OR rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls)
    ) <> 2 OR EXISTS (
        SELECT FROM pg_auth_members
        WHERE member IN ('echo_identity_login'::regrole, 'echo_identity'::regrole)
          AND (member <> 'echo_identity_login'::regrole OR roleid <> 'echo_identity'::regrole
               OR admin_option OR inherit_option OR NOT set_option)
    ) OR NOT pg_has_role('echo_identity_login', 'echo_identity', 'SET') THEN
        RAISE EXCEPTION 'Unsafe identity roles';
    END IF;
    IF secret IS NOT NULL THEN
        BEGIN
            EXECUTE format('ALTER ROLE echo_identity_login PASSWORD %L', secret);
        EXCEPTION WHEN OTHERS THEN
            RAISE EXCEPTION 'Identity login provisioning failed';
        END;
    END IF;
END
$body$;
REVOKE ALL ON FUNCTION public.provision_identity(text) FROM PUBLIC;
SELECT public.provision_identity();

COMMIT;
