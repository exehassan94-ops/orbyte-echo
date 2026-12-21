import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import VoiceCore from '../app/voice-core';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
it('renders independent decorative illustrations without requiring motion APIs', () => {
  const { container } = render(
    <>
      <VoiceCore />
      <VoiceCore />
    </>,
  );
  const scenes = container.querySelectorAll('.voice-core');
  expect(scenes.length).toBe(2);
  expect(scenes[0]!.getAttribute('aria-hidden')).toBe('true');
  const ids = Array.from(container.querySelectorAll('[id]'), (node) => node.id);
  expect(ids.length).toBeGreaterThan(4);
  expect(new Set(ids).size).toBe(ids.length);
  expect(container.querySelector('svg path')).toBeTruthy();
});
it('limits pointer tilt, pauses outside viewport or hidden and releases listeners', () => {
  let observe!: (entries: { isIntersecting: boolean }[]) => void;
  const disconnect = vi.fn();
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(cb: typeof observe) {
        observe = cb;
      }
      observe() {}
      disconnect = disconnect;
    },
  );
  const { container, unmount } = render(<VoiceCore />);
  const core = container.firstElementChild as HTMLElement;
  vi.spyOn(core, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 400));
  observe([{ isIntersecting: true }]);
  expect(core.dataset.active).toBe('true');
  fireEvent(core, new MouseEvent('pointermove', { clientX: 600, clientY: 200, bubbles: true }));
  expect(core.style.getPropertyValue('--yaw')).toBe('9deg');
  fireEvent.pointerLeave(core);
  expect(core.style.getPropertyValue('--yaw')).toBe('');
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  fireEvent(document, new Event('visibilitychange'));
  expect(core.dataset.active).toBe('false');
  observe([{ isIntersecting: false }]);
  unmount();
  expect(disconnect).toHaveBeenCalledOnce();
});
