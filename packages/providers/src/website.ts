// First-party synthetic page text. Only these snapshots can be examined.
// A timeout is a simulated provider outcome. Nothing here accepts a URL or executes markup.
type Snapshot = { page: string; observedAt: string; text: string };
const snapshots = new Map<string, Snapshot[] | 'timeout'>([
  [
    'Cedar Demo Market',
    [
      {
        page: 'https://cedar.example.test/book',
        observedAt: '2026-01-12T05:00:00.000Z',
        text: 'Visit our store. Online booking available.',
      },
      {
        page: 'https://cedar.example.test/faq',
        observedAt: '2026-02-09T09:30:00.000Z',
        text: 'In-person booking only. See our counter for details.',
      },
    ],
  ],
  ['Lake Demo Health', 'timeout'],
  [
    'Grove Demo Clinic',
    [
      {
        page: 'https://grove.example.test/appointments',
        observedAt: '2026-01-14T11:00:00.000Z',
        text: 'Online booking available.',
      },
    ],
  ],
  [
    'Bay Demo Care',
    [
      {
        page: 'https://bay.example.test/contact',
        observedAt: '2026-01-15T05:00:00.000Z',
        text: 'Contact our reception.',
      },
    ],
  ],
]);
const claims = new Map([
  ['Online booking available.', 'online'],
  ['In-person booking only.', 'in-person'],
]);
export function analyzeWebsite(name: string) {
  const pages = snapshots.get(name);
  if (pages === 'timeout') return { status: 'unknown', reason: 'timeout', evidence: [] };
  const evidence = [];
  for (const { page, observedAt, text } of pages ?? []) {
    for (const quote of text.split(/(?<=\.)\s+/)) {
      const availability = claims.get(quote);
      if (availability) evidence.push({ page, observedAt, quote, availability });
    }
  }
  if (!evidence.length) return { status: 'unknown', reason: 'missing', evidence };
  const conflict = new Set(evidence.map((e) => e.availability)).size > 1;
  return { status: conflict ? 'conflict' : 'known', reason: 'none', evidence };
}
