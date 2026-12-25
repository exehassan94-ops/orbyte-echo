import { useEffect, useRef, useState } from 'react';
import { workspaces } from '@orbyte-echo/contracts';
import {
  answered,
  begin,
  turn,
  type Event,
  type Profile,
  type Session,
  type Step,
} from './conversation';

type Language = Profile['language'];
type Mic = 'off' | 'asking' | 'on' | 'blocked' | 'missing' | 'lost';
type Speech = 'idle' | 'speaking' | 'done' | 'interrupted' | 'captions';
type Result = Awaited<ReturnType<typeof workspaces.retrieve>>;
type Props = {
  id: string;
  bearer: string;
  assistantId: string;
  version: string;
  profile: Profile;
  expire: () => void;
  reload: () => void;
};

// Scripted stand-in for a speech provider. It never analyses audio and nothing is recorded or sent.
const demoTranscript: Record<Language, string[]> = {
  English: ['What', 'What are your', 'What are your opening', 'What are your opening hours'],
  Hindi: ['आपके', 'आपके खुलने', 'आपके खुलने का', 'आपके खुलने का समय क्या है'],
  Hinglish: ['Aapka', 'Aapka opening', 'Aapka opening time', 'Aapka opening time kya hai'],
};
const speechTag: Record<Language, string> = {
  English: 'en-IN',
  Hindi: 'hi-IN',
  Hinglish: 'en-IN',
};
const timeZone = 'Asia/Kolkata';
const micText: Record<Mic, string> = {
  off: 'Microphone off.',
  asking: 'Requesting microphone permission…',
  on: 'Listening. Demo transcript only.',
  blocked: 'Microphone blocked. Type your message instead.',
  missing: 'No microphone available. Type your message instead.',
  lost: 'Microphone disconnected. Type your message instead.',
};
const speechText: Record<Speech, string> = {
  idle: '',
  speaking: 'Speaking.',
  done: 'Reply finished.',
  interrupted: 'Interrupted.',
  captions: 'Captions only. Speech is unavailable.',
};
const eventText: Record<Event, string> = {
  'opt-out': 'Opt-out recorded for this synthetic contact. No further outreach.',
  handoff: 'Referred to a person.',
  booked: 'Demo booking confirmed. Nothing was added to a calendar.',
};
const stageText = {
  introduction: 'Introduction',
  qualification: 'Qualification',
  offer: 'Offer',
  scheduling: 'Scheduling',
  handoff: 'Handoff',
  'opt-out': 'Opt-out',
  end: 'End',
};
const outcomeText = {
  'in-progress': 'In progress',
  'opt-out': 'Opt-out',
  handoff: 'Handed to a person',
  declined: 'Declined',
  booked: 'Demo booking',
  ended: 'Ended',
};
const closedStages = ['opt-out', 'end', 'handoff'];

