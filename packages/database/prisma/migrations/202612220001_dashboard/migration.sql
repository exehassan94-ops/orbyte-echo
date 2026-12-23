BEGIN;

CREATE TABLE public.workspace_profiles (
    workspace_id uuid PRIMARY KEY REFERENCES public.workspaces(id) ON DELETE CASCADE ON UPDATE CASCADE,
    name text NOT NULL CHECK (btrim(name) <> '' AND char_length(name) BETWEEN 1 AND 100 AND name !~ '[[:cntrl:]]'),
    industry text NOT NULL CHECK (btrim(industry) <> '' AND char_length(industry) BETWEEN 1 AND 100 AND industry !~ '[[:cntrl:]]'),
    language text NOT NULL CHECK (language IN ('English', 'Hindi', 'Hinglish')),
    description text NOT NULL CHECK (btrim(description) <> '' AND char_length(description) BETWEEN 1 AND 500),
    version uuid NOT NULL DEFAULT gen_random_uuid()
);

CREATE TABLE public.workspace_notifications (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE ON UPDATE CASCADE,
    message text NOT NULL CHECK (btrim(message) <> '' AND char_length(message) BETWEEN 1 AND 160 AND message !~ '[[:cntrl:]]')
);
CREATE INDEX workspace_notifications_workspace_id_id_idx ON public.workspace_notifications(workspace_id, id);

-- A removed member must not retain or recover a previous membership's cursors.
CREATE TABLE public.notification_state (
    workspace_id uuid NOT NULL,
    user_id uuid NOT NULL,
    read_through integer NOT NULL DEFAULT 0 CHECK (read_through >= 0),
    cleared_through integer NOT NULL DEFAULT 0 CHECK (cleared_through >= 0),
    PRIMARY KEY (workspace_id, user_id),
    FOREIGN KEY (workspace_id, user_id) REFERENCES public.memberships(workspace_id, user_id)
        ON DELETE CASCADE ON UPDATE CASCADE
);

ALTER TABLE public.workspace_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_state ENABLE ROW LEVEL SECURITY;

CREATE POLICY profile_read ON public.workspace_profiles FOR SELECT TO echo_identity
    USING (workspace_id::text = current_setting('echo.workspace_id', true)
           AND (SELECT public.actor_role()) IS NOT NULL);

-- The existing management predicate checks both the actor role and privileged account.
CREATE POLICY profile_write ON public.workspace_profiles FOR INSERT TO echo_identity
    WITH CHECK (workspace_id::text = current_setting('echo.workspace_id', true)
                AND (SELECT public.can_manage('sales')));
CREATE POLICY profile_edit ON public.workspace_profiles FOR UPDATE TO echo_identity
    USING (workspace_id::text = current_setting('echo.workspace_id', true)
           AND (SELECT public.can_manage('sales')));

CREATE POLICY notifications_read ON public.workspace_notifications FOR SELECT TO echo_identity
    USING (workspace_id::text = current_setting('echo.workspace_id', true)
           AND (SELECT public.actor_role()) IS NOT NULL);
CREATE POLICY notifications_write ON public.workspace_notifications FOR INSERT TO echo_identity
    WITH CHECK (workspace_id::text = current_setting('echo.workspace_id', true)
                AND (SELECT public.can_manage('sales')));

CREATE POLICY personal_cursor ON public.notification_state TO echo_identity
    USING (workspace_id::text = current_setting('echo.workspace_id', true)
           AND user_id::text = current_setting('echo.user_id', true)
           AND (SELECT public.actor_role()) IS NOT NULL);

GRANT SELECT, INSERT, UPDATE (name, industry, language, description, version)
    ON public.workspace_profiles TO echo_identity;
GRANT SELECT, INSERT (workspace_id, message) ON public.workspace_notifications TO echo_identity;
GRANT USAGE ON SEQUENCE public.workspace_notifications_id_seq TO echo_identity;
GRANT SELECT, INSERT, UPDATE (read_through, cleared_through)
    ON public.notification_state TO echo_identity;

COMMIT;
