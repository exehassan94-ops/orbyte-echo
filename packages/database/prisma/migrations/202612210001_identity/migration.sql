BEGIN;

-- Roles are shared by both databases on the local cluster.
DO $role$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'echo_identity') THEN
        CREATE ROLE echo_identity NOLOGIN NOINHERIT;
    ELSIF EXISTS (
        SELECT FROM pg_roles
        WHERE rolname = 'echo_identity'
          AND (rolcanlogin OR rolinherit OR rolsuper OR rolcreatedb
               OR rolcreaterole OR rolreplication OR rolbypassrls)
    ) THEN
        RAISE EXCEPTION 'Unsafe existing echo_identity role';
    END IF;
END
$role$;

CREATE TABLE public.auth_users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email text NOT NULL UNIQUE,
    password_hash text NOT NULL,
    verified boolean NOT NULL DEFAULT false,
    privileged boolean NOT NULL DEFAULT false,
    mfa_secret bytea CHECK (octet_length(mfa_secret) >= 20),
    last_step bigint CHECK (last_step >= 0),
    CHECK (NOT privileged OR mfa_secret IS NOT NULL)
);

CREATE TABLE public.auth_tokens (
    digest text PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES public.auth_users(id) ON DELETE CASCADE ON UPDATE CASCADE,
    kind text NOT NULL CHECK (kind IN ('verify', 'reset', 'session')),
    expires_at timestamptz(6) NOT NULL
);

CREATE INDEX auth_tokens_user_id_kind_idx ON public.auth_tokens (user_id, kind);
CREATE INDEX auth_tokens_expires_at_idx ON public.auth_tokens (expires_at);

GRANT USAGE ON SCHEMA public TO echo_identity;
GRANT SELECT, INSERT (email, password_hash), UPDATE (verified, password_hash, last_step)
    ON public.auth_users TO echo_identity;
GRANT SELECT, INSERT, DELETE ON public.auth_tokens TO echo_identity;

COMMIT;
