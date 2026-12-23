'use client';
import { useEffect, useRef, useState } from 'react';
import './demo.css';

const scripts = {
  English: [
    'Hi, this is Echo, an AI assistant. You requested a callback about your restaurant website.',
    'Yes. Could you build it for ₹5,000?',
    'Our websites start at ₹8,000. Would you like to discuss the menu and booking options?',
    'Sure. Could we talk tomorrow at four?',
    'Tomorrow at four is available. Shall I book it?',
    'Yes, please.',
    'Your consultation is booked for tomorrow at four.',
  ],
  Hindi: [
    'नमस्ते, मैं एक एआई सहायक हूँ। आपने अपने रेस्तराँ की वेबसाइट के बारे में बात करने को कहा था।',
    'हाँ। क्या वेबसाइट ₹5,000 में बन सकती है?',
    'हमारी शुरुआती कीमत ₹8,000 है। क्या आप मेन्यू और बुकिंग के विकल्पों पर बात करना चाहेंगे?',
    'जी। क्या कल चार बजे बात हो सकती है?',
    'कल चार बजे का समय खाली है। क्या मैं तय कर दूँ?',
    'हाँ, धन्यवाद।',
    'कल चार बजे आपकी मुलाकात तय हो गई है।',
  ],
  Hinglish: [
    'नमस्ते, मैं Echo, एक AI assistant हूँ। आपने restaurant website के लिए callback माँगा था।',
    'हाँ। क्या ₹5,000 में website बन सकती है?',
    'हमारी pricing ₹8,000 से शुरू होती है। Menu और booking options discuss करें?',
    'Sure, कल चार बजे बात करें?',
    'कल चार बजे slot available है। Book कर दूँ?',
    'हाँ, please.',
    'आपकी consultation कल चार बजे के लिए booked है।',
  ],
};
type Language = keyof typeof scripts;
const languages = Object.keys(scripts) as Language[];
type Phase = 'ready' | 'playing' | 'paused' | 'complete';
const captionsMs = 5000;
const watchdogMs = 18000;

function playback(
  language: Language,
  line: (index: number) => void,
  captions: () => void,
  finish: () => void,
) {
  const synth = window.speechSynthesis;
  const lang = language === 'English' ? 'en' : 'hi';
  let voice = synth
    ?.getVoices()
    .find((v) => v.localService && v.lang.toLowerCase().split(/[-_]/)[0] === lang);
  let index = 0;
  let active: SpeechSynthesisUtterance | undefined;
  let timer: number;
  let delay: number;
  let start: number;
  let paused = false;
  function advance() {
    active = undefined;
    window.clearTimeout(timer);
    index++;
    if (index === scripts[language].length) finish();
    else playLine();
  }
  function fallback() {
    window.clearTimeout(timer);
    if (active) {
      active = undefined;
      synth.cancel();
    }
    voice = undefined;
    captions();
    delay = captionsMs;
    schedule();
  }
  function schedule() {
    if (paused) return;
    start = Date.now();
    timer = window.setTimeout(active ? fallback : advance, delay);
  }
  function playLine() {
    line(index);
    if (!voice) return fallback();
    try {
      const utterance = new SpeechSynthesisUtterance(scripts[language][index]);
      active = utterance;
      utterance.voice = voice;
      utterance.lang = voice.lang;
      utterance.pitch = index % 2 === 0 ? 1.04 : 0.88;
      utterance.onend = () => {
        if (active === utterance) advance();
      };
      utterance.onerror = () => {
        if (active === utterance) fallback();
      };
      delay = watchdogMs;
      schedule();
      synth.speak(utterance);
    } catch {
      fallback();
    }
  }
  playLine();
  return {
    pause() {
      paused = true;
      window.clearTimeout(timer);
      delay = Math.max(0, delay - (Date.now() - start));
      if (active) synth.pause();
    },
    resume() {
      paused = false;
      schedule();
      if (active) synth.resume();
    },
    stop() {
      window.clearTimeout(timer);
      if (active) {
        active = undefined;
        synth.cancel();
        if (paused) synth.resume();
      }
    },
  };
}

