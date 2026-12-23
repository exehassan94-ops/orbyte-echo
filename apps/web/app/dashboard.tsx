'use client';
import { useEffectEvent, useEffect, useRef, useState } from 'react';
import { workspaces } from '@orbyte-echo/contracts';
import Assistants from './assistants';
import Discovery from './discovery';
import Crm from './crm';
import Checkout from './checkout';
import Team from './team';
import Setup from './setup';
import ProfileEditor from './profile-editor';
import { useWorkspaceData } from './use-workspace-data';
import './dashboard.css';

type Space = Awaited<ReturnType<typeof workspaces.create>>;
const sections = [
  ['overview', 'Overview', 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z'],
  ['profile', 'Business profile', 'M4 21V4h11v17M15 10h5v11M2 21h20M8 9h3M8 13h3M8 17h3'],
  [
    'team',
    'Team settings',
    'M12 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M2 21v-2a6 5 0 0 1 12 0v2M16 5a4 4 0 0 1 0 7M17 15q5 1 5 6',
  ],
  ['assistants', 'Assistants', 'M4 7h16v13H4z M12 7V3 M8 12v2 M16 12v2 M9 17h6'],
  ['discovery', 'Discovery', 'M10 3a7 7 0 1 0 0 14a7 7 0 1 0 0-14 M15 15l6 6'],
  ['crm', 'CRM', 'M4 4h16v16H4zM4 10h16M10 10v10'],
  ['billing', 'Subscription', 'M3 5h18v14H3zM3 10h18M7 15h4'],
  ['notifications', 'Notifications', 'M4 17h16l-2-4V9a6 6 0 0 0-12 0v4zM10 20q2 3 4 0'],
] as const;
type Section = (typeof sections)[number][0];
const unavailable = 'This workspace is no longer available. Choose another workspace.';
function linkedWorkspace() {
  return location.hash.split('/')[1] ?? '';
}
function currentSection() {
  return sections.find(([key]) => location.hash.split('/')[0] === '#' + key)?.[0] ?? 'overview';
}
function Orbit() {
  return (
    <svg viewBox="0 0 300 190" aria-hidden="true" className="orbit">
      {Array.from({ length: 16 }, (_, i) => (
        <ellipse
          key={i}
          cx="150"
          cy="95"
          rx="119"
          ry="44"
          transform={'rotate(' + (i * 4 - 30) + ' 150 95)'}
          fill="none"
          stroke="currentColor"
          opacity={0.23 + i * 0.045}
        />
      ))}
      <circle cx="150" cy="95" r="7" fill="currentColor" />
    </svg>
  );
}
export default function Dashboard({
  initial,
  bearer,
  logout,
  expire,
}: {
  initial: Space[];
  bearer: string;
  logout: () => void;
  expire: (reason?: string) => void;
}) {
  const [spaces, setSpaces] = useState(initial);
  const [active, setActive] = useState(() =>
    linkedWorkspace() ? initial.find((s) => s.id === linkedWorkspace()) : initial[0],
  );
  const [setup, setSetup] = useState(!initial.length);
  const [section, setSection] = useState(currentSection);
  const [collapsed, collapse] = useState(false);
  const [mobile, menu] = useState(false);
  const [query, search] = useState('');
  const [pending, setPending] = useState(false);
  const [failure, fail] = useState(initial.length && !active ? unavailable : '');
  const state = useWorkspaceData(active?.id, bearer, expire);
  const controller = useRef<AbortController | null>(null);
  const target = useRef(linkedWorkspace());
  const destination = useRef<Section>('overview');
  const palette = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  function commands() {
    if (!palette.current?.isConnected || palette.current.open) return;
    search('');
    palette.current.showModal();
  }
  const followLink = useEffectEvent(() => {
    const id = linkedWorkspace();
    if (id && id !== active?.id) {
      void refresh(id, currentSection());
      return;
    }
    setSection(currentSection());
    menu(false);
  });
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        commands();
      }
      if (e.key === 'Escape') menu(false);
    }
    function hash() {
      followLink();
    }
    document.addEventListener('keydown', key);
    window.addEventListener('hashchange', hash);
    return () => {
      controller.current?.abort();
      document.removeEventListener('keydown', key);
      window.removeEventListener('hashchange', hash);
    };
  }, []);
  const title = sections.find(([key]) => key === section)![1];
  useEffect(() => {
    const previous = document.title;
    document.title = (setup ? 'Workspace setup' : title) + ' | Orbyte Echo';
    heading.current?.focus();
    return () => {
      document.title = previous;
    };
  }, [title, setup, pending, active]);
  function go(key: Section) {
    if (palette.current?.open) palette.current.close();
    menu(false);
    setSetup(false);
    setSection(key);
  }
  useEffect(() => {
    if (active) history.replaceState(history.state, '', '#' + section + '/' + active.id);
  }, [active, section]);
  async function refresh(id: string, page: Section = 'overview') {
    destination.current = page;
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    target.current = id;
    setPending(true);
    fail('');
    setActive(undefined);
    collapse(false);
    go(page);
    try {
      const { workspaces: list } = await workspaces.list(
        bearer,
        AbortSignal.any([request.signal, AbortSignal.timeout(15000)]),
      );
      if (request.signal.aborted) return;
      const added = list.filter((s) => !spaces.some((old) => old.id === s.id));
      const next = id ? list.find((s) => s.id === id) : added.length === 1 ? added[0] : undefined;
      setSpaces(list);
      setActive(next);
      if (!list.length) setSetup(true);
      else if (!next && !id) fail('Select a workspace to continue.');
      else if (!next) fail(unavailable);
    } catch (error) {
      if (request.signal.aborted) return;
      if (
        typeof error === 'object' &&
        error !== null &&
        'status' in error &&
        error.status === 401
      ) {
        expire();
        return;
      }
      fail('Could not verify workspace access. Check your connection.');
    } finally {
      if (!request.signal.aborted) setPending(false);
    }
  }
  function complete(space: Space | null) {
    if (!space) {
      void refresh('');
      return;
    }
    setSpaces((prev) => [...prev, space]);
    setActive(space);
    go('overview');
  }
  const choices = sections.filter(([, label]) =>
    label.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const open = !!active && !setup;
  return (
    <main className="desk" data-setup={setup} id="content" data-mini={collapsed} data-menu={mobile}>
      <header className="desk-bar">
        <strong>
          <span aria-hidden="true">◉</span> ORBYTE ECHO
        </strong>
        {!setup && (
          <button className="menu-key" aria-expanded={mobile} onClick={() => menu(!mobile)}>
            Menu
          </button>
        )}
        {open && (
          <button className="cmd" onClick={commands}>
            Commands <kbd>Ctrl K</kbd>
          </button>
        )}
        <button onClick={logout}>Sign out</button>
      </header>
      {!setup && (
        <aside aria-label="Workspace controls">
          <button
            className="fold"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => collapse(!collapsed)}
          >
            {collapsed ? '»' : '«'}
          </button>
          {spaces.length > 0 && (
            <label className="workspace-picker">
              <span>Workspace</span>
              <select
                aria-label="Workspace"
                disabled={pending || setup}
                value={active?.id ?? ''}
                onChange={(e) => void refresh(e.target.value)}
              >
                {!active && (
                  <option disabled value="">
                    Choose workspace
                  </option>
                )}
                {spaces.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {open && (
            <>
              <button
                className="add-space"
                title="Add workspace"
                onClick={() => {
                  setSetup(true);
                  menu(false);
                }}
              >
                <span aria-hidden="true">＋</span> Add workspace
              </button>
              <nav aria-label="Dashboard">
                {sections.map(([key, label, path]) => (
                  <button
                    key={key}
                    aria-label={label}
                    title={label}
                    aria-current={section === key ? 'page' : undefined}
                    onClick={() => go(key)}
                  >
                    <svg
                      aria-hidden="true"
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                    >
                      <path d={path} />
                    </svg>
                    <span>{label}</span>
                    {key === 'notifications' && state.unread > 0 && <b>{state.unread}</b>}
                  </button>
                ))}
              </nav>
            </>
          )}
        </aside>
      )}
      <div className="desk-view" key={active?.id}>
        {pending ? (
          <p role="status" className="checking">
            Checking workspace access…
          </p>
        ) : failure ? (
          <div role="alert">
            {failure}{' '}
            <button
              className="secondary"
              onClick={() => void refresh(target.current, destination.current)}
            >
              Retry
            </button>
          </div>
        ) : setup ? (
          <Setup
            bearer={bearer}
            complete={complete}
            expire={expire}
            cancel={active ? () => setSetup(false) : undefined}
          />
        ) : (
          active && (
            <>
              <div className="micro">
                {active.name} / {active.role} · Local preview
              </div>
              <h1 ref={heading} tabIndex={-1}>
                {title}
              </h1>

              {state.offline ? (
                <p role="status">Offline. Reconnecting when your network returns.</p>
              ) : state.issue ? (
                <div role="alert" className="sync-error">
                  {state.issue}{' '}
                  <button
                    className="secondary"
                    disabled={state.busy}
                    onClick={state.conflicted ? state.reload : state.refresh}
                  >
                    {state.conflicted ? 'Reload profile' : 'Retry'}
                  </button>
                </div>
              ) : !state.data ? (
                <p className="checking" role="status">
                  Loading workspace…
                </p>
              ) : null}
              {section === 'overview' && (
                <>
                  <section className="quiet">
                    <div>
                      <div className="micro">Sales activity</div>
                      <h2>No calls yet</h2>
                      <p>Calls and meeting outcomes will appear here when activity begins.</p>
                    </div>
                    <Orbit />
                  </section>
                  <section className="checklist">
                    <h2>Workspace setup</h2>
                    <button onClick={() => go('profile')}>
                      <span>01</span>Business profile{' '}
                      <small>{state.data?.profile ? 'Profile saved' : 'View details'}</small>↗
                    </button>
                    <button onClick={() => go('team')}>
                      <span>02</span>Team settings <small>View members</small>↗
                    </button>
                  </section>
                </>
              )}
              {section === 'profile' && state.data && (
                <ProfileEditor
                  name={active.name}
                  editable={['owner', 'administrator'].includes(active.role)}
                  key={state.revision}
                  value={state.data.profile ?? undefined}
                  version={state.data.profile?.version ?? ''}
                  busy={state.busy || state.offline || state.conflicted}
                  save={state.save}
                />
              )}
              {section === 'assistants' &&
                !state.offline &&
                state.data &&
                (['owner', 'administrator'].includes(active.role) ? (
                  <Assistants key={active.id} id={active.id} bearer={bearer} expire={expire} />
                ) : (
                  <p>Only owners and administrators can manage assistants.</p>
                ))}
              {section === 'discovery' &&
                !state.offline &&
                state.data &&
                (['owner', 'administrator'].includes(active.role) ? (
                  <Discovery
                    bearer={bearer}
                    id={active.id}
                    timezone={state.data.timezone ?? 'Asia/Kolkata'}
                    expire={expire}
                  />
                ) : (
                  <p>Only owners and administrators can use discovery.</p>
                ))}
              {section === 'crm' &&
                !state.offline &&
                (['owner', 'administrator'].includes(active.role) ? (
                  <Crm id={active.id} bearer={bearer} expire={expire} />
                ) : (
                  <p>Only owners and administrators can manage leads.</p>
                ))}
              {section === 'billing' &&
                (active.role !== 'owner' ? (
                  <p>Only the workspace owner can manage a subscription.</p>
                ) : (
                  !state.offline &&
                  state.data && (
                    <Checkout
                      timezone={state.data.timezone}
                      id={active.id}
                      bearer={bearer}
                      expire={expire}
                    />
                  )
                ))}
              {section === 'team' && !state.offline && (
                <Team bearer={bearer} space={active} expire={expire} notify={state.refresh} />
              )}
              {section === 'notifications' && state.data && (
                <section className="inbox">
                  <p>Latest workspace updates</p>
                  <button
                    className="secondary"
                    disabled={state.busy || state.offline}
                    onClick={state.refresh}
                  >
                    Refresh notifications
                  </button>
                  {state.notices.length ? (
                    <>
                      <div>
                        {state.unread > 0 && (
                          <button
                            className="secondary"
                            disabled={state.busy || state.offline}
                            onClick={() => state.mark('read')}
                          >
                            Mark all read
                          </button>
                        )}{' '}
                        <button
                          className="secondary"
                          disabled={state.busy || state.offline}
                          onClick={() => state.mark('clear')}
                        >
                          Clear notifications
                        </button>
                      </div>
                      <ol>
                        {state.notices.map(({ message: text, id, read }) => (
                          <li key={id}>
                            {!read && <b className="micro">New</b>}
                            <span>{text}</span>
                          </li>
                        ))}
                      </ol>
                    </>
                  ) : (
                    <h2>No notifications yet</h2>
                  )}
                </section>
              )}
            </>
          )
        )}
      </div>
      {open && (
        <dialog
          ref={palette}
          aria-label="Workspace commands"
          onClick={(e) => {
            if (e.target === e.currentTarget) palette.current?.close();
          }}
        >
          <div>
            <button className="secondary" onClick={() => palette.current?.close()}>
              Close
            </button>
            <input
              aria-label="Search commands"
              placeholder="Search commands"
              autoFocus
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            {choices.map(([key, label]) => (
              <button key={key} onClick={() => go(key)}>
                Go to {label}
              </button>
            ))}
            {!choices.length && <p>No matching commands</p>}
          </div>
        </dialog>
      )}
    </main>
  );
}
