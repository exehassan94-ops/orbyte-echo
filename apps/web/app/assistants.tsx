import { useEffect, useRef, useState } from 'react';
import {
  workspaces,
  validProfile,
  type AssistantProfile,
  type AssistantVersion,
} from '@orbyte-echo/contracts';
import './crm.css';
import './assistants.css';
import PassageSearch from './passage-search';
import VoicePlayground from './voice-playground';

type Library = Awaited<ReturnType<typeof workspaces.assistants>>;
type Props = { id: string; bearer: string; expire: () => void };
type Draft = { assistantId: string; source?: AssistantVersion };
const inr = (amount: string) => (Number(amount) / 100).toFixed(2);
function paise(value: string) {
  if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(value)) return '';
  const [whole, fraction = ''] = value.split('.');
  return String(Number(whole + fraction.padEnd(2, '0')));
}

function Editor({
  draft,
  busy,
  save,
  cancel,
}: {
  draft: Draft;
  busy: boolean;
  save: (p: AssistantProfile) => void;
  cancel: () => void;
}) {
  const initial = draft.source?.profile;
  const [docs, setDocs] = useState(initial?.documents ?? []);
  const [faqs, setFaqs] = useState(initial?.faqs ?? []);
  const [reading, read] = useState(false);
  const [message, warn] = useState('');
  async function upload(file: File) {
    read(true);
    warn('');
    try {
      if (!/\.txt$/i.test(file.name) || file.size > 16000 || file.name.length > 100) throw Error();
      const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
      if (!text.trim() || [...text].length > 4000) throw Error();
      setDocs([...docs, { title: file.name, text }]);
    } catch {
      warn('Choose a nonempty UTF-8 .txt file up to 4,000 characters with a short name.');
    } finally {
      read(false);
    }
  }
  function submit(data: FormData) {
    const field = (key: string) => String(data.get(key)).trim();
    const profile = {
      name: field('name'),
      service: field('service'),
      language: field('language'),
      escalation: field('escalation'),
      pricePaise: paise(field('price')),
      minimumPaise: paise(field('floor')),
      documents: docs,
      faqs,
    };
    if (!validProfile(profile)) {
      warn(
        'Use positive prices with up to two decimals and a minimum within the price. Check for blank fields, duplicate titles or questions and unsupported characters.',
      );
      return;
    }
    warn('');
    save(profile);
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit(new FormData(e.currentTarget));
      }}
    >
      <fieldset disabled={busy || reading}>
        <legend>{draft.source ? 'Edit ' + initial!.name : 'New assistant'}</legend>
        <div className="profile-grid">
          <label>
            Assistant name
            <input name="name" required maxLength={80} defaultValue={initial?.name} />
          </label>
          <label>
            Service
            <input name="service" required maxLength={120} defaultValue={initial?.service} />
          </label>
          <label>
            Language
            <select name="language" defaultValue={initial?.language}>
              <option>English</option>
              <option>Hindi</option>
              <option>Hinglish</option>
            </select>
          </label>
          <label>
            Missing answer
            <select name="escalation" defaultValue={initial?.escalation}>
              <option value="handoff">Hand off immediately</option>
              <option value="clarify">Clarify once, then hand off</option>
            </select>
          </label>
          <label>
            Price (INR)
            <input
              name="price"
              inputMode="decimal"
              required
              defaultValue={initial && inr(initial.pricePaise)}
            />
          </label>
          <label>
            Minimum (INR)
            <input
              name="floor"
              inputMode="decimal"
              required
              defaultValue={initial && inr(initial.minimumPaise)}
            />
          </label>
        </div>
        <p>
          Below the minimum, refer negotiations to a person. Documents and FAQs cannot change prices
          or permissions.
        </p>
        <h3>Approved documents · {docs.length}/3</h3>
        {docs.map((d, i) => (
          <div className="policy" key={i}>
            <label>
              Title {i + 1}
              <input
                required
                maxLength={100}
                value={d.title}
                onChange={(e) =>
                  setDocs(docs.map((row) => (row === d ? { ...d, title: e.target.value } : row)))
                }
              />
            </label>
            <label>
              Text {i + 1}
              <textarea
                rows={4}
                required
                maxLength={4000}
                value={d.text}
                onChange={(e) =>
                  setDocs(docs.map((row) => (row === d ? { ...d, text: e.target.value } : row)))
                }
              />
            </label>
            <button
              className="secondary"
              type="button"
              onClick={() => setDocs(docs.filter((row) => row !== d))}
            >
              Remove document {i + 1}
            </button>
          </div>
        ))}
        {docs.length < 3 && (
          <>
            <button
              className="secondary"
              type="button"
              onClick={() => setDocs([...docs, { title: '', text: '' }])}
            >
              Add document
            </button>
            <label>
              Import text (.txt, 4,000 characters)
              <input
                type="file"
                accept=".txt"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void upload(file);
                }}
              />
            </label>
          </>
        )}
        <h3>FAQs · {faqs.length}/8</h3>
        {faqs.map((f, i) => (
          <div className="policy" key={i}>
            <label>
              Question {i + 1}
              <input
                required
                maxLength={160}
                value={f.question}
                onChange={(e) =>
                  setFaqs(faqs.map((row) => (row === f ? { ...f, question: e.target.value } : row)))
                }
              />
            </label>
            <label>
              Answer {i + 1}
              <textarea
                required
                maxLength={500}
                value={f.answer}
                onChange={(e) =>
                  setFaqs(faqs.map((row) => (row === f ? { ...f, answer: e.target.value } : row)))
                }
              />
            </label>
            <button
              className="secondary"
              type="button"
              onClick={() => setFaqs(faqs.filter((row) => row !== f))}
            >
              Remove FAQ {i + 1}
            </button>
          </div>
        ))}
        {faqs.length < 8 && (
          <button
            className="secondary"
            type="button"
            onClick={() => setFaqs([...faqs, { question: '', answer: '' }])}
          >
            Add FAQ
          </button>
        )}
        <p>
          Publish only approved content. Earlier versions retain their original text. Only the
          latest version is searchable. No calls will run.
        </p>
        {message && <p role="alert">{message}</p>}
        <div className="crm-bar">
          <button className="action" type="submit">
            Publish version
          </button>
          <button className="secondary" type="button" onClick={cancel}>
            Cancel
          </button>
        </div>
      </fieldset>
    </form>
  );
}

