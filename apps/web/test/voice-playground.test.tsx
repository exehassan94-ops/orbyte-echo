import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { it, vi, expect, afterEach, beforeEach } from 'vitest';
import { workspaces } from '@orbyte-echo/contracts';
import VoicePlayground from '../app/voice-playground';

const expire = vi.fn();
const reload = vi.fn();
const passage = { sourceId: 'c', kind: 'faq' as const, title: 'Where?', text: 'We are in Pune.' };
const view = (language: 'English' | 'Hindi' | 'Hinglish' = 'English') =>
  render(
    <VoicePlayground
      id="a"
      bearer="test"
      assistantId="b"
      version="v"
      language={language}
      expire={expire}
      reload={reload}
    />,
  );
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

it('asks for the microphone only on request and streams a labelled demo transcript', async () => {
  const getUserMedia = grant();
  view('Hinglish');
  expect(getUserMedia).not.toHaveBeenCalled();
  expect(screen.getByText(/Demo transcript/)).toBeTruthy();
  await click('Start microphone');
  await screen.findByText('Listening. Demo transcript only.');
  expect(getUserMedia).toHaveBeenCalledWith({ audio: true });
  expect(Recorder.last!.start).toHaveBeenCalledWith(250);
  Recorder.last!.emit(0);
  expect((screen.getByLabelText('Your message') as HTMLInputElement).value).toBe('');
  Recorder.last!.emit(10);
  expect((screen.getByLabelText('Your message') as HTMLInputElement).value).toBe('Aapka');
  for (let i = 0; i < 5; i++) Recorder.last!.emit(10);
  expect((screen.getByLabelText('Your message') as HTMLInputElement).value).toBe(
    'Aapka opening time kya hai',
  );
  await click('Stop microphone');
  expect(track.stop).toHaveBeenCalled();
  expect(Recorder.last!.stop).toHaveBeenCalled();
  screen.getByText('Microphone off.');
  expect((screen.getByLabelText('Your message') as HTMLInputElement).value).toBe(
    'Aapka opening time kya hai',
  );
});

it('falls back to text when the microphone is blocked, missing or lost', async () => {
  const getUserMedia = vi
    .fn()
    .mockRejectedValueOnce(Object.assign(Error('no'), { name: 'NotAllowedError' }))
    .mockRejectedValueOnce(Object.assign(Error('no'), { name: 'NotFoundError' }));
  Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true });
  view();
  await click('Start microphone');
  await screen.findByText('Microphone blocked. Type your message instead.');
  expect((screen.getByLabelText('Your message') as HTMLInputElement).disabled).toBe(false);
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

it('answers from published knowledge and speaks the first passage', async () => {
  const search = vi
    .spyOn(workspaces, 'retrieve')
    .mockResolvedValue({ outcome: 'matches', passages: [passage] });
  view();
  screen.getByText('No reply yet.');
  expect((screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement).disabled).toBe(true);
  type('Where');
  await click('Send');
  await screen.findByText('We are in Pune.');
  expect(search.mock.calls[0]![3]).toEqual({ query: 'Where', version: 'v' });
  screen.getByText('Source ID · c');
  await screen.findByText('Speaking.');
  expect(spoken[0]!.text).toBe('We are in Pune.');
  expect(spoken[0]!.lang).toBe('en-IN');
  act(() => spoken[0]!.onend?.());
  screen.getByText('Reply finished.');
});

it('speaks the configured clarification or handoff when nothing matches', async () => {
  const search = vi.spyOn(workspaces, 'retrieve');
  search.mockResolvedValueOnce({ outcome: 'clarify', passages: [] });
  search.mockResolvedValueOnce({ outcome: 'handoff', passages: [] });
  view('Hindi');
  type('unknown');
  await click('Send');
  await waitFor(() => expect(spoken).toHaveLength(1));
  expect(spoken[0]!.text).toMatch(/Could you tell me more/);
  expect(spoken[0]!.lang).toBe('hi-IN');
  await click('Send');
  await waitFor(() => expect(spoken).toHaveLength(2));
  expect(spoken[1]!.text).toMatch(/refer you to a person/);
});

