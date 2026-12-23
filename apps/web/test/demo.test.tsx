import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import Page from '../app/demo/page';
import DemoPlayer from '../app/demo-player';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
function button(name: string) {
  return screen.getByRole('button', { name });
}
function click(name: string) {
  fireEvent.click(button(name));
}
function tick(ms: number) {
  act(() => vi.advanceTimersByTime(ms));
}
function voice(localService = true) {
  const spoken: SpeechSynthesisUtterance[] = [];
  const synth = {
    getVoices: () => [
      { localService, lang: 'en-IN' },
      { localService, lang: 'hi-IN' },
    ],
    speak: vi.fn((item: SpeechSynthesisUtterance) => spoken.push(item)),
    pause: vi.fn(),
    resume: vi.fn(),
    cancel: vi.fn(),
  };
  vi.stubGlobal('speechSynthesis', synth);
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      text: string;
      constructor(text: string) {
        this.text = text;
      }
    },
  );
  return { synth, spoken };
}
it('offers a labelled simulation and timed transcript without speech support', () => {
  render(<Page />);
  expect(screen.getByRole('main').id).toBe('content');
  expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Hear Echo');
  expect(screen.getByText(/simulated conversation/i)).toBeTruthy();
  click('Play demo');
  expect(screen.getByText(/Transcript only/)).toBeTruthy();
  expect(screen.getByText('Speaking')).toBeTruthy();
  click('Pause demo');
  tick(30000);
  expect(screen.getByText('Paused')).toBeTruthy();
  click('Resume demo');
  tick(5000);
  expect(screen.getByText('Listening')).toBeTruthy();
  click('Restart demo');
  expect(screen.getByText('Speaking')).toBeTruthy();
  tick(60000);
  click('Replay demo');
  click('Hinglish');
  expect(button('Hinglish').getAttribute('aria-pressed')).toBe('true');
  expect(button('Play demo')).toBeTruthy();
});
it('never uses a remote voice', () => {
  const { synth } = voice(false);
  render(<DemoPlayer />);
  click('Play demo');
  expect(synth.speak).not.toHaveBeenCalled();
  expect(screen.getByText(/Transcript only/)).toBeTruthy();
});
it('pauses and synchronizes speech, cancels stale callbacks on language change and unmount', () => {
  const { synth, spoken } = voice();
  const view = render(<DemoPlayer />);
  expect(synth.speak).not.toHaveBeenCalled();
  click('Play demo');
  expect(spoken[0]?.lang).toBe('en-IN');
  click('Pause demo');
  expect(synth.pause).toHaveBeenCalledOnce();
  click('Resume demo');
  expect(synth.resume).toHaveBeenCalledOnce();
  act(() => spoken[0]!.onend!(new Event('end') as SpeechSynthesisEvent));
  expect(screen.getByText('Listening')).toBeTruthy();
  const stale = spoken[1]!.onend!;
  click('Hindi');
  expect(synth.cancel).toHaveBeenCalledOnce();
  act(() => stale.call(spoken[1]!, new Event('end') as SpeechSynthesisEvent));
  click('Play demo');
  expect(spoken[2]?.lang).toBe('hi-IN');
  expect(spoken[2]?.text).toMatch(/नमस्ते/);
  click('Hinglish');
  click('Play demo');
  expect(spoken[3]?.text).toMatch(/callback/);
  view.unmount();
  expect(synth.cancel).toHaveBeenCalledTimes(3);
  expect(vi.getTimerCount()).toBe(0);
});
it('falls back to captions on speech errors or a stalled synthesizer', () => {
  const { spoken } = voice();
  render(<DemoPlayer />);
  click('Play demo');
  act(() => spoken[0]!.onerror!(new Event('error') as SpeechSynthesisErrorEvent));
  expect(screen.getByText(/Transcript only/)).toBeTruthy();
  click('Restart demo');
  tick(20000);
  expect(screen.getByText(/Transcript only/)).toBeTruthy();
});
