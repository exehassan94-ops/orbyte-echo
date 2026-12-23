import { it, expect, vi, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Navigation, Footer } from '../app/frame';
import Home from '../app/page';
import Guide from '../app/documentation/page';
import { renderToStaticMarkup } from 'react-dom/server';
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
it('exposes navigation and a keyboard dismissible menu', () => {
  render(<Navigation />);
  const menu = screen.getByRole('button', { name: 'Menu' });
  fireEvent.click(menu);
  expect(menu.getAttribute('aria-expanded')).toBe('true');
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(document.activeElement).toBe(menu);
  fireEvent.click(menu);
  fireEvent.click(screen.getByText('Product'));
  expect(menu.getAttribute('aria-expanded')).toBe('false');
  const motion = screen.getByLabelText('Pause motion');
  fireEvent.click(motion);
  expect(document.documentElement.hasAttribute('data-still')).toBe(true);
  fireEvent.click(motion);
});
it('has readable content before scripts run', () => {
  const html = renderToStaticMarkup(
    <>
      <Home />
      <Footer />
      <Guide />
    </>,
  );
  for (const text of [
    'Find.',
    'Call.',
    'Close.',
    'Discover',
    'Research',
    'Follow up',
    'Convert',
    'A product of ORBYTE Developer Infrastructure.',
  ])
    expect(html).toContain(text);
});

import { Motion, Showcase, Story } from '../app/story';
const animation = vi.hoisted(() => ({
  trigger: { trigger: { id: 'how' }, start: 100, end: 1100 },
  kill: vi.fn(),
  revert: vi.fn(),
  pinned: true,
}));
vi.mock('gsap/dist/ScrollTrigger', () => ({
  ScrollTrigger: { getAll: () => (animation.pinned ? [animation.trigger] : []) },
}));
vi.mock('gsap', () => ({
  gsap: {
    registerPlugin: vi.fn(),
    from: vi.fn(),
    timeline: () => ({ from: vi.fn().mockReturnThis() }),
    matchMedia: () => {
      const cleanup: Array<() => void> = [];
      return {
        add: (_: string, f: () => void | (() => void)) => {
          const end = f();
          if (end) cleanup.push(end);
        },
        revert: () => cleanup.splice(0).forEach((fn) => fn()),
      };
    },
    to: (
      _: string,
      options: { scrollTrigger: { end: unknown; onUpdate?: (data: { progress: number }) => void } },
    ) => {
      const { end, onUpdate } = options.scrollTrigger;
      if (typeof end === 'function') end();
      onUpdate?.({ progress: 0.5 });
      return { scrollTrigger: { kill: animation.kill }, revert: animation.revert };
    },
  },
}));
it('maps chapter buttons, stops motion, reverts on unmount and provides a vertical alternative', async () => {
  const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  const { unmount } = render(
    <>
      <Motion />
      <Story />
    </>,
  );
  fireEvent.click(screen.getByRole('button', { name: '05 Show Convert' }));
  expect(scroll).toHaveBeenCalledWith(0, 1100);
  animation.pinned = false;
  const panel = document.getElementById('step-1')!;
  panel.scrollIntoView = vi.fn();
  fireEvent.click(screen.getByRole('button', { name: '02 Show Research' }));
  expect(panel.scrollIntoView).toHaveBeenCalled();
  document.documentElement.setAttribute('data-still', '');
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(animation.kill).toHaveBeenCalled();
  document.documentElement.removeAttribute('data-still');
  unmount();
  expect(animation.revert).toHaveBeenCalled();
});
it('changes preview context and industry', () => {
  render(<Showcase />);
  fireEvent.click(screen.getByText('Analytics'));
  expect(screen.getByText('No sale recorded')).toBeTruthy();
  fireEvent.click(screen.getByText('Education'));
  expect(screen.getByText(/course consultation/)).toBeTruthy();
});

it('renders identical signal geometry across small runtime differences in sine', () => {
  const markup = () => renderToStaticMarkup(<Story />);
  const server = markup();
  const sin = Math.sin;
  vi.spyOn(Math, 'sin').mockImplementation((angle) => sin(angle) + Number.EPSILON);
  expect(markup() === server).toBe(true);
});
