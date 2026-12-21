BEGIN;

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE public.workspaces (
    id uuid PRIMARY KEY,
    name text NOT NULL
);

CREATE TABLE public.job_effects (
    workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    job_id uuid NOT NULL,
    result text NOT NULL,
    PRIMARY KEY (workspace_id, job_id)
);

COMMIT;
