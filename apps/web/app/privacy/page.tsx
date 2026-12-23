import '../offer.css';
const title = 'Privacy | Orbyte Echo';
export const metadata = {
  title,
  description:
    'How the Orbyte Echo development preview uses fictional examples and handles test data.',
  openGraph: { title, siteName: 'Orbyte Echo' },
};
export default function Privacy() {
  return (
    <main id="content" className="echo-guide">
      <p className="offer-label">Privacy notice / Preview</p>
      <h1>
        Privacy<span>.</span>
      </h1>
      <section>
        <h2>Public demo</h2>
        <p>
          Our examples use fictional contacts and simulated conversations. You can explore the demo
          without sharing a customer list or placing a call.
        </p>
      </section>
      <section>
        <h2>Development data</h2>
        <p>
          Use synthetic data only. The development API stores test account emails, password hashes
          and workspace memberships. Simulated delivery saves verification, reset and invitation
          links locally. Treat these links as private.
        </p>
      </section>
      <section>
        <h2>Before launch</h2>
        <div>
          <p>
            This notice covers the preview. Retention periods, data request procedures and contact
            details will be published before live customer use.
          </p>
          <a href="/terms">Read preview terms</a>
        </div>
      </section>
    </main>
  );
}
