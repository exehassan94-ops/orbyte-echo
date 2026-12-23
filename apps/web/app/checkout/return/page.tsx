import '../../access.css';
export const metadata = {
  title: 'Payment verification | Orbyte Echo',
  robots: { index: false, follow: false },
  referrer: 'no-referrer' as const,
};
export default function PaymentReturn() {
  return (
    <main className="access">
      <section aria-labelledby="payment-title">
        <p className="access-tag">Razorpay test mode</p>
        <h1 id="payment-title">Verification pending</h1>
        <p>
          Sign in as the owner and select the workspace you used for checkout. Choose Verify payment
          in Subscription to check with Razorpay.
        </p>
        <p>Do not pay again while verification is pending.</p>
        <a className="action" href="/login#billing">
          Sign in to verify
        </a>
      </section>
    </main>
  );
}