export default function Assistants({ id, bearer, expire }: Props) {
  const [library, setLibrary] = useState<Library>();
  const [draft, edit] = useState<Draft>();
  const [detail, show] = useState<AssistantVersion>();
  const [error, fail] = useState('');
  const [busy, setBusy] = useState(true);
  const pending = useRef<AbortController | null>(null);
  async function request(action?: AssistantProfile | AssistantVersion) {
    if (pending.current) return;
    const control = new AbortController();
    pending.current = control;
    const signal = AbortSignal.any([control.signal, AbortSignal.timeout(15000)]);
    fail('');
    setBusy(true);
    try {
      if (!action) {
        const data = await workspaces.assistants(bearer, id, signal);
        if (!control.signal.aborted) {
          setLibrary(data);
          edit(undefined);
          show(undefined);
        }
      } else if ('revision' in action) {
        const prior = await workspaces.assistantVersion(
          bearer,
          id,
          action.assistantId,
          { revision: String(action.revision - 1) },
          signal,
        );
        if (!control.signal.aborted) show(prior);
      } else {
        const saved = await workspaces.publishAssistant(
          bearer,
          id,
          draft!.assistantId,
          { version: draft!.source?.version ?? '', profile: action },
          signal,
        );
        if (!control.signal.aborted) {
          setLibrary({
            ...library!,
            assistants: [
              saved,
              ...library!.assistants.filter((a) => a.assistantId !== saved.assistantId),
            ],
          });
          edit(undefined);
          show(saved);
        }
      }
    } catch (e) {
      if (control.signal.aborted) return;
      const status = (e as { status?: number }).status;
      if (status === 401) {
        expire();
        return;
      }
      if (status === 403) {
        setLibrary(undefined);
        edit(undefined);
        show(undefined);
      }
      fail(
        status === 403
          ? 'An active plan and owner or administrator access are required.'
          : status === 409
            ? 'The version or plan limit changed. Reload to see current versions.'
            : 'Unable to confirm the result. Reload to check before retrying.',
      );
    } finally {
      if (!control.signal.aborted) {
        pending.current = null;
        setBusy(false);
      }
    }
  }
  useEffect(() => {
    void request();
    return () => {
      pending.current?.abort();
      pending.current = null;
    };
  }, [id, bearer]);
  return (
    <section className="crm assistants" aria-label="Assistant builder">
      <div className="micro">Assistant studio</div>
      <h2>Sales assistants</h2>
      {busy && (
        <p role="status" className="checking">
          Loading assistants…
        </p>
      )}
      {error && (
        <div role="alert">
          <p>{error} Reloading discards unsaved edits.</p>
          <button className="secondary" onClick={() => void request()}>
            Reload assistants
          </button>
        </div>
      )}
      {library &&
        (draft ? (
          <Editor
            draft={draft}
            busy={busy}
            cancel={() => {
              edit(undefined);
              fail('');
            }}
            save={(p) => void request(p)}
          />
        ) : (
          <>
            {!detail && (
              <div className="crm-bar">
                <p>
                  {library.assistants.length} / {library.limit} published
                </p>
                {library.assistants.length < library.limit ? (
                  <button
                    className="action"
                    onClick={() => edit({ assistantId: crypto.randomUUID() })}
                  >
                    New assistant
                  </button>
                ) : (
                  <p>Plan limit reached. You can still revise an assistant.</p>
                )}
              </div>
            )}
            {!library.assistants.length && (
              <p>Create your first assistant to define pricing, language and handoff rules.</p>
            )}
            {(detail ? [detail] : library.assistants).map((a) => {
              const p = a.profile;
              return (
                <article key={a.version}>
                  <h3>
                    {p.name} · v{a.revision}
                  </h3>
                  <p>
                    {p.service} · {p.language} · INR {inr(p.pricePaise)} · Minimum INR{' '}
                    {inr(p.minimumPaise)}
                  </p>
                  <p>
                    {p.escalation === 'clarify'
                      ? 'Clarify once, then hand off'
                      : 'Hand off immediately'}{' '}
                    when unsure.
                  </p>
                  <div className="policy">
                    {p.documents.map((doc) => (
                      <details key={doc.title}>
                        <summary>{doc.title}</summary>
                        <p>{doc.text}</p>
                      </details>
                    ))}
                    {p.faqs.map((f) => (
                      <details key={f.question}>
                        <summary>{f.question}</summary>
                        <p>{f.answer}</p>
                      </details>
                    ))}
                  </div>
                  <div className="crm-bar">
                    {(!detail || library.assistants.some((row) => row.version === a.version)) && (
                      <>
                        <PassageSearch
                          id={id}
                          bearer={bearer}
                          assistantId={a.assistantId}
                          version={a.version}
                          expire={expire}
                          reload={() => void request()}
                        />
                        <VoicePlayground
                          id={id}
                          bearer={bearer}
                          assistantId={a.assistantId}
                          version={a.version}
                          language={a.profile.language}
                          expire={expire}
                          reload={() => void request()}
                        />
                      </>
                    )}
                    {detail ? (
                      <button
                        className="secondary"
                        disabled={busy}
                        onClick={() => {
                          show(undefined);
                          fail('');
                        }}
                      >
                        Back to list
                      </button>
                    ) : (
                      <button
                        className="secondary"
                        disabled={busy}
                        onClick={() => edit({ assistantId: a.assistantId, source: a })}
                      >
                        Edit {p.name}
                      </button>
                    )}
                    {a.revision > 1 && (
                      <button className="secondary" disabled={busy} onClick={() => void request(a)}>
                        Previous version
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </>
        ))}
    </section>
  );
}
