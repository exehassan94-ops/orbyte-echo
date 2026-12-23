'use client';
import { useEffect, useRef, useState } from 'react';
import { developer } from './profile';
const links = [
  ['Product', '/#product'],
  ['How it works', '/#how'],
  ['Features', '/#features'],
  ['Pricing', '/pricing'],
  ['Docs', '/documentation'],
] as const;
export function Arrow() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <path d="M3 17 17 3M4 3h13v13" />
    </svg>
  );
}
export function Navigation() {
  const [open, setOpen] = useState(false);
  const [still, setStill] = useState(false);
  const menu = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (open && e.key === 'Escape') {
        setOpen(false);
        menu.current?.focus();
      }
    }
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [open]);
  function toggle() {
    document.documentElement.toggleAttribute('data-still', !still);
    setStill(!still);
  }
  return (
    <>
      <a className="skip" href="#content">
        Skip to content
      </a>
      <header
        className="mast"
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
        }}
      >
        <a href="/" className="brand">
          <svg
            width="39"
            height="36"
            viewBox="0 0 42 38"
            fill="none"
            stroke="var(--color-lime)"
            strokeWidth="4.5"
            aria-hidden="true"
          >
            <ellipse cx="21" cy="19" rx="18" ry="10" transform="rotate(-40 21 19)" />
            <ellipse cx="21" cy="19" rx="18" ry="10" transform="rotate(40 21 19)" />
          </svg>
          ORBYTE ECHO
        </a>
        <button
          className="hamb"
          type="button"
          aria-expanded={open}
          aria-controls="links"
          ref={menu}
          onClick={() => setOpen(!open)}
        >
          Menu <span aria-hidden="true">{open ? '−' : '+'}</span>
        </button>
        <nav id="links" data-open={open} aria-label="Main">
          {links.map(([label, url]) => (
            <a key={url} href={url} onClick={() => setOpen(false)}>
              {label}
            </a>
          ))}
          <a className="mobile-login" href="/login">
            Log in
          </a>
        </nav>
        <div className="tools">
          <button
            className="pause"
            aria-label={still ? 'Resume motion' : 'Pause motion'}
            onClick={toggle}
          >
            {still ? '▶' : 'Ⅱ'}
          </button>
          <a className="login" href="/login">
            Log in
          </a>
          <a href="/start" className="action">
            Get started <Arrow />
          </a>
        </div>
      </header>
    </>
  );
}
export function Footer() {
  return (
    <footer className="tail">
      <div className="tail-row">
        <span>A product of ORBYTE Developer Infrastructure.</span>
        <a href="#top">Back to top ↑</a>
      </div>
      <nav aria-label="Footer">
        {[
          [
            'Product',
            'Features',
            '/#features',
            'Examples',
            '/#examples',
            'Voice demo',
            '/demo',
            'Pricing',
            '/pricing',
          ],
          [
            'Resources',
            'Documentation',
            '/documentation',
            'System status',
            '/status',
            'Support',
            '/support',
          ],
          ['Policies', 'Privacy', '/privacy', 'Terms', '/terms', 'Refunds', '/refund'],
        ].map(([group, ...items]) => (
          <div key={group}>
            <b>{group}</b>
            {items.map((v, i) =>
              i % 2 ? null : (
                <a key={v} href={items[i + 1]}>
                  {v}
                </a>
              ),
            )}
          </div>
        ))}
      </nav>
      <div className="huge" aria-hidden="true">
        {Array.from('ORBYTE ECHO', (char, i) => (
          <span key={i}>{char}</span>
        ))}
      </div>
      <div className="tail-row">
        © {new Date().getFullYear()} ORBYTE <span>{developer.location} / Find. Call. Close.</span>
      </div>
    </footer>
  );
}
