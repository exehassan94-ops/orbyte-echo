import { useEffect, useRef, useState } from 'react';
import { workspaces } from '@orbyte-echo/contracts';
import { Permissions } from './permissions';
import './crm.css';
type Page = Awaited<ReturnType<typeof workspaces.leads>>;
type Lead = Page['leads'][number];
type Report = Awaited<ReturnType<typeof workspaces.importLeads>>;
type History = Awaited<ReturnType<typeof workspaces.timeline>>;
type Props = { id: string; bearer: string; expire: (message?: string) => void };
const header = 'name,email,phone,company';
export default function Crm({ id, bearer, expire }: Props) {
  const [page, show] = useState<Page>();
  const [csv, write] = useState('');
  const [preview, review] = useState<Report>();
  const [detail, select] = useState<{ lead: Lead; history: History }>();
  const [busy, loading] = useState(false);
  const [error, fail] = useState('');
  const [notice, announce] = useState('');

  const ownerField = useRef<HTMLSelectElement>(null);
  useEffect(() => {
    if (detail) ownerField.current?.focus();
  }, [detail]);
  const active = useRef<AbortController | null>(null);
  async function run(task: (signal: AbortSignal) => Promise<void>, conflict?: string) {
    if (active.current) return;
    const control = new AbortController();
    active.current = control;
    loading(true);
    fail('');
    announce('');
    try {
      await task(AbortSignal.any([control.signal, AbortSignal.timeout(20000)]));
    } catch (e) {
      if (control.signal.aborted) return;
      const status = e && typeof e === 'object' && 'status' in e ? e.status : null;
      if (status === 401) expire('Please sign in again.');
      else {
        if (status === 403) {
          show(undefined);
          select(undefined);
          review(undefined);
          write('');
        }
        fail(
          status === 403
            ? 'An active plan and owner or administrator access are required.'
            : status === 409
              ? (conflict ??
                'Check the CSV header, row count and plan limit, or refresh changed records.')
              : 'Could not confirm the result. Refresh before retrying.',
        );
      }
    } finally {
      if (!control.signal.aborted) {
        loading(false);
        active.current = null;
      }
    }
  }
  async function refresh(signal: AbortSignal, more = false) {
    const next = await workspaces.leads(bearer, id, more ? page!.leads.at(-1)!.id : null, signal);
    if (!signal.aborted) {
      show(more ? { ...next, leads: [...page!.leads, ...next.leads] } : next);
      select(undefined);
    }
  }
  useEffect(() => {
    void run(refresh);
    return () => {
      active.current?.abort();
      active.current = null;
    };
  }, [id, bearer]);
  function change(value: string) {
    write(value);
    review(undefined);
    fail('');
    announce('');
  }
  function upload(mode: 'preview' | 'commit') {
    void run(async (signal) => {
      const report = await workspaces.importLeads(bearer, id, { csv, mode }, signal);
      if (mode === 'preview') review(report);
      else {
        change('');
        announce('Imported ' + report.imported + ' leads.');
        await refresh(signal);
      }
    });
  }
  const count = preview?.rows.filter((r) => r.status === 'ready').length ?? 0;
  const owner = (user: string | null) =>
    user
      ? (page?.owners.find((m) => m.userId === user)?.role ?? 'Member') + ' · ' + user.slice(0, 8)
      : 'Unassigned';
  return (
    <section aria-label="Lead pipeline" className="crm">
      <div className="crm-bar">
        <div>
          <h2>Lead pipeline</h2>
          {page && (
            <p>
              {page.used} of {page.limit} leads · Outreach blocked
            </p>
          )}
        </div>
        <button className="secondary" disabled={busy} onClick={() => void run((s) => refresh(s))}>
          Refresh leads
        </button>
      </div>
      {busy && <p role="status">Updating CRM…</p>}
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {page && (
        <fieldset disabled={busy}>
          <legend>Import contacts</legend>
          <p>
            UTF-8 CSV · Up to 100 rows and 32 KiB. Include a name and email or phone. Use +country
            code or an Indian mobile number.
          </p>
          <label>
            Choose CSV
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                change('');
                if (file)
                  void run(async () => {
                    if (file.size > 32768) {
                      fail('Choose a file up to 32 KiB.');
                      return;
                    }
                    change(await file.text());
                  });
              }}
            />
          </label>
          <label>
            CSV text
            <textarea
              rows={3}
              placeholder={header}
              value={csv}
              onChange={(e) => change(e.target.value)}
            />
          </label>
          <p>
            Header · <code>{header}</code>
          </p>
          <button className="secondary" disabled={!csv.trim()} onClick={() => upload('preview')}>
            Preview CSV
          </button>
          {preview && (
            <>
              <h3>{count} ready to import</h3>
              <ol className="crm-preview" tabIndex={0} aria-label="Preview rows">
                {preview.rows.map((r) => (
                  <li key={r.row}>
                    Row {r.row} · {r.status} · {r.name} {r.company} {r.email} {r.phone} {r.error}
                  </li>
                ))}
              </ol>
              {count + page.used > page.limit ? (
                <p role="alert">Lead limit exceeded.</p>
              ) : (
                <button className="crm-primary" disabled={!count} onClick={() => upload('commit')}>
                  Import ready rows
                </button>
              )}
            </>
          )}
        </fieldset>
      )}
      {page &&
        (!page.leads.length ? (
          <p>No leads yet.</p>
        ) : (
          <>
            {detail && (
              <article key={detail.lead.version}>
                <h3>{detail.lead.name}</h3>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const data = new FormData(e.currentTarget);
                    void run(async (signal) => {
                      await workspaces.updateLead(
                        bearer,
                        id,
                        detail.lead.id,
                        {
                          stage: data.get('stage') as Lead['stage'],
                          ownerId: String(data.get('ownerId')),
                          version: detail.lead.version,
                        },
                        signal,
                      );
                      announce('Lead updated.');
                      await refresh(signal);
                    });
                  }}
                >
                  <label>
                    Lead owner
                    <select
                      ref={ownerField}
                      name="ownerId"
                      required
                      defaultValue={detail.lead.ownerId ?? ''}
                    >
                      <option value="">Assign a member</option>
                      {page.owners.map((m) => (
                        <option key={m.userId} value={m.userId}>
                          {owner(m.userId)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Deal stage
                    <select name="stage" defaultValue={detail.lead.stage}>
                      {['New', 'Qualified', 'Proposal', 'Won', 'Lost'].map((stage) => (
                        <option key={stage}>{stage}</option>
                      ))}
                    </select>
                  </label>
                  <button disabled={busy} className="crm-primary">
                    Save lead
                  </button>
                  <button type="button" className="secondary" onClick={() => select(undefined)}>
                    Close details
                  </button>
                </form>
                <Permissions id={id} bearer={bearer} busy={busy} lead={detail.lead} run={run} />
                <h3>Timeline</h3>
                {detail.history.events.map((e) => (
                  <p key={e.version}>
                    {e.kind} · {e.stage} · {e.ownerId ?? 'Unassigned'}
                    <br />
                    {new Date(e.createdAt).toLocaleString('en-IN', { timeZone: e.timezone })} ·{' '}
                    {e.timezone}
                  </p>
                ))}
              </article>
            )}
            <table>
              <caption>Workspace leads</caption>
              <thead>
                <tr>
                  <th>Contact</th>
                  <th>Company</th>
                  <th>Owner</th>
                  <th>Stage</th>
                </tr>
              </thead>
              <tbody>
                {page.leads.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <button
                        className="crm-link"
                        disabled={busy}
                        onClick={() =>
                          void run(async (signal) => {
                            const history = await workspaces.timeline(bearer, id, l.id, signal);
                            select({ lead: l, history });
                          })
                        }
                      >
                        {l.name}
                      </button>
                      <div>{l.email}</div>
                      {l.phone}
                    </td>
                    <td data-label="Company">{l.company || '—'}</td>
                    <td data-label="Owner">{owner(l.ownerId)}</td>
                    <td data-label="Stage">{l.stage}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {page.hasMore && (
              <button
                className="secondary"
                disabled={busy}
                onClick={() => void run((s) => refresh(s, true))}
              >
                Load more leads
              </button>
            )}
          </>
        ))}
    </section>
  );
}
