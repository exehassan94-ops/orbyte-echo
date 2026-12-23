'use client';
import { useState, useEffect } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/dist/ScrollTrigger';
const stages = [
  [
    'Discover',
    'A restaurant owner requests a website quote and a callback. Echo records the request and its source.',
    'Callback requested',
  ],
  [
    'Research',
    'The enquiry mentions a new menu. Echo prepares a pitch for a website that takes table reservations.',
    'Menu + bookings',
  ],
  [
    'Call',
    'The owner asks for a ₹5,000 site. With a minimum of ₹8,000, Echo offers a consultation instead of a discount.',
    'Hinglish / Call',
  ],
  [
    'Follow up',
    'The owner agrees to a meeting. Echo checks the calendar and offers two open times.',
    'Tue 11:00 or 15:00',
  ],
  [
    'Convert',
    'The owner chooses 11 am. Echo records one appointment and adds a note to the pipeline.',
    'Tue 11:00 IST / Booked',
  ],
] as const;
export function Motion() {
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const media = gsap.matchMedia();
    function install() {
      media.revert();
      if (document.documentElement.hasAttribute('data-still')) return;
      media.add('(prefers-reduced-motion: no-preference)', () => {
        gsap
          .timeline()
          .from('.brand', { y: -8, opacity: 0, duration: 0.3 })
          .from(
            '.hero h1 b',
            { yPercent: 105, stagger: 0.09, duration: 0.65, ease: 'power3.out' },
            0.05,
          )
          .from('.hero .actions', { opacity: 0, y: 10, duration: 0.3 }, 0.66);
        gsap.to('.hero', {
          '--progress': 1,
          scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true },
        });
        gsap.from('.intro h2', {
          opacity: 0.4,
          y: 48,
          scrollTrigger: { trigger: '.intro', start: 'top 90%', end: 'center 65%', scrub: true },
        });
        gsap.from('.huge span', {
          yPercent: 105,
          stagger: 0.045,
          scrollTrigger: { trigger: '.huge', start: 'top 98%', once: true },
        });
      });
    }
    install();
    const observer = new MutationObserver(install);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-still'],
    });
    return () => {
      observer.disconnect();
      media.revert();
    };
  }, []);
  return null;
}
function Signal({ step }: { step: number }) {
  return (
    <svg
      aria-hidden="true"
      className="signal"
      viewBox="0 0 360 260"
      stroke="currentColor"
      fill="none"
    >
      {Array.from({ length: 27 }, (_, i) => {
        const x = 24 + i * 12;
        // Round SVG coordinates before serialization because Math.sin varies across runtimes.
        switch (step) {
          case 0: {
            const y = (130 + 100 * Math.sin(i * 4)).toFixed(2);
            return (
              <g key={i}>
                <path opacity=".36" d={`M180 130L${x} ${y}`} />
                <circle cx={x} cy={y} r={(i % 4) + 2} />
              </g>
            );
          }
          case 1:
            return (
              <ellipse
                key={i}
                rx={100 - i * 3}
                ry={104 - i * 3}
                cx={(180 + Math.sin(i * 0.26) * 28).toFixed(2)}
                cy={130}
              />
            );
          case 2: {
            const height = 6 + Math.sin(i * 1.9) ** 2 * Math.sin((i / 26) * Math.PI) * 95;
            return (
              <path
                key={i}
                strokeWidth="6"
                d={`M${x} ${(130 - height).toFixed(2)}v${(height * 2).toFixed(2)}`}
              />
            );
          }
          case 3:
            return (
              <rect
                key={i}
                x={32 + (i % 7) * 43}
                y={45 + Math.floor(i / 7) * 44}
                width="36"
                height="36"
                fill={[11, 15].includes(i) ? 'currentColor' : 'none'}
              />
            );
          default:
            return <circle key={i} opacity=".65" r={56 + i * 2.5} cx="180" cy="130" />;
        }
      })}
      {step === 4 && <path strokeWidth="7" d="M149 132l22 22 43-49" />}
    </svg>
  );
}
export function Story() {
  const [current, set] = useState(0);
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const media = gsap.matchMedia();
    function install() {
      media.revert();
      if (document.documentElement.hasAttribute('data-still')) return;
      media.add(
        '(min-width: 961px) and (min-height: 600px) and (prefers-reduced-motion: no-preference) and (pointer: fine)',
        () => {
          const tween = gsap.to('.rail', {
            xPercent: -80,
            ease: 'none',
            scrollTrigger: {
              trigger: '#how',
              pin: true,
              start: 'top top',
              end: () => '+=' + window.innerWidth * 3,
              scrub: true,
              invalidateOnRefresh: true,
              onUpdate: (self) => set(Math.round(self.progress * 4)),
            },
          });
          return () => {
            tween.scrollTrigger?.kill();
            tween.revert();
          };
        },
      );
    }
    install();
    const observer = new MutationObserver(install);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-still'],
    });
    return () => {
      observer.disconnect();
      media.revert();
    };
  }, []);
  function jump(index: number) {
    const pin = ScrollTrigger.getAll().find((t) => t.trigger?.id === 'how');
    if (pin) window.scrollTo(0, pin.start + ((pin.end - pin.start) * index) / 4);
    else document.getElementById('step-' + index)?.scrollIntoView();
    set(index);
  }
  return (
    <section id="how" aria-label="How it works">
      <div className="story-controls">
        <span className="micro">02 / How it works · Demo</span>
        <div>
          {stages.map(([name], i) => (
            <button
              key={name}
              aria-label={'0' + (i + 1) + ' Show ' + name}
              aria-current={current === i ? 'step' : undefined}
              onClick={() => jump(i)}
            >
              0{i + 1}
            </button>
          ))}
        </div>
      </div>
      <div className="rail">
        {stages.map(([name, text, label], i) => (
          <article id={'step-' + i} key={name}>
            <div>
              <span className="num">0{i + 1}</span>
              <h2>{name}</h2>
              <p>{text}</p>
            </div>
            <figure>
              <Signal step={i} />
              <figcaption className="micro">{label}</figcaption>
            </figure>
          </article>
        ))}
      </div>
    </section>
  );
}
const industries = [
  ['Freelancers', 'Turn a portfolio enquiry into a project call.'],
  ['Digital agencies', 'Qualify a website brief before a discovery meeting.'],
  ['Real estate', 'Schedule an apartment tour after a requested callback.'],
  ['Education', 'Arrange a course consultation with an interested learner.'],
  ['Local businesses', 'Confirm a table reservation request.'],
  ['Startups', 'Match an inbound product enquiry with a demo slot.'],
  ['Service providers', 'Follow up on a repair estimate with permission.'],
] as const;
const views = [
  ['Lead discovery', 'Source', 'Website enquiry'],
  ['AI assistant', 'Negotiation floor', '₹8,000'],
  ['Call monitor', 'Language', 'Hinglish'],
  ['CRM pipeline', 'Stage', 'Consultation'],
  ['Campaigns', 'Automated follow-up', 'Permission required'],
  ['Analytics', 'Revenue', 'No sale recorded'],
  ['Appointments', 'Meeting', 'Tuesday · 11:00 IST'],
] as const;
export function Showcase() {
  const [industry, pick] = useState(0);
  const [view, select] = useState(0);
  return (
    <section id="features" className="show">
      <span className="micro">04 / Features · Planned workflows</span>
      <h2>Inside Echo.</h2>
      <div className="exhibit">
        <div>
          {views.map(([label], i) => (
            <button key={label} aria-pressed={view === i} onClick={() => select(i)}>
              {label}
              <span aria-hidden="true">↗</span>
            </button>
          ))}
        </div>
        <div className="preview" aria-live="polite" key={view}>
          <div className="micro">Simulated preview / Cedar Café</div>
          <Signal step={view % 5} />
          <span>{views[view]![1]}</span>
          <strong>{views[view]![2]}</strong>
        </div>
      </div>
      <div id="examples">
        <span className="micro">05 / Example use cases</span>
        <div>
          {industries.map(([label], i) => (
            <button key={label} aria-pressed={industry === i} onClick={() => pick(i)}>
              {label}
            </button>
          ))}
        </div>
        <p key={industry} aria-live="polite">
          {industries[industry]![1]}
        </p>
      </div>
    </section>
  );
}
