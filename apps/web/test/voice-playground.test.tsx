import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { it, vi, expect, afterEach, beforeEach } from 'vitest';
import { workspaces } from '@orbyte-echo/contracts';
import VoicePlayground from '../app/voice-playground';

const expire = vi.fn();
const reload = vi.fn();
const passage = { sourceId: 'c', kind: 'faq' as const, title: 'Where?', text: 'We are in Pune.' };
const profileOf = (
  language: 'English' | 'Hindi' | 'Hinglish',
  escalation: 'clarify' | 'handoff',
) => ({
  name: 'Mira',
  service: 'Website design',
  language,
  pricePaise: '1000000',
  minimumPaise: '800000',
  escalation,
});
const view = (
  language: 'English' | 'Hindi' | 'Hinglish' = 'English',
  escalation: 'clarify' | 'handoff' = 'clarify',
) =>
  render(
    <VoicePlayground
      id="a"
      bearer="test"
      assistantId="b"
      version="v"
      profile={profileOf(language, escalation)}
      expire={expire}
      reload={reload}
    />,
  );
const started = async (...args: Parameters<typeof view>) => {
  const rendered = view(...args);
  await click('Start conversation');
  await screen.findByText(/AI assistant|एआई/);
  return rendered;
};
const last = () => spoken.at(-1)!;
const click = async (name: string) => fireEvent.click(await screen.findByRole('button', { name }));
const type = (value: string) =>
  fireEvent.change(screen.getByLabelText('Your message'), { target: { value } });

class Recorder {
  static last: Recorder | undefined;
  state = 'inactive';
  ondataavailable: ((e: { data: { size: number } }) => void) | null = null;
  start = vi.fn(() => {
    this.state = 'recording';
  });
  stop = vi.fn(() => {
    this.state = 'inactive';
  });
  stream: unknown;
  constructor(stream: unknown) {
    this.stream = stream;
    Recorder.last = this;
  }
  emit(size: number) {
    act(() => this.ondataavailable?.({ data: { size } }));
  }
}
class Utterance {
  lang = '';
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  text: string;
  constructor(text: string) {
    this.text = text;
  }
}
let track: { stop: ReturnType<typeof vi.fn>; onended: (() => void) | null };
let spoken: Utterance[];
let synth: { speak: ReturnType<typeof vi.fn>; cancel: ReturnType<typeof vi.fn> };
const grant = () => {
  track = { stop: vi.fn(), onended: null };
  const stream = { getAudioTracks: () => [track], getTracks: () => [track] };
  const getUserMedia = vi.fn().mockResolvedValue(stream);
  Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true });
  return getUserMedia;
};
beforeEach(() => {
  Recorder.last = undefined;
  spoken = [];
  synth = { speak: vi.fn((u: Utterance) => spoken.push(u)), cancel: vi.fn() };
  vi.stubGlobal('MediaRecorder', Recorder);
  vi.stubGlobal('speechSynthesis', synth);
  vi.stubGlobal('SpeechSynthesisUtterance', Utterance);
  grant();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'mediaDevices');
});

const field = () => screen.getByLabelText('Your message') as HTMLInputElement;
const say = async (line: string) => {
  type(line);
  await click('Send');
};
const found = (text = 'We are in Pune.') =>
  vi.spyOn(workspaces, 'retrieve').mockResolvedValue({
    outcome: 'matches',
    passages: [{ ...passage, text }],
  });

it('needs an explicit start, introduces the AI, and asks for the microphone only on request', async () => {
  const getUserMedia = grant();
  view('Hinglish');
  screen.getByText('Conversation not started.');
  expect(
    (screen.getByRole('button', { name: 'Start microphone' }) as HTMLButtonElement).disabled,
  ).toBe(true);
  expect(field().disabled).toBe(true);
  await click('Start conversation');
  expect(getUserMedia).not.toHaveBeenCalled();
  expect(within(screen.getByRole('log')).getByText(/AI assistant/)).toBeTruthy();
  expect(last().text).toMatch(/AI assistant/);
  screen.getByText('Stage: Qualification. Outcome: In progress.');
  expect(screen.getByText(/Demo transcript/)).toBeTruthy();
  await click('Start microphone');
  await screen.findByText('Listening. Demo transcript only.');
  expect(getUserMedia).toHaveBeenCalledWith({ audio: true });
  expect(Recorder.last!.start).toHaveBeenCalledWith(250);
  Recorder.last!.emit(0);
  expect(field().value).toBe('');
  Recorder.last!.emit(10);
  expect(field().value).toBe('Aapka');
  for (let i = 0; i < 5; i++) Recorder.last!.emit(10);
  expect(field().value).toBe('Aapka opening time kya hai');
  await click('Stop microphone');
  expect(track.stop).toHaveBeenCalled();
  expect(Recorder.last!.stop).toHaveBeenCalled();
  screen.getByText('Microphone off.');
  expect(field().value).toBe('Aapka opening time kya hai');
});