export default function VoicePlayground({
  id,
  bearer,
  assistantId,
  version,
  profile,
  expire,
  reload,
}: Props) {
  const { language } = profile;
  const [message, setMessage] = useState('');
  const [session, setSession] = useState<Session>();
  const [log, setLog] = useState<{ who: string; text: string }[]>([]);
  const [notes, setNotes] = useState<string[]>([]);
  const [mic, setMic] = useState<Mic>('off');
  const [speech, setSpeech] = useState<Speech>('idle');
  const [result, setResult] = useState<Result>();
  const [error, fail] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const speaker = useRef<object>(undefined);
  const stream = useRef<MediaStream>(undefined);
  const recorder = useRef<MediaRecorder>(undefined);
  const mounted = useRef(true);
  const stopMic = useRef<(next: Mic) => void>(() => undefined);

  function release(next: Mic) {
    if (recorder.current) {
      recorder.current.ondataavailable = null;
      if (recorder.current.state !== 'inactive') recorder.current.stop();
    }
    recorder.current = undefined;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = undefined;
    if (mounted.current) setMic(next);
  }
  stopMic.current = release;
  // Late audio events belong to a dropped utterance and must never change the visible state.
  function silence() {
    speaker.current = undefined;
    window.speechSynthesis?.cancel();
  }
  function cut() {
    const active = busy || speaker.current !== undefined;
    pending.current?.abort();
    pending.current = null;
    setBusy(false);
    silence();
    if (active) setSpeech('interrupted');
  }
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      pending.current?.abort();
      stopMic.current('off');
      speaker.current = undefined;
      window.speechSynthesis?.cancel();
    };
  }, []);

  async function listen() {
    cut();
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMic('missing');
      return;
    }
    setMic('asking');
    let granted: MediaStream;
    try {
      granted = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      if (!mounted.current) return;
      const name = (e as { name?: string }).name;
      setMic(name === 'NotAllowedError' || name === 'SecurityError' ? 'blocked' : 'missing');
      return;
    }
    if (!mounted.current) {
      granted.getTracks().forEach((track) => track.stop());
      return;
    }
    stream.current = granted;
    let chunks = 0;
    try {
      const live = new MediaRecorder(granted);
      recorder.current = live;
      // A stopped recorder may still deliver one last chunk. Only the live recorder may speak.
      live.ondataavailable = (e) => {
        if (recorder.current !== live || e.data.size === 0) return;
        const script = demoTranscript[language];
        setMessage(script[Math.min(chunks++, script.length - 1)]!);
      };
      granted.getAudioTracks().forEach((track) => {
        track.onended = () => release('lost');
      });
      setMessage('');
      live.start(250);
    } catch {
      release('missing');
      return;
    }
    setMic('on');
  }

  function speak(text: string) {
    const synth = window.speechSynthesis;
    if (!synth || typeof SpeechSynthesisUtterance === 'undefined') {
      setSpeech('captions');
      return;
    }
    try {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = speechTag[language];
      utterance.onend = () => {
        if (speaker.current !== utterance) return;
        speaker.current = undefined;
        setSpeech('done');
      };
      utterance.onerror = () => {
        if (speaker.current !== utterance) return;
        speaker.current = undefined;
        setSpeech('captions');
      };
      speaker.current = utterance;
      synth.speak(utterance);
      setSpeech('speaking');
    } catch {
      speaker.current = undefined;
      setSpeech('captions');
    }
  }

  function show(step: Step) {
    setSession(step.session);
    if (step.reply) {
      setLog((rows) => [...rows, { who: 'Assistant', text: step.reply! }]);
      speak(step.reply);
    }
    for (const event of step.events) setNotes((rows) => [...rows, eventText[event]]);
    // Opt-out, handoff and end close the call: stop listening immediately.
    if (closedStages.includes(step.session.stage)) release('off');
  }
  function start() {
    cut();
    setLog([]);
    setNotes([]);
    setResult(undefined);
    fail('');
    const first = begin(profile);
    show({ session: first.session, reply: first.reply, events: [] });
  }

  async function send() {
    if (!session) return;
    pending.current?.abort();
    if (speaker.current) silence();
    const line = message.trim();
    setLog((rows) => [...rows, { who: 'You', text: line }]);
    setMessage('');
    setSpeech('idle');
    fail('');
    setResult(undefined);
    const step = turn(session, profile, line, { now: new Date(), timeZone });
    if (!step.lookup) {
      show(step);
      return;
    }
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    try {
      const data = await workspaces.retrieve(
        bearer,
        id,
        assistantId,
        { query: step.lookup, version },
        AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
      );
      if (controller.signal.aborted) return;
      setResult(data);
      show(
        answered(
          step.session,
          profile,
          data.outcome === 'matches' ? data.passages[0]!.text : undefined,
        ),
      );
    } catch (e) {
      if (controller.signal.aborted) return;
      const status = (e as { status?: number }).status;
      if (status === 401) {
        expire();
        return;
      }
      if (status === 403) {
        reload();
        return;
      }
      fail(
        status === 409
          ? 'This publication changed.'
          : 'Reply failed. Check the connection and try again.',
      );
    } finally {
      if (!controller.signal.aborted) {
        setBusy(false);
        pending.current = null;
      }
    }
  }

  const listening = mic === 'on';
  const closed = !!session && closedStages.includes(session.stage);
  return (
    <div className="voice-playground">
      <h4>Voice playground</h4>
      <p>
        Demo transcript: the microphone feeds a scripted transcriber. Audio is not analysed, stored
        or sent anywhere. Prices and answers come only from the published assistant.
      </p>
      <div className="crm-bar">
        <button className="secondary" disabled={busy} onClick={start}>
          {session ? 'New conversation' : 'Start conversation'}
        </button>
        <button
          className={listening ? 'secondary listening' : 'secondary'}
          disabled={mic === 'asking' || !session || closed}
          onClick={() => (listening ? release('off') : void listen())}
        >
          {listening ? 'Stop microphone' : 'Start microphone'}
        </button>
        <button className="secondary" onClick={cut}>
          Interrupt
        </button>
      </div>
      <p role="status">{micText[mic]}</p>
      <p role="status">
        {session
          ? `Stage: ${stageText[session.stage]}. Outcome: ${outcomeText[session.outcome]}.`
          : 'Conversation not started.'}
      </p>
      <div role="log" aria-label="Conversation">
        <ol className="voice-log">
          {log.map((row, index) => (
            <li key={index}>
              <strong>{row.who}</strong> {row.text}
            </li>
          ))}
        </ol>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <label>
          Your message
          <input
            maxLength={120}
            readOnly={listening}
            disabled={!session || closed}
            value={message}
            onChange={(e) => {
              setMessage(e.target.value);
              setResult(undefined);
              fail('');
            }}
          />
        </label>
        <button
          className="secondary"
          disabled={!session || closed || busy || !/[\p{L}\p{N}]/u.test(message)}
        >
          Send
        </button>
      </form>
      <p className="checking" role="status">
        {busy ? 'Finding an answer…' : ''}
      </p>
      {error && <p role="alert">{error}</p>}
      <p role="status">{speechText[speech]}</p>
      <div role="status">
        <ul>
          {notes.map((note, index) => (
            <li key={index}>{note}</li>
          ))}
        </ul>
      </div>
      <div role="status">
        {result?.outcome === 'matches' &&
          result.passages.map((p) => (
            <div className="policy" key={p.sourceId}>
              <h4>
                {p.kind === 'faq' ? 'FAQ' : 'Document'} · {p.title}
              </h4>
              <p>{p.text}</p>
              <small>Source ID · {p.sourceId}</small>
            </div>
          ))}
      </div>
    </div>
  );
}
