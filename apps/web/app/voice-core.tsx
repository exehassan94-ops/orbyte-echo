'use client';
import { useId, useEffect, useRef } from 'react';
import './voice-core.css';

const paper = 'var(--color-white)';
const metal = 'var(--color-charcoal)';
const lime = 'var(--color-lime)';

// Project the circular parallels of a lathed shell, viewed slightly from above.
const ribs = Array.from({ length: 49 }, (_, i) => {
  const angle = 0.25 + i * 0.026;
  const x = (202 * Math.cos(angle)).toFixed(2);
  const y = (196 * Math.sin(angle)).toFixed(2);
  const ry = (48 * Math.cos(angle)).toFixed(2);
  return 'M-' + x + ' ' + y + 'a' + x + ' ' + ry + ' 0 0 0 ' + Number(x) * 2 + ' 0';
});
function bars(group: number) {
  return Array.from({ length: 19 }, (_, i) => {
    const n = i * 4 + group - 37;
    const peak = (offset: number, width: number) => Math.exp(-(((n - offset) / width) ** 2));
    const h = (
      2 +
      (53 * peak(-2, 4) + 25 * peak(11, 6) + 17 * peak(-15, 5) + 4) *
        (0.4 + 0.6 * Math.abs(Math.sin(n * 5.8)))
    ).toFixed(2);
    return 'M' + n * 4.75 + ' -' + h + 'V' + h;
  }).join('');
}
const wave = Array.from({ length: 4 }, (_, i) => bars(i));

export default function VoiceCore() {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  const url = (name: string) => 'url(#' + id + name + ')';
  useEffect(() => {
    const el = ref.current!;
    let visible = true;
    function update() {
      el.dataset.active = String(visible && !document.hidden);
    }
    const observer =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver(([entry]) => {
            visible = entry!.isIntersecting;
            update();
          });
    observer?.observe(el);
    document.addEventListener('visibilitychange', update);
    update();
    return () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  return (
    <div
      aria-hidden="true"
      ref={ref}
      className="voice-core"
      onPointerMove={({ currentTarget: el, clientX, clientY }) => {
        const box = el.getBoundingClientRect();
        const angle = (x: number) => Math.min(9, Math.max(-9, x * 18)) + 'deg';
        el.style.setProperty('--yaw', angle((clientX - box.left) / box.width - 0.5));
        el.style.setProperty('--pitch', angle(0.5 - (clientY - box.top) / box.height));
      }}
      onPointerLeave={({ currentTarget: el }) => {
        el.style.removeProperty('--yaw');
        el.style.removeProperty('--pitch');
      }}
    >
      <div className="voice-space">
        <svg viewBox="-300 -300 600 600" fill="none">
          <defs>
            <radialGradient id={id + 'body'} cx=".32" cy=".16" r=".85">
              <stop stopColor={paper} stopOpacity=".58" />
              <stop offset=".32" stopColor={paper} stopOpacity=".12" />
              <stop offset=".77" stopColor={metal} />
              <stop offset=".94" stopColor={paper} stopOpacity=".08" />
              <stop offset="1" stopColor={paper} stopOpacity=".55" />
            </radialGradient>
            <linearGradient id={id + 'chrome'} x1="0%" y1="30%" x2="100%" y2="60%">
              {[0.3, 0.96, 0.35, 0.15, 0.06, 0.24, 0.1, 0.3, 0.94, 0.25, 0.05].map((o, i) => (
                <stop key={i} stopColor={paper} stopOpacity={o} offset={i / 10} />
              ))}
            </linearGradient>
            <radialGradient id={id + 'pulse'}>
              <stop stopColor={lime} stopOpacity=".27" />
              <stop offset="1" stopColor={lime} stopOpacity="0" />
            </radialGradient>
            <g id={id + 'shell'}>
              <path d={ribs.join('')} stroke={url('chrome')} strokeWidth="2" />
              <path
                d={ribs.filter((_, i) => i % 10 === 0).join('')}
                stroke={metal}
                strokeWidth="5"
              />
              <path
                d={ribs.filter((_, i) => i % 10 === 1).join('')}
                stroke={url('chrome')}
                strokeWidth="1.7"
              />
              <path
                d={ribs[3]}
                stroke={paper}
                strokeDasharray=".7 3"
                opacity=".72"
                strokeWidth="4"
              />
              <path d={ribs[0]} stroke={paper} opacity=".8" strokeWidth="1.5" />
              <path
                d={ribs[9]}
                stroke={lime}
                strokeDasharray="56 186 12 6 12 180"
                strokeWidth="2"
              />
            </g>
            <g id={id + 'arc'}>
              <path d="M-292 0a292 164 0 1 0 584 0" stroke={metal} strokeWidth="13" />
              <path d="M-292 0a292 164 0 1 0 584 0" stroke={url('chrome')} strokeWidth="10" />
              <path d="M-292 0a292 164 0 1 0 584 0" stroke={metal} strokeWidth="6" />
              <path
                className="voice-current"
                d="M-292 0a292 164 0 1 0 584 0"
                stroke={lime}
                strokeWidth="3"
                strokeDasharray="88 10 3 6 3 6 3 212"
              />
              <path
                d="M-281 0a281 154 0 1 0 562 0"
                stroke={paper}
                opacity=".72"
                strokeDasharray="1 5"
                strokeWidth="3"
              />
              <path d="M-300 0a300 177 0 1 0 600 0" stroke={paper} opacity=".6" />
              <circle r="5" cy="177" stroke={metal} strokeWidth="2" fill={lime} />
            </g>
          </defs>
          <circle r="253" stroke={paper} opacity=".25" />
          <circle
            className="voice-dial"
            r="247"
            stroke={paper}
            strokeWidth="6"
            strokeDasharray="1 8"
            opacity=".6"
          />
          <circle
            className="voice-dial"
            r="253"
            stroke={paper}
            strokeWidth="2"
            strokeDasharray="66 214 8 5 8 95"
          />
          <g className="voice-axis">
            <use href={'#' + id + 'arc'} transform="rotate(180)" />
          </g>
          <g className="voice-counter">
            <ellipse rx="280" ry="117" stroke={lime} strokeWidth="1.5" />
            <ellipse rx="292" ry="126" stroke={paper} strokeWidth="1" opacity=".5" />
          </g>
          <g className="voice-body">
            <circle r="202" fill={metal} stroke={paper} />
            <circle r="202" fill={url('body')} />
            <use href={'#' + id + 'shell'} />
            <use href={'#' + id + 'shell'} transform="rotate(180)" />
            <path d="M-198-42Q0-136 198-42L198 42Q0 136-198 42Z" fill={metal} />
            <ellipse rx="201" ry="70" fill={url('pulse')} />
            <path d="M-200 0H200" stroke={lime} opacity=".45" />
            {wave.map((d, i) => (
              <path
                key={i}
                className="voice-bar"
                style={{ animationDelay: -i * 0.31 + 's' }}
                d={d}
                stroke={lime}
                strokeWidth="3.3"
                strokeLinecap="round"
              />
            ))}
          </g>
          <g className="voice-axis">
            <use href={'#' + id + 'arc'} />
          </g>
        </svg>
      </div>
    </div>
  );
}
