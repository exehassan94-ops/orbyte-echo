import '../offer.css';
const title = 'Support | Orbyte Echo';
export const metadata = {
  title,
  description:
    'Troubleshoot the simulated voice demo, check service availability and review plan details.',
  openGraph: { title, siteName: 'Orbyte Echo' },
};
export default function Support() {
  return (
    <main id="content" className="echo-guide">
      <p className="offer-label">Help centre / Preview</p>
      <h1>
        Support<span>.</span>
      </h1>
      <section>
        <h2>Voice demo</h2>
        <div>
          <p>
            Choose a language and press play. If you cannot hear the conversation, check whether the
            tab is muted or follow the transcript instead.
          </p>
          <a href="/demo">Open the voice demo</a>
        </div>
      </section>
      <section>
        <h2>Connection issues</h2>
        <div>
          <p>
            Check the service status. If a dependency is unavailable, wait for recovery and retry.
            Keep credentials and session tokens out of screenshots.
          </p>
          <a href="/status">Check system status</a>
        </div>
      </section>
      <section>
        <h2>Plans and billing</h2>
        <div>
          <p>
            This preview offers self-service help. Live support and checkout are unavailable. No
            payment details are needed.
          </p>
          <a href="/pricing#faq">Read pricing questions</a>
        </div>
      </section>
    </main>
  );
}
