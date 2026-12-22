'use client';
import { useEffect, useRef, useState } from 'react';
import { workspaces } from '@orbyte-echo/contracts';
import './team.css';
type Role = Parameters<typeof workspaces.invite>[2]['role'];
type Members = Awaited<ReturnType<typeof workspaces.members>>['members'];
type Props = {
  space: { id: string; name: string; role: string };
  bearer: string;
  notify: (text: string) => void;
  expire: (reason?: string) => void;
};
const roles: Role[] = ['sales', 'manager', 'analyst', 'billing', 'administrator'];
export default function Team({ space, bearer, notify, expire }: Props) {
  const [expired, setExpired] = useState(false);
  const [members, setMembers] = useState<Members | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const [pending, setPending] = useState('');
  const [changes, setChanges] = useState<Record<string, Role>>({});
  const active = useRef<AbortController | null>(null);
  const owner = space.role === 'owner';
  const manage = owner || space.role === 'administrator';
  const options = roles
    .filter((role) => owner || role !== 'administrator')
    .map((role) => <option key={role}>{role}</option>);
  async function run(operation?: (signal: AbortSignal) => Promise<unknown>, notice = '') {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]);
    setBusy(true);
    setMessage('');
    setError('');
    setPending('');
    let reading = !operation;
    try {
      if (operation) {
        await operation(signal);
        if (controller.signal.aborted) return;
        notify(notice);
        setMessage(notice);
        reading = true;
      }
      setChanges({});
      setMembers(null);
      const result = await workspaces.members(bearer, space.id, signal);
      if (!controller.signal.aborted) setMembers(result.members);
    } catch (reason) {
      if (controller.signal.aborted) return;
      const status = typeof reason === 'object' && reason && 'status' in reason ? reason.status : 0;
      if (status === 401 || status === 403) {
        setExpired(true);
        setMembers(null);
        setChanges({});
        if (status === 403) expire('Permission denied. Sign in again to verify workspace access.');
        else expire();
      } else if (status === 409)
        setError('Check the seat limit and whether this person is already a member.');
      else
        setError(
          reading
            ? 'Could not load members. Refresh to retry.'
            : 'Could not confirm this change. Refresh before trying again.',
        );
    } finally {
      if (!controller.signal.aborted) {
        active.current = null;
        setBusy(false);
      }
    }
  }
  // The parent mounts a new panel for each session and workspace.
  useEffect(() => {
    void run();
    return () => {
      active.current?.abort();
      active.current = null;
    };
  }, []);
  if (expired) return null;
  return (
    <section className="team-panel" aria-label="Workspace members">
      {manage ? (
        <form
          method="post"
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const data = new FormData(form);
            const email = String(data.get('email')).trim();
            const role = data.get('role') as Role;
            const revoke =
              (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'revoke';
            void run(
              async (signal) => {
                if (revoke) await workspaces.revoke(bearer, space.id, { email }, signal);
                else await workspaces.invite(bearer, space.id, { email, role }, signal);
                if (!signal.aborted) form.reset();
              },
              revoke ? 'Invitation revoked.' : 'Invitation created.',
            );
          }}
        >
          <h2>Invitations</h2>
          <p>
            Use synthetic addresses only. Invitations stay on the local API host and expire after 24
            hours. Revoke by email.
          </p>
          <fieldset disabled={busy || !members}>
            <label>
              Invitation email
              <input type="email" required maxLength={254} name="email" autoComplete="off" />
            </label>
            <label>
              Invitation role<select name="role">{options}</select>
            </label>
            <button type="submit" className="action">
              Invite member
            </button>
            <button type="submit" className="secondary" value="revoke">
              Revoke invitation
            </button>
          </fieldset>
        </form>
      ) : (
        <p>Only owners and administrators can manage members.</p>
      )}
      <div className="team-heading">
        <h2>Members</h2>
        <button type="button" className="secondary" disabled={busy} onClick={() => void run()}>
          Refresh members
        </button>
      </div>
      <div role="status">{busy ? 'Updating members…' : message}</div>
      {error && <p role="alert">{error}</p>}
      {members &&
        (members.length === 0 ? (
          <p>No members found.</p>
        ) : (
          <table aria-label="Team members">
            <thead>
              <tr>
                <th scope="col">Member ID</th>
                <th scope="col">Role</th>
                {manage && <th scope="col">Access</th>}
              </tr>
            </thead>
            <tbody>
              {members.map(({ userId, role }) => {
                const editable = manage && role !== 'owner' && (owner || role !== 'administrator');
                const next = changes[userId];
                return (
                  <tr key={userId}>
                    <th scope="row">{userId}</th>
                    <td>
                      {editable ? (
                        <select
                          aria-label={'Role for ' + userId}
                          disabled={busy}
                          value={next ?? role}
                          onChange={(e) =>
                            setChanges({ ...changes, [userId]: e.target.value as Role })
                          }
                        >
                          {options}
                        </select>
                      ) : (
                        role
                      )}
                    </td>
                    {manage && (
                      <td>
                        {!editable ? (
                          'Protected'
                        ) : pending === userId ? (
                          <div>
                            <button className="secondary" onClick={() => setPending('')}>
                              Cancel
                            </button>
                            <button
                              className="action"
                              onClick={() =>
                                void run(
                                  (signal) => workspaces.remove(bearer, space.id, userId, signal),
                                  'Member removed.',
                                )
                              }
                            >
                              Confirm removal
                            </button>
                          </div>
                        ) : (
                          <div>
                            <button
                              className="secondary"
                              aria-label={'Save role for ' + userId}
                              disabled={busy || !next || next === role}
                              onClick={() =>
                                void run(
                                  (signal) =>
                                    workspaces.changeRole(
                                      bearer,
                                      space.id,
                                      userId,
                                      { role: next! },
                                      signal,
                                    ),
                                  'Role updated.',
                                )
                              }
                            >
                              Save role
                            </button>
                            <button
                              className="secondary"
                              aria-label={'Remove ' + userId}
                              disabled={busy}
                              onClick={() => setPending(userId)}
                            >
                              Remove
                            </button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        ))}
    </section>
  );
}
