'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { auth, workspaces } from '@orbyte-echo/contracts';
import './access.css';
import Dashboard from './dashboard';

const titles = {
  register: 'Create account',
  verify: 'Verify email',
  login: 'Sign in',
  forgot: 'Request reset',
  reset: 'Save password',
  account: 'Workspaces',
};
type Step = keyof typeof titles;
type Spaces = Awaited<ReturnType<typeof workspaces.list>>['workspaces'];

export default function Access({ initial }: { initial: 'register' | 'login' }) {
  const [step, setStep] = useState<Step>(initial);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [spaces, setSpaces] = useState<Spaces | null>(null);
  const session = useRef('');
  const [bearer, setBearer] = useState('');
  const request = useRef<AbortController | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    setReady(true);
    return () => {
      request.current?.abort();
      session.current = '';
    };
  }, []);
  function show(next: Step, notice = '') {
    setMessage(notice);
    setError('');
    setStep(next);
    heading.current?.focus();
  }
  async function run(task: (signal: AbortSignal) => Promise<void>) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]);
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await task(signal);
    } catch {
      setError('Request failed. Check your details and connection, then retry.');
    } finally {
      request.current = null;
      setBusy(false);
    }
  }
  async function list(signal: AbortSignal) {
    try {
      const result = await workspaces.list(session.current, signal);
      setBearer(session.current);
      setSpaces(result.workspaces);
    } catch (reason) {
      if (
        typeof reason !== 'object' ||
        reason === null ||
        !('status' in reason) ||
        reason.status !== 401
      )
        throw reason;
      expire();
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = data.get('email') as string;
    const password = data.get('password') as string;
    const token = data.get('token') as string;
    const otp = data.get('otp') as string;
    void run(async (signal) => {
      switch (step) {
        case 'login': {
          session.current = (
            await auth.sessions({ email, password, ...(otp ? { otp } : {}) }, signal)
          ).accessToken;
          form.reset();
          show('account');
          await list(signal);
          break;
        }
        case 'register':
          await auth.register({ email, password }, signal);
          show('verify');
          break;
        case 'verify':
          await auth.verify({ token, password }, signal);
          show('login', 'Email verified. Sign in to continue.');
          break;
        case 'forgot':
          await auth.forgot({ email }, signal);
          show('reset');
          break;
        case 'reset':
          await auth.reset({ token, password }, signal);
          show('login', 'Password updated. Sign in again.');
          break;
      }
    });
  }
  function expire(reason = 'Session expired. Sign in again.') {
    session.current = '';
    setBearer('');
    setSpaces(null);
    show('login', reason);
  }
  function logout() {
    history.replaceState(history.state, '', location.pathname);
    setBearer('');
    void run(async (signal) => {
      const token = session.current;
      session.current = '';
      setSpaces(null);
      show('login');
      try {
        await auth.logout(token, signal);
        setMessage('Signed out.');
      } catch {
        setError('Signed out locally. Your server session may still be active.');
      }
    });
  }
  const login = step === 'login';
  if (step === 'account' && spaces !== null && bearer && !busy)
    return <Dashboard initial={spaces} bearer={bearer} expire={expire} logout={logout} />;
  const recovery = step === 'reset';
  const link = recovery || step === 'verify';
  return (
    <main id="content" className="access">
      <section aria-labelledby="access-title">
        <p className="access-tag">Orbyte Echo / Local preview</p>
        <h1 id="access-title" ref={heading} tabIndex={-1}>
          {titles[step]}
        </h1>
        <div role="status">{message}</div>
        {error && <p role="alert">{error}</p>}
        {step === 'account' ? (
          <>
            {busy ? (
              <p role="status">Loading workspaces…</p>
            ) : (
              <button className="action" type="button" onClick={() => void run(list)}>
                Retry
              </button>
            )}
            <button disabled={busy} type="button" className="action" onClick={logout}>
              Sign out
            </button>
          </>
        ) : (
          <>
            <p>
              Use synthetic accounts only.{' '}
              {link
                ? 'Find your token on the API host in the local .orbyte-echo/mail folder.'
                : 'Messages stay on the local API host.'}
            </p>
            <form method="post" key={step} onSubmit={submit}>
              <fieldset disabled={!ready || busy}>
                {link ? (
                  <label>
                    {recovery ? 'Reset' : 'Verification'} token
                    <input
                      name="token"
                      required
                      autoComplete="off"
                      pattern="(?:[A-Za-z0-9_]|-){43}"
                      type="password"
                    />
                  </label>
                ) : (
                  <label>
                    Email
                    <input
                      name="email"
                      required
                      maxLength={254}
                      autoComplete="username"
                      type="email"
                    />
                  </label>
                )}
                {step !== 'forgot' && (
                  <>
                    <label>
                      {recovery ? 'New password' : 'Password'}
                      <input
                        name="password"
                        type="password"
                        autoComplete={
                          login || step === 'verify' ? 'current-password' : 'new-password'
                        }
                        required
                        minLength={15}
                        maxLength={128}
                        aria-describedby="access-help"
                      />
                    </label>
                    <small id="access-help">
                      {step === 'verify'
                        ? 'Enter the password used at registration.'
                        : 'Use 15–128 characters.'}
                    </small>
                  </>
                )}
                {login && (
                  <label>
                    Authenticator code (optional)
                    <input
                      name="otp"
                      autoComplete="one-time-code"
                      inputMode="numeric"
                      pattern="[0-9]{6}"
                      placeholder="6 digits for privileged accounts"
                    />
                  </label>
                )}
                <button type="submit" className="action">
                  {busy ? 'Please wait…' : titles[step]}
                </button>
              </fieldset>
            </form>
            <div className="access-links">
              {login ? (
                <>
                  <a href="/start">Create account</a>
                  <button disabled={busy} onClick={() => show('forgot')}>
                    Forgot password?
                  </button>
                </>
              ) : (
                <button disabled={busy} onClick={() => show('login')}>
                  Back to sign in
                </button>
              )}
              {(login || step === 'register') && (
                <button disabled={busy} onClick={() => show('verify')}>
                  I have a verification token
                </button>
              )}
              {(login || step === 'forgot') && (
                <button disabled={busy} onClick={() => show('reset')}>
                  I have a reset token
                </button>
              )}
            </div>
          </>
        )}
      </section>
    </main>
  );
}
