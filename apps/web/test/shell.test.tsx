import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { checkHealth } from '@orbyte-echo/contracts';
import Page from '../app/status/page';
import Layout, { metadata } from '../app/layout';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('@orbyte-echo/contracts', () => ({ checkHealth: vi.fn() }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it('renders the branded document and accessible static fallback', () => {
  expect(metadata.title).toContain('Orbyte Echo');
  const html = renderToStaticMarkup(
    <Layout>
      <Page />
    </Layout>,
  );
  expect(html).toContain('Find. Call. Close.');
  expect(html).toContain('ORBYTE ECHO');
  expect(html).toContain('<svg');
  expect(html).toContain('A product of ORBYTE Developer Infrastructure.');
});
it('disables overlapping requests and recovers from an outage', async () => {
  vi.mocked(checkHealth)
    .mockResolvedValueOnce({ live: false, ready: false })
    .mockResolvedValueOnce({ live: true, ready: false })
    .mockResolvedValueOnce({ live: true, ready: true });
  render(<Page />);
  const button = screen.getByRole('button');
  expect(button.hasAttribute('disabled')).toBe(true);
  await screen.findByText('Offline');
  fireEvent.click(button);
  await screen.findByText('Not ready');
  fireEvent.click(button);
  await screen.findByText('Operational');
  expect(checkHealth).toHaveBeenCalledTimes(3);
});
it('cancels pending work on unmount', () => {
  vi.mocked(checkHealth).mockReturnValue(new Promise(() => {}));
  const view = render(<Page />);
  const signal = vi.mocked(checkHealth).mock.calls[0]![0];
  view.unmount();
  expect(signal.aborted).toBe(true);
});
