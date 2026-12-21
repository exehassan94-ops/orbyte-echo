import '../offer.css';
const title = 'Refunds | Orbyte Echo';
export const metadata = {
  title,
  description: 'Check payment availability and refund information for the Orbyte Echo preview.',
  openGraph: { title, siteName: 'Orbyte Echo' },
};
export default function Refund() {
  return (
    <main id="content" className="echo-guide">
      <p className="offer-label">Refund policy / Preview</p>
      <h1>
        Refunds<span>.</span>
      </h1>
      <section>
        <h2>No payments</h2>
        <p>
          Checkout is closed. This preview cannot charge your account, start a renewal or sell usage
          packs. There are no preview purchases to refund.
        </p>
      </section>
      <section>
        <h2>Before checkout</h2>
        <div>
          <p>
            Refund eligibility, request steps and processing times will be published before paid
            subscriptions become available.
          </p>
          <a href="/pricing">Compare proposed plans</a>
        </div>
      </section>
    </main>
  );
}
