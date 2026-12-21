import '../offer.css';
const title = 'Terms | Orbyte Echo';
export const metadata = {
  title,
  description:
    'Review permitted use, simulated features and pricing conditions for the Orbyte Echo preview.',
  openGraph: { title, siteName: 'Orbyte Echo' },
};
export default function Terms() {
  return (
    <main id="content" className="echo-guide">
      <p className="offer-label">Terms of use / Preview</p>
      <h1>
        Terms<span>.</span>
      </h1>
      <section>
        <h2>Permitted use</h2>
        <p>
          Use this preview to evaluate Orbyte Echo with fictional examples. Do not submit customer
          information, access another team’s records or attempt real outreach.
        </p>
      </section>
      <section>
        <h2>Simulated features</h2>
        <p>
          Calls, messages and sales outcomes shown in the demo are examples. The preview does not
          contact prospects or guarantee appointments.
        </p>
      </section>
      <section>
        <h2>Subscriptions</h2>
        <div>
          <p>
            Plan comparisons describe proposed launch allowances. Browsing the preview creates no
            paid subscription. Final pricing conditions, taxes and service closure terms will be
            available before checkout opens.
          </p>
          <a href="/refund">Review refund information</a>
        </div>
      </section>
    </main>
  );
}
