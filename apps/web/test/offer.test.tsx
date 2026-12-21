import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import Offer from '../app/offer';
import { plans } from '../app/plans';
import Pricing, { metadata as pricing } from '../app/pricing/page';
import Support, { metadata as support } from '../app/support/page';
import Privacy, { metadata as privacy } from '../app/privacy/page';
import Terms, { metadata as terms } from '../app/terms/page';
import Refund, { metadata as refund } from '../app/refund/page';

afterEach(cleanup);
it('compares only the approved monthly plans using the reviewed launch fixture', () => {
  expect(
    plans.map(({ name, price, interval, assistants, leads, campaigns, members, minutes }) => [
      name,
      price,
      interval,
      assistants,
      leads,
      campaigns,
      members,
      minutes,
    ]),
  ).toEqual([
    ['Basic', 399, 'month', 1, 1000, 3, 1, 10],
    ['Premium', 599, 'month', 5, 10000, 15, 3, 25],
  ]);
  const { container } = render(<Offer />);
  expect(container.querySelector('#pricing h2')).toBeTruthy();
  const table = within(screen.getByRole('table'));
  expect(table.getAllByRole('columnheader').map((x) => x.textContent)).toEqual([
    'Per workspace',
    'Basic₹399/month',
    'Premium₹599/month',
  ]);
  expect(table.getAllByRole('cell').map((x) => x.textContent)).toEqual([
    '1',
    '5',
    '1,000',
    '10,000',
    '3',
    '15',
    '1',
    '3',
    '10 min',
    '25 min',
    'Included',
    'Included',
    '—',
    'Included',
    'Optional',
    'Optional',
  ]);
  expect(container.textContent).toContain('Checkout is closed');
  expect(container.textContent).not.toMatch(/unlimited|lifetime|annual|buy now/i);
});
it('provides nine native disclosures with reversible states', () => {
  const { container } = render(<Offer />);
  const questions = container.querySelectorAll('#faq details');
  expect(questions.length).toBe(9);
  for (const item of questions) {
    const summary = item.querySelector('summary')!;
    expect(item.hasAttribute('open')).toBe(false);
    fireEvent.click(summary);
    expect(item.hasAttribute('open')).toBe(true);
    expect(item.querySelector('p')?.textContent?.length).toBeGreaterThan(30);
    fireEvent.click(summary);
    expect(item.hasAttribute('open')).toBe(false);
  }
});
it('offers linked preview pages with unique accessible headings and metadata', () => {
  const titles = [];
  for (const [Page, meta] of [
    [Pricing, pricing],
    [Support, support],
    [Privacy, privacy],
    [Terms, terms],
    [Refund, refund],
  ] as const) {
    render(<Page />);
    expect(meta.title).toContain('Orbyte Echo');
    expect(meta.description.length).toBeGreaterThan(30);
    titles.push(meta.title);
    const main = screen.getByRole('main');
    expect(main.id).toBe('content');
    expect(within(main).getAllByRole('heading', { level: 1 })).toHaveLength(1);
    for (const link of within(main).getAllByRole('link'))
      expect(link.getAttribute('href')).toMatch(
        /^\/(demo|pricing|status|support|privacy|terms|refund)(#faq)?$/,
      );
    cleanup();
  }
  expect(new Set(titles).size).toBe(5);
});