const bars = Array.from({ length: 125 }, (_, i) => {
  const x = i / 124;
  const height =
    4 +
    Math.round(
      92 *
        Math.sin(Math.PI * x) ** 0.8 *
        (0.14 + 0.86 * Math.cos(x * 14) ** 2) *
        (0.38 + 0.62 * Math.cos(i * 1.32) ** 2),
    );
  return <i key={i} style={{ height: height + '%', animationDelay: -(i % 17) * 60 + 'ms' }} />;
});
export default function DemoPlayer({ standalone = false }: { standalone?: boolean }) {
  const [language, setLanguage] = useState<Language>('English');
  const [phase, setPhase] = useState<Phase>('ready');
  const [silent, setSilent] = useState(false);
  const [index, setIndex] = useState(0);
  const player = useRef<ReturnType<typeof playback> | null>(null);
  useEffect(() => () => player.current?.stop(), []);
  const Heading = standalone ? 'h1' : 'h2';
  const playing = phase === 'playing';
  const lines = scripts[language];
  function start() {
    player.current?.stop();
    setPhase('playing');
    setSilent(false);
    player.current = playback(
      language,
      setIndex,
      () => setSilent(true),
      () => setPhase('complete'),
    );
  }
  function toggle() {
    if (playing) {
      player.current!.pause();
      setPhase('paused');
    } else if (phase === 'paused') {
      player.current!.resume();
      setPhase('playing');
    } else start();
  }
  const status = {
    ready: 'Ready',
    playing: index % 2 === 0 ? 'Speaking' : 'Listening',
    paused: 'Paused',
    complete: 'Complete',
  }[phase];
  const action = { ready: 'Play', playing: 'Pause', paused: 'Resume', complete: 'Replay' }[phase];
  return (
    <section id="demo" aria-labelledby="demo-title" className="echo-demo" data-phase={phase}>
      <header>
        <p>
          Simulated conversation <span aria-hidden="true"> / </span> Restaurant callback
        </p>
        <Heading id="demo-title">
          Hear Echo <em>in action.</em>
        </Heading>
      </header>
      <div className="demo-track">
        <div role="group" aria-label="Demo language" className="demo-languages">
          {languages.map((item) => (
            <button
              key={item}
              aria-pressed={item === language}
              onClick={() => {
                if (language === item) return;
                player.current?.stop();
                setPhase('ready');
                setLanguage(item);
                setIndex(0);
                setSilent(false);
              }}
            >
              {item}
            </button>
          ))}
        </div>
        <span className="demo-state">
          Echo <strong>{status}</strong>
        </span>
      </div>
      <div className="demo-wave" aria-hidden="true">
        {bars}
      </div>
      <div className="demo-track">
        <div className="demo-buttons">
          <button onClick={toggle}>
            <svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18" fill="currentColor">
              <path d={playing ? 'M4 3H8V17H4ZM12 3H16V17H12Z' : 'M4 2L18 10L4 18Z'} />
            </svg>
            {action} demo
          </button>
          <button aria-label="Restart demo" title="Restart demo" onClick={start}>
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              width="20"
              height="20"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M3 4v6h6M3 10a9 9 0 1 1 1.5 7" />
            </svg>
          </button>
        </div>
        <span className="demo-mode" role="status">
          {silent
            ? 'Transcript only · No local voice available'
            : 'On-device audio where supported'}
        </span>
      </div>
      <div className="demo-caption" aria-live="polite" aria-atomic="true">
        <span>
          {index % 2 === 0 ? 'Echo' : 'Restaurant owner'}{' '}
          <small>
            0{index + 1} / 0{lines.length}
          </small>
        </span>
        <p key={index} lang={language === 'English' ? 'en-IN' : 'hi-IN'}>
          {lines[index]}
        </p>
      </div>
      <details>
        <summary>Full transcript</summary>
        <ol>
          {lines.map((text, i) => (
            <li key={text}>
              <b>{i % 2 === 0 ? 'Echo' : 'Owner'}</b>
              <span lang={language === 'English' ? 'en-IN' : 'hi-IN'}>{text}</span>
            </li>
          ))}
        </ol>
      </details>
    </section>
  );
}