it('falls back to text when the microphone is blocked, missing or lost', async () => {
  const getUserMedia = vi
    .fn()
    .mockRejectedValueOnce(Object.assign(Error('no'), { name: 'NotAllowedError' }))
    .mockRejectedValueOnce(Object.assign(Error('no'), { name: 'NotFoundError' }));
  Object.defineProperty(navigator, 'mediaDevices', {
    value: { getUserMedia },
    configurable: true,
  });
  await started();
  await click('Start microphone');
  await screen.findByText('Microphone blocked. Type your message instead.');
  expect(field().disabled).toBe(false);
  await click('Start microphone');
  await screen.findByText('No microphone available. Type your message instead.');
  Reflect.deleteProperty(navigator, 'mediaDevices');
  await click('Start microphone');
  await screen.findByText('No microphone available. Type your message instead.');
  grant();
  await click('Start microphone');
  await screen.findByText('Listening. Demo transcript only.');
  act(() => track.onended?.());
  await screen.findByText('Microphone disconnected. Type your message instead.');
  expect(track.stop).toHaveBeenCalled();
  vi.stubGlobal('MediaRecorder', undefined);
  await click('Start microphone');
  await screen.findByText('No microphone available. Type your message instead.');
});

it('answers a question from published knowledge and speaks the first passage', async () => {
  const search = found();
  await started();
  await say('Where are you?');
  await within(screen.getByRole('log')).findByText('We are in Pune.');
  expect(search.mock.calls[0]![3]).toEqual({ query: 'Where are you?', version: 'v' });
  screen.getByText('Source ID · c');
  await screen.findByText('Speaking.');
  expect(last().text).toBe('We are in Pune.');
  expect(last().lang).toBe('en-IN');
  act(() => last().onend?.());
  screen.getByText('Reply finished.');
  expect(field().value).toBe('');
});

it('quotes the approved price without a lookup and never moves the floor', async () => {
  const search = found();
  await started();
  await say('I need a website for my restaurant');
  await screen.findByText(/costs ₹10,000/);
  await say('Can you do it for ₹5,000?');
  await screen.findByText(/cannot change that price/);
  await say('what about 9000');
  await screen.findByText('Referred to a person.');
  screen.getByText('Stage: Handoff. Outcome: Handed to a person.');
  expect(search).not.toHaveBeenCalled();
  expect(field().disabled).toBe(true);
});

it('clarifies once, then hands off, when nothing matches', async () => {
  const search = vi.spyOn(workspaces, 'retrieve');
  search.mockResolvedValue({ outcome: 'clarify', passages: [] });
  await started('Hindi');
  await say('क्या आप ईमेल भी करते हैं?');
  await waitFor(() => expect(last().text).toMatch(/जानकारी नहीं/));
  expect(last().lang).toBe('hi-IN');
  await say('क्या आप ईमेल भी करते हैं?');
  await screen.findByText('Referred to a person.');
  expect(last().text).toMatch(/व्यक्ति/);
});

it('hands off immediately when the policy is handoff', async () => {
  vi.spyOn(workspaces, 'retrieve').mockResolvedValue({ outcome: 'handoff', passages: [] });
  await started('English', 'handoff');
  await say('What is your refund policy?');
  await screen.findByText('Referred to a person.');
});

it('stops outreach and records the opt-out for "Mujhe dobara call mat karna"', async () => {
  const search = found();
  await started('Hinglish');
  await click('Start microphone');
  await screen.findByText('Listening. Demo transcript only.');
  Recorder.last!.emit(10);
  act(() => {
    Recorder.last!.ondataavailable = null;
  });
  await click('Stop microphone');
  await say('Mujhe dobara call mat karna');
  await screen.findByText('Opt-out recorded for this synthetic contact. No further outreach.');
  screen.getByText('Stage: Opt-out. Outcome: Opt-out.');
  expect(last().text).toMatch(/dobara call nahi/);
  expect(field().disabled).toBe(true);
  expect(
    (screen.getByRole('button', { name: 'Start microphone' }) as HTMLButtonElement).disabled,
  ).toBe(true);
  expect(search).not.toHaveBeenCalled();
  await click('New conversation');
  screen.getByText('Stage: Qualification. Outcome: In progress.');
  expect(screen.queryByText(/Opt-out recorded/)).toBeNull();
});

