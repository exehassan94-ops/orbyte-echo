import { plans } from './plans';
import './offer.css';

const rows = [
  ['Published assistants', plans.map((p) => p.assistants)],
  ['Stored leads', plans.map((p) => p.leads.toLocaleString('en-IN'))],
  ['Active campaigns', plans.map((p) => p.campaigns)],
  ['Members including owner', plans.map((p) => p.members)],
  ['Calling per paid month', plans.map((p) => p.minutes + ' min')],
  ['CRM, discovery, Hinglish, calendar, email and CSV', ['Included', 'Included']],
  [
    'Advanced reports, workflows, WhatsApp, API and webhooks',
    plans.map((p) => (p.advanced ? 'Included' : '—')),
  ],
  ['Extra usage packs', ['Optional', 'Optional']],
] as const;
const questions = [
  [
    'Does the AI place real calls?',
    'The demo uses a simulated conversation. It never dials a phone number. Live calling will require contact permission and available minutes.',
  ],
  [
    'Can I hear a conversation in Hinglish?',
    'Choose Hinglish in the voice demo to follow a conversation that switches between Hindi and English.',
  ],
  [
    'How do credits work?',
    'The proposed policy uses expiring credits first. Unused monthly minutes expire at renewal. Purchased credits carry across plan changes. Usage packs add credits only. They cannot activate, extend or upgrade a plan.',
  ],
  [
    'What costs extra?',
    'Research, AI processing, messaging and phone numbers will be priced separately. Rates, taxes and spending limits will be shown before purchase.',
  ],
  [
    'How is customer privacy handled?',
    'The demo uses fictional contacts. Keep personal details and customer records out of the preview.',
  ],
  [
    'Can I cancel my subscription?',
    'Simulations end after one month with no charge. Cancellation, refund and service closure terms will be published before checkout opens.',
  ],
  [
    'Where do leads come from?',
    'Discovery is planned for approved public sources and permitted imports. Finding a listing does not give permission to call.',
  ],
  [
    'Do I need business verification?',
    'You can explore the demo without submitting documents. Verification requirements for live calling will depend on the provider.',
  ],
  [
    'Which integrations are planned?',
    'Both plans list calendar, email and CSV support. Premium also lists WhatsApp, API access and webhooks. External connections are unavailable in the preview.',
  ],
] as const;
export default function Offer({ standalone = false }: { standalone?: boolean }) {
  const Heading = standalone ? 'h1' : 'h2';
  return (
    <>
      <section id="pricing" className="echo-offer" aria-labelledby="offer-title">
        <div className="offer-intro">
          <div>
            <p className="offer-label">09 / Pricing preview</p>
            <Heading id="offer-title">
              Monthly plans<span>.</span>
            </Heading>
          </div>
          <p>
            Compare proposed limits for one workspace. Both plans renew monthly. Checkout is closed
            for real payments. Workspace owners can simulate a month under Subscription.
          </p>
        </div>
        <table aria-label="Proposed monthly plan comparison">
          <thead>
            <tr>
              <th scope="col">Per workspace</th>
              {plans.map((plan) => (
                <th key={plan.name} scope="col">
                  <span>{plan.name}</span>
                  <strong>₹{plan.price}</strong>
                  <small>/{plan.interval}</small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([title, values]) => (
              <tr key={title}>
                <th scope="row">{title}</th>
                {values.map((value, i) => (
                  <td key={plans[i]!.name}>{value}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="offer-note">
          <p>
            Premium adds team seats and advanced tools. Extra credits are separate from upgrades.
            Research, AI processing, messaging and phone numbers may cost extra.
          </p>
          <a href="/demo">
            Explore the demo <span aria-hidden="true">↗</span>
          </a>
        </div>
      </section>
      <section id="faq" className="echo-faq" aria-labelledby="faq-title">
        <div>
          <p className="offer-label">10 / FAQ</p>
          <h2 id="faq-title">
            Questions<span>?</span>
          </h2>
          <a href="/support">
            Preview support <span aria-hidden="true">↗</span>
          </a>
        </div>
        <div>
          {questions.map(([question, answer]) => (
            <details key={question}>
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>
    </>
  );
}
