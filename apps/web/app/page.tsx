import { Arrow } from './frame';
import VoiceCore from './voice-core';
import DemoPlayer from './demo-player';
import Offer from './offer';
import { Story, Showcase, Motion } from './story';
import { plans } from './plans';
import './home.css';
export default function Home() {
  return (
    <main id="content">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'SoftwareApplication',
            name: 'Orbyte Echo',
            applicationCategory: 'BusinessApplication',
            operatingSystem: 'Web',
            publisher: { '@type': 'Organization', name: 'ORBYTE' },
            offers: plans.map((p) => ({
              '@type': 'Offer',
              name: p.name,
              price: p.price,
              priceCurrency: 'INR',
              availability: 'https://schema.org/OutOfStock',
            })),
          }),
        }}
      />
      <Motion />
      <section className="hero">
        <div className="gridlines" aria-hidden="true" />
        <div className="orb">
          <VoiceCore />
        </div>
        <div className="hero-copy">
          <div className="micro kicker">
            <span aria-hidden="true">✳</span> AI Sales Automation Platform
          </div>
          <h1 aria-label="Find. Call. Close.">
            {['Find.', 'Call.', 'Close.'].map((word) => (
              <span key={word}>
                <b>{word}</b>
              </span>
            ))}
          </h1>
          <p>
            One AI sales assistant for prospect research, multilingual calls and meeting bookings.
          </p>
          <div className="actions">
            <a className="action" href="/start">
              Get started <Arrow />
            </a>
            <a className="listen" href="#demo">
              <svg
                aria-hidden="true"
                width="22"
                height="22"
                viewBox="0 0 22 22"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M2 8v6m4-9v12M10 1v20m4-15v10m4-8v6" />
              </svg>
              Try voice demo
            </a>
          </div>
        </div>
        <div className="readout" aria-hidden="true">
          <span>FIG. 01</span>VOICE CORE
        </div>
        <div className="hero-end">
          <a href="#product">
            <span>↓</span> Scroll to explore
          </a>
          <div aria-hidden="true" className="ruler" />
          <span>EN &nbsp; / &nbsp; HI &nbsp; / &nbsp; HINGLISH</span>
        </div>
      </section>
      <section id="product" className="intro">
        <div className="micro">01 / Product preview</div>
        <h2>
          From a first hello to a confirmed meeting. <em>In your customer’s language.</em>
        </h2>
        <p>
          Follow a fictional restaurant’s request for a website. See where Echo would research, call
          with permission and hand the conversation back to you.
        </p>
      </section>
      <Story />
      <DemoPlayer />
      <Showcase />
      <Offer />
      <section className="outro">
        <div className="orb">
          <VoiceCore />
        </div>
        <div>
          <p className="micro">Orbyte Echo / Preview</p>
          <h2>
            Your next
            <br />
            client
            <br />
            <em>awaits.</em>
          </h2>
          <a href="/demo" className="action">
            Try the demo <Arrow />
          </a>
        </div>
      </section>
    </main>
  );
}