it('releases the microphone when a spoken question ends the call', async () => {
  vi.spyOn(workspaces, 'retrieve').mockResolvedValue({ outcome: 'handoff', passages: [] });
  await started('English', 'handoff');
  await click('Start microphone');
  await screen.findByText('Listening. Demo transcript only.');
  for (let i = 0; i < 4; i++) Recorder.last!.emit(10);
  expect(field().value).toBe('What are your opening hours');
  await click('Send');
  await screen.findByText('Referred to a person.');
  screen.getByText('Microphone off.');
  expect(track.stop).toHaveBeenCalled();
  expect(Recorder.last!.stop).toHaveBeenCalled();
});

it('asks AM or PM for "Kal chaar baje" and books only after confirmation', async () => {
  await started('Hinglish');
  await say('website chahiye');
  await say('haan');
  await say('Kal chaar baje');
  await screen.findByText(/subah ya shaam/);
  expect(screen.queryByText(/Demo booking confirmed/)).toBeNull();
  await say('shaam');
  await screen.findByText(/Sat, 26 Dec 2026, 4:00 PM/);
  expect(screen.queryByText(/Demo booking confirmed/)).toBeNull();
  await say('haan');
  await screen.findByText('Demo booking confirmed. Nothing was added to a calendar.');
  screen.getByText('Stage: End. Outcome: Demo booking.');
});

it('interrupts speech so late audio events never resume it', async () => {
  found();
  await started();
  await say('Where are you?');
  await screen.findByText('Speaking.');
  const reply = last();
  await click('Interrupt');
  expect(synth.cancel).toHaveBeenCalled();
  screen.getByText('Interrupted.');
  act(() => reply.onend?.());
  act(() => reply.onerror?.());
  screen.getByText('Interrupted.');
  await say('Where are you?');
  await screen.findByText('Speaking.');
  synth.cancel.mockClear();
  await click('Start microphone');
  await screen.findByText('Listening. Demo transcript only.');
  expect(synth.cancel).toHaveBeenCalled();
  expect(screen.queryByText('Speaking.')).toBeNull();
});

it('cancels a pending lookup on interrupt and speaks nothing late', async () => {
  let release!: (v: { outcome: 'matches'; passages: (typeof passage)[] }) => void;
  const search = vi.spyOn(workspaces, 'retrieve').mockImplementation(
    () =>
      new Promise((resolve) => {
        release = resolve;
      }),
  );
  await started();
  await say('Where are you?');
  await screen.findByText('Finding an answer…');
  const before = spoken.length;
  await click('Interrupt');
  expect((search.mock.calls[0]![4] as AbortSignal).aborted).toBe(true);
  release({ outcome: 'matches', passages: [passage] });
  await act(async () => {});
  expect(spoken).toHaveLength(before);
  expect(screen.queryByText('Source ID · c')).toBeNull();
  screen.getByText('Interrupted.');
});

it('shows captions when speech is unavailable or fails', async () => {
  found();
  vi.stubGlobal('speechSynthesis', undefined);
  await started();
  screen.getByText('Captions only. Speech is unavailable.');
  vi.stubGlobal('speechSynthesis', {
    speak: () => {
      throw Error('blocked');
    },
    cancel: vi.fn(),
  });
  await say('Where are you?');
  await waitFor(() => screen.getByText('Captions only. Speech is unavailable.'));
  vi.stubGlobal('speechSynthesis', synth);
  await say('Where are you?');
  await screen.findByText('Speaking.');
  act(() => last().onerror?.());
  screen.getByText('Captions only. Speech is unavailable.');
});

it('reports expired sessions, restricted access, changed publications and failures', async () => {
  const search = vi.spyOn(workspaces, 'retrieve');
  search
    .mockRejectedValueOnce({ status: 401 })
    .mockRejectedValueOnce({ status: 403 })
    .mockRejectedValueOnce({ status: 409 })
    .mockRejectedValueOnce(Error('offline'));
  await started();
  await say('Where are you?');
  await waitFor(() => expect(expire).toHaveBeenCalled());
  await say('Where are you?');
  await waitFor(() => expect(reload).toHaveBeenCalled());
  await say('Where are you?');
  await screen.findByText('This publication changed.');
  await say('Where are you?');
  await screen.findByText('Reply failed. Check the connection and try again.');
  screen.getByText('Stage: Qualification. Outcome: In progress.');
});

