BEGIN;

ALTER TABLE public.workspaces
    ADD COLUMN member_limit integer NOT NULL DEFAULT 1 CHECK (member_limit > 0),
    ADD COLUMN timezone text NOT NULL DEFAULT 'Asia/Kolkata';

CREATE TABLE public.memberships (
    workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE ON UPDATE CASCADE,
    user_id uuid NOT NULL REFERENCES public.auth_users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    role text NOT NULL CHECK (role IN ('owner', 'administrator', 'manager', 'sales', 'analyst', 'billing')),
    PRIMARY KEY (workspace_id, user_id)
);

CREATE UNIQUE INDEX memberships_one_owner_idx ON public.memberships (workspace_id) WHERE role = 'owner';
CREATE INDEX memberships_user_id_idx ON public.memberships (user_id);

CREATE TABLE public.invitations (
    workspace_id uuid NOT NULL,
    email text NOT NULL CHECK (email <> '' AND email = lower(email)),
    role text NOT NULL CHECK (role IN ('administrator', 'manager', 'sales', 'analyst', 'billing')),
    digest text NOT NULL UNIQUE,
    expires_at timestamptz(6) NOT NULL,
    invited_by uuid NOT NULL,
    PRIMARY KEY (workspace_id, email),
    FOREIGN KEY (workspace_id, invited_by) REFERENCES public.memberships(workspace_id, user_id)
        ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX invitations_workspace_id_invited_by_idx ON public.invitations (workspace_id, invited_by);
CREATE INDEX invitations_expires_at_idx ON public.invitations (expires_at);

GRANT SELECT, INSERT ON public.workspaces TO echo_identity;
GRANT SELECT, INSERT, DELETE, UPDATE (role) ON public.memberships TO echo_identity;
GRANT SELECT, INSERT, DELETE ON public.invitations TO echo_identity;

ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invitations ENABLE ROW LEVEL SECURITY;

-- Empty settings after transaction rollback must never match a tenant.
CREATE POLICY workspace_scope ON public.workspaces TO echo_identity
    USING (id::text = current_setting('echo.workspace_id', true))
    WITH CHECK (id::text = current_setting('echo.workspace_id', true));

CREATE POLICY membership_scope ON public.memberships TO echo_identity
    USING (workspace_id::text = current_setting('echo.workspace_id', true))
    WITH CHECK (workspace_id::text = current_setting('echo.workspace_id', true));

CREATE POLICY invitation_scope ON public.invitations TO echo_identity
    USING (workspace_id::text = current_setting('echo.workspace_id', true))
    WITH CHECK (workspace_id::text = current_setting('echo.workspace_id', true));

-- Account discovery is read-only. Membership policies never query workspaces.
CREATE POLICY own_memberships ON public.memberships FOR SELECT TO echo_identity
    USING (nullif(current_setting('echo.workspace_id', true), '') IS NULL
           AND user_id::text = current_setting('echo.user_id', true));

CREATE POLICY joined_workspaces ON public.workspaces FOR SELECT TO echo_identity
    USING (nullif(current_setting('echo.workspace_id', true), '') IS NULL
           AND EXISTS (
               SELECT FROM public.memberships m
               WHERE m.workspace_id = workspaces.id
                 AND m.user_id::text = current_setting('echo.user_id', true)
           ));

CREATE POLICY received_invitations ON public.invitations FOR SELECT TO echo_identity
    USING (nullif(current_setting('echo.workspace_id', true), '') IS NULL
           AND email = current_setting('echo.email', true));

COMMIT;
