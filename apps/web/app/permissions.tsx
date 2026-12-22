import { PolicyPanel } from './policy-panel';
import { useState } from 'react';
import { workspaces } from '@orbyte-echo/contracts';
type Match = Parameters<typeof workspaces.eligibility>[2];
type Grant = Parameters<typeof workspaces.grantConsent>[2];
type Preview = Awaited<ReturnType<typeof workspaces.eligibility>>;
type Props = {
  id: string;
  bearer: string;
  lead: { id: string; phone: string; email: string };
  busy: boolean;
  run: (task: (signal: AbortSignal) => Promise<void>, conflict?: string) => Promise<void>;
};
const localZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
export function Permissions({ id, bearer, lead, busy, run }: Props) {
  const [match, set] = useState<Match>({
    leadId: lead.id,
    channel: lead.phone ? 'voice' : 'email',
    purpose: 'sales',
    scope: 'demo',
  });
  const [preview, show] = useState<Preview>();
  const [confirm, ask] = useState(false);
  function change(patch: Partial<Match>) {
    set({ ...match, ...patch });
    show(undefined);
    ask(false);
  }
  function check(action?: Grant | 'withdraw' | 'suppress') {
    const consentId = preview?.consentId;
    show(undefined);
    ask(false);
    void run(async (signal) => {
      if (action === 'suppress') await workspaces.suppress(bearer, id, { leadId: lead.id }, signal);
      else if (action === 'withdraw')
        await workspaces.withdrawConsent(
          bearer,
          id,
          { leadId: lead.id, consentId: consentId! },
          signal,
        );
      else if (action) await workspaces.grantConsent(bearer, id, action, signal);
      const result = await workspaces.eligibility(bearer, id, match, signal);
      show(result);
    }, 'Check the evidence reference and dates, then recheck permission before retrying.');
  }
  return (
    <fieldset disabled={busy} className="permissions">
      <legend>Contact permissions</legend>
      <p>Evidence only. Outreach stays blocked.</p>
      <div className="permission-fields">
        <label>
          Channel
          <select
            value={match.channel}
            onChange={(e) => change({ channel: e.target.value as Match['channel'] })}
          >
            {lead.phone && <option value="voice">Voice · {lead.phone}</option>}
            {lead.email && <option value="email">Email · {lead.email}</option>}
          </select>
        </label>
        <label>
          Purpose
          <select
            value={match.purpose}
            onChange={(e) => change({ purpose: e.target.value as Match['purpose'] })}
          >
            <option value="sales">Sales</option>
            <option value="follow-up">Follow-up</option>
          </select>
        </label>
        <label>
          Scope
          <select
            value={match.scope}
            onChange={(e) => change({ scope: e.target.value as Match['scope'] })}
          >
            <option value="demo">Demo</option>
            <option value="quote">Quote</option>
          </select>
        </label>
      </div>
      <button className="secondary" onClick={() => check()}>
        Check permission
      </button>
      {preview && (
        <p role="status">
          {preview.suppressed
            ? 'All channels suppressed.'
            : preview.expiresAt
              ? 'Permission on file until ' +
                new Date(preview.expiresAt).toLocaleString('en-IN', {
                  timeZone: preview.timezone,
                }) +
                ' · ' +
                preview.timezone
              : 'No active permission on file.'}
        </p>
      )}

      {preview && (
        <PolicyPanel
          key={preview.reviewVersion}
          id={id}
          bearer={bearer}
          leadId={lead.id}
          preview={preview}
          voice={match.channel === 'voice'}
          run={run}
          refresh={async (signal) => show(await workspaces.eligibility(bearer, id, match, signal))}
        />
      )}
      {preview?.permissionActive && (
        <button className="secondary" onClick={() => check('withdraw')}>
          Withdraw this permission
        </button>
      )}
      {preview && !preview.suppressed && !preview.permissionActive && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            const instant = (key: string) => new Date(String(data.get(key))).toISOString();
            check({
              ...match,
              source: data.get('source') as Grant['source'],
              reference: String(data.get('reference')),
              grantedAt: instant('grantedAt'),
              expiresAt: instant('expiresAt'),
            });
          }}
        >
          <p>
            Record explicit permission only. A public listing is insufficient. Enter dates in your
            device timezone ({localZone()}).
          </p>
          <label>
            Evidence source
            <select required name="source" defaultValue="">
              <option value="">Choose source</option>
              <option value="signed-form">Signed form</option>
              <option value="verified-opt-in">Verified opt-in</option>
            </select>
          </label>
          <label>
            Evidence reference
            <input
              name="reference"
              pattern="[a-zA-Z0-9](?:[a-zA-Z0-9._:]|-)*"
              maxLength={96}
              required
            />
          </label>
          <label>
            Granted at
            <input required type="datetime-local" name="grantedAt" />
          </label>
          <label>
            Expires at
            <input required type="datetime-local" name="expiresAt" />
          </label>
          <button className="crm-primary">Record permission</button>
        </form>
      )}
      {!preview?.suppressed &&
        (confirm ? (
          <div>
            <p>
              Block this lead across every channel in this workspace. This cannot be undone here.
            </p>
            <button className="secondary" onClick={() => check('suppress')}>
              Confirm opt-out
            </button>
            <button className="secondary" onClick={() => ask(false)}>
              Cancel opt-out
            </button>
          </div>
        ) : (
          <button className="secondary" onClick={() => ask(true)}>
            Opt out all channels
          </button>
        ))}
    </fieldset>
  );
}