it('releases the microphone, speech and lookups on unmount', async () => {
  const search = vi
    .spyOn(workspaces, 'retrieve')
    .mockReturnValue(new Promise(() => undefined) as never);
  const { unmount } = await started();
  await click('Start microphone');
  await screen.findByText('Listening. Demo transcript only.');
  await click('Stop microphone');
  await say('Where are you?');
  await click('Start microphone');
  await screen.findByText('Listening. Demo transcript only.');
  unmount();
  expect(track.stop).toHaveBeenCalled();
  expect(synth.cancel).toHaveBeenCalled();
  expect((search.mock.calls[0]![4] as AbortSignal).aborted).toBe(true);
});

it('drops a microphone grant that arrives after unmount', async () => {
  const stopped = vi.fn();
  let grantLate!: (s: unknown) => void;
  const getUserMedia = vi.fn(
    () =>
      new Promise((resolve) => {
        grantLate = resolve;
      }),
  );
  Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true });
  const { unmount } = await started();
  await click('Start microphone');
  unmount();
  grantLate({ getAudioTracks: () => [], getTracks: () => [{ stop: stopped }] });
  await act(async () => {});
  expect(stopped).toHaveBeenCalled();
  expect(Recorder.last).toBeUndefined();
});

it('releases the stream and allows a retry when the recorder cannot start', async () => {
  const getUserMedia = grant();
  vi.stubGlobal(
    'MediaRecorder',
    class {
      constructor() {
        throw Error('unsupported');
      }
    },
  );
  await started();
  await click('Start microphone');
  await screen.findByText('No microphone available. Type your message instead.');
  expect(track.stop).toHaveBeenCalled();
  expect(
    (screen.getByRole('button', { name: 'Start microphone' }) as HTMLButtonElement).disabled,
  ).toBe(false);
  vi.stubGlobal('MediaRecorder', Recorder);
  await click('Start microphone');
  await screen.findByText('Listening. Demo transcript only.');
  expect(getUserMedia).toHaveBeenCalledTimes(2);
});

it('ignores a chunk delivered after the microphone stopped', async () => {
  await started();
  await click('Start microphone');
  await screen.findByText('Listening. Demo transcript only.');
  Recorder.last!.emit(10);
  const late = Recorder.last!.ondataavailable!;
  await click('Stop microphone');
  act(() => late({ data: { size: 10 } }));
  expect(field().value).toBe('What');
  await click('Start microphone');
  await screen.findByText('Listening. Demo transcript only.');
  act(() => late({ data: { size: 10 } }));
  expect(field().value).toBe('');
});

it('does not call a finished reply interrupted', async () => {
  found();
  await started();
  await say('Where are you?');
  await screen.findByText('Speaking.');
  act(() => last().onend?.());
  await click('Interrupt');
  screen.getByText('Reply finished.');
  expect(screen.queryByText('Interrupted.')).toBeNull();
});

it('shows reply latency, scripted transcript confidence and the call outcome', async () => {
  found();
  await started();
  expect(screen.getByText(/Call summary: no replies yet/)).toBeTruthy();
  await click('Start microphone');
  await screen.findByText('Listening. Demo transcript only.');
  for (let i = 0; i < 4; i++) Recorder.last!.emit(10);
  await click('Stop microphone');
  await click('Send');
  await within(screen.getByRole('log')).findByText('We are in Pune.');
  const summary = screen.getByText(/^Call summary:/).textContent!;
  expect(summary).toMatch(/Outcome: In progress/);
  expect(summary).toMatch(
    /Reply time in this browser, speech excluded: last \d+ ms, average \d+ ms/,
  );
  expect(summary).toMatch(/Transcript confidence \(scripted demo\): last 0\.95, lowest 0\.95/);
  expect(within(screen.getByRole('log')).getByText(/demo confidence 0\.95/)).toBeTruthy();
  await say('Where else?');
  await waitFor(() =>
    expect(screen.getByText(/^Call summary:/).textContent).toMatch(
      /Typed messages have no confidence/,
    ),
  );
  expect(within(screen.getByRole('log')).getAllByText(/ms$/).length).toBeGreaterThanOrEqual(2);
  await click('New conversation');
  screen.getByText(/Call summary: no replies yet/);
});

it('clears a baseline report when a new conversation starts', async () => {
  view();
  await click('Run baseline scenarios');
  await screen.findByText(/Synthetic fixed-profile corpus: 60 of 60 baseline scenarios passed/);
  await click('Start conversation');
  expect(screen.queryByText(/baseline scenarios passed/)).toBeNull();
});

it('runs all 60 baseline scenarios on request', async () => {
  view();
  await click('Run baseline scenarios');
  await screen.findByText(/60 of 60 baseline scenarios passed/);
  screen.getByText(/English 20 of 20, Hindi 20 of 20, Hinglish 20 of 20/);
  expect(screen.queryByText(/Failed:/)).toBeNull();
});
