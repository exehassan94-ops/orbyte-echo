'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { workspaces } from '@orbyte-echo/contracts';
import './setup.css';

type Props = {
  bearer: string;
  complete: (space: Awaited<ReturnType<typeof workspaces.create>> | null) => void;
  expire: () => void;
  cancel: (() => void) | undefined;
};

export default function Setup({ bearer, complete, expire, cancel }: Props) {
  const request = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => () => request.current?.abort(), []);

  async function submit(event: FormEvent<HTMLFormElement>, join: boolean) {
    event.preventDefault();
    if (request.current) return;
    const form = event.currentTarget;
    const input = String(new FormData(form).get(join ? 'token' : 'name')).trim();
    if (
      join
        ? !/^[A-Za-z0-9_-]{43}$/.test(input)
        : !input || [...input].length > 100 || /[\p{Cc}\p{Cs}]/u.test(input)
    ) {
      setError(
        join
          ? 'Enter a valid 43-character invitation token.'
          : 'Use a workspace name of 1–100 printable characters.',
      );
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]);
    setBusy(true);
    setError('');
    try {
      let space = null;
      if (join) await workspaces.accept(bearer, { token: input }, signal);
      else space = await workspaces.create(bearer, { name: input }, signal);
      if (!controller.signal.aborted) {
        form.reset();
        complete(space);
      }
    } catch (reason) {
      if (controller.signal.aborted) return;
      const status =
        reason && typeof reason === 'object' && 'status' in reason ? reason.status : undefined;
      if (status === 401) expire();
      else if (status === 403)
        setError(
          join
            ? 'Check the invitation and your account email, or ask for a new invitation.'
            : 'Ask your operator to enable privileged access and set up an authenticator.',
        );
      else if (status === 409)
        setError('Check seat availability and your existing memberships with the owner.');
      else
        setError(
          'Could not confirm the change. Check your connection and workspace list before retrying.',
        );
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  return (
    <section className="setup" aria-labelledby="setup-title">
      <h1 id="setup-title">{cancel ? 'Add a workspace' : 'No workspaces yet.'}</h1>
      <div className="setup-options">
        <form method="post" onSubmit={(event) => void submit(event, false)}>
          <h2>Create a workspace</h2>
          <p>
            Set up a space for your business. Owners need an operator-enabled account with an
            authenticator.
          </p>
          <label>
            Workspace name
            <input required name="name" disabled={busy} autoComplete="organization" />
          </label>
          <button className="action" disabled={busy}>
            Create workspace
          </button>
        </form>
        <form method="post" onSubmit={(event) => void submit(event, true)}>
          <h2>Join a team</h2>
          <p>
            Use the invitation sent to your account email. In this preview, ask the local operator
            for your token.
          </p>
          <label>
            Invitation token
            <input required type="password" name="token" disabled={busy} autoComplete="off" />
          </label>
          <button className="secondary" disabled={busy}>
            Join workspace
          </button>
        </form>
      </div>
      {busy && <p role="status">Updating workspaces…</p>}
      {error && <p role="alert">{error}</p>}
      {cancel && (
        <button className="secondary" disabled={busy} type="button" onClick={cancel}>
          Cancel
        </button>
      )}
    </section>
  );
}