it('interrupts speech so late audio events never resume it', async () => {
  vi.spyOn(workspaces, 'retrieve').mockResolvedValue({ outcome: 'matches', passages: [passage] });
  view();
  type('Where');
  await click('Send');
  await screen.findByText('Speaking.');
  const first = spoken[0]!;
  await click('Interrupt');
  expect(synth.cancel).toHaveBeenCalled();
  screen.getByText('Interrupted.');
  act(() => first.onend?.());
  act(() => first.onerror?.());
  screen.getByText('Interrupted.');
  // Starting the microphone also interrupts a reply in progress.
  await click('Send');
  await screen.findByText('Speaking.');
  await click('Start microphone');
  await screen.findByText('Listening. Demo transcript only.');
  expect(synth.cancel).toHaveBeenCalledTimes(2);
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
  view();
  type('Where');
  await click('Send');
  await screen.findByText('Finding an answer…');
  await click('Interrupt');
  expect((search.mock.calls[0]![4] as AbortSignal).aborted).toBe(true);
  release({ outcome: 'matches', passages: [passage] });
  await act(async () => {});
  expect(spoken).toHaveLength(0);
  expect(screen.queryByText('We are in Pune.')).toBeNull();
  screen.getByText('Interrupted.');
});

it('shows captions when speech is unavailable or fails', async () => {
  vi.spyOn(workspaces, 'retrieve').mockResolvedValue({ outcome: 'matches', passages: [passage] });
  vi.stubGlobal('speechSynthesis', undefined);
  view();
  type('Where');
  await click('Send');
  await screen.findByText('Captions only. Speech is unavailable.');
  vi.stubGlobal('speechSynthesis', {
    speak: () => {
      throw Error('blocked');
    },
    cancel: vi.fn(),
  });
  await click('Send');
  await waitFor(() => screen.getByText('Captions only. Speech is unavailable.'));
  vi.stubGlobal('speechSynthesis', synth);
  await click('Send');
  await screen.findByText('Speaking.');
  act(() => spoken.at(-1)!.onerror?.());
  screen.getByText('Captions only. Speech is unavailable.');
});

it('reports expired sessions, restricted access, changed publications and failures', async () => {
  const search = vi.spyOn(workspaces, 'retrieve');
  search
    .mockRejectedValueOnce({ status: 401 })
    .mockRejectedValueOnce({ status: 403 })
    .mockRejectedValueOnce({ status: 409 })
    .mockRejectedValueOnce(Error('offline'));
  view();
  type('Where');
  await click('Send');
  await waitFor(() => expect(expire).toHaveBeenCalled());
  await click('Send');
  await waitFor(() => expect(reload).toHaveBeenCalled());
  await click('Send');
  await screen.findByText('This publication changed.');
  expect(screen.queryByText('No reply yet.')).toBeNull();
  await click('Send');
  await screen.findByText('Reply failed. Check the connection and try again.');
});

it('releases the microphone, speech and lookups on unmount', async () => {
  const search = vi
    .spyOn(workspaces, 'retrieve')
    .mockReturnValue(new Promise(() => undefined) as never);
  const { unmount } = view();
  await click('Start microphone');
  await screen.findByText('Listening. Demo transcript only.');
  type('Where');
  await click('Send');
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
  const { unmount } = view();
  await click('Start microphone');
  unmount();
  grantLate({ getAudioTracks: () => [], getTracks: () => [{ stop: stopped }] });
  await act(async () => {});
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
  view();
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
  view();
  await click('Start microphone');
  await screen.findByText('Listening. Demo transcript only.');
  Recorder.last!.emit(10);
  const late = Recorder.last!.ondataavailable!;
  await click('Stop microphone');
  act(() => late({ data: { size: 10 } }));
  expect((screen.getByLabelText('Your message') as HTMLInputElement).value).toBe('What');
  await click('Start microphone');
  await screen.findByText('Listening. Demo transcript only.');
  act(() => late({ data: { size: 10 } }));
  expect((screen.getByLabelText('Your message') as HTMLInputElement).value).toBe('');
});

it('does not call a finished reply interrupted', async () => {
  vi.spyOn(workspaces, 'retrieve').mockResolvedValue({ outcome: 'matches', passages: [passage] });
  view();
  type('Where');
  await click('Send');
  await screen.findByText('Speaking.');
  act(() => spoken[0]!.onend?.());
  await click('Interrupt');
  screen.getByText('Reply finished.');
  expect(screen.queryByText('Interrupted.')).toBeNull();
});
