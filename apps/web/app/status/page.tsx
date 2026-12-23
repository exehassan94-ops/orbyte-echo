import Status from '../status';
import Core from '../core';

export const metadata = { title: 'Orbyte Echo | System status' };
export default function Page() {
  return (
    <div className="shell">
      <header>
        <div className="wordmark">
          <svg
            width="44"
            height="36"
            viewBox="0 0 48 36"
            fill="none"
            strokeWidth="5"
            aria-hidden="true"
          >
            <path d="M29 9 23 3H12L4 11v14l8 8h11l6-6" stroke="currentColor" />
            <path d="M26 3h9l9 9v12l-9 9h-9M13 18h4m3 0h4m3 0h4m3 0h4" stroke="var(--color-lime)" />
          </svg>
          ORBYTE ECHO
        </div>
        <span className="label">
          <span aria-hidden="true">[ &nbsp; / &nbsp; ]</span> System overview
        </span>
      </header>
      <main>
        <div className="stage">
          <div className="copy">
            <div className="eyebrow">AI Sales Automation Platform</div>
            <h1 aria-label="Find. Call. Close.">
              Find.
              <br />
              Call.
              <br />
              <em>Close.</em>
            </h1>
          </div>
          <Core />
        </div>
        <Status />
      </main>
      <footer>
        A product of ORBYTE Developer Infrastructure.<span aria-hidden="true">ORBYTE / ECHO</span>
      </footer>
    </div>
  );
}
