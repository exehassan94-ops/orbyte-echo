type RecordData = { name: string; city: string; sector: string };
type Source = { source: 'Directory' | 'Registry'; observedAt: string };
type Directory = Source & {
  license: 'first-party-synthetic';
  search: (city: string, sector: string, remaining: number) => RecordData[];
};
function fixture(source: Source['source'], observedAt: string, rows: RecordData[]): Directory {
  return {
    source,
    observedAt,
    license: 'first-party-synthetic',
    search(city, sector, remaining) {
      return rows
        .filter(
          (r) => (city === 'All' || r.city === city) && (sector === 'All' || r.sector === sector),
        )
        .slice(0, remaining);
    },
  };
}
// Only first-party fictional records. No network, customer data or paid provider.
const cedar = { name: 'Cedar Demo Market', city: 'Delhi', sector: 'Retail' };
const approved = [
  fixture('Directory', '2026-01-12T05:00:00.000Z', [
    cedar,
    { name: 'Lake Demo Health', city: 'Pune', sector: 'Health' },
    { name: 'River Demo Store', city: 'Mumbai', sector: 'Retail' },
  ]),
  fixture('Registry', '2026-02-09T09:30:00.000Z', [
    cedar,
    { name: 'Grove Demo Clinic', city: 'Delhi', sector: 'Health' },
    { name: 'Bay Demo Care', city: 'Mumbai', sector: 'Health' },
  ]),
];
// One simulation unit per source observation, including duplicate companies.
export function discover(city: string, sector: string, budget: number) {
  if (!Number.isInteger(budget) || budget < 1 || budget > 6)
    throw RangeError('Invalid search allowance');
  const grouped = new Map<string, RecordData & { sources: Source[] }>();
  let used = 0;
  for (const adapter of approved) {
    if (used === budget) break;
    const remaining = budget - used;
    for (const row of adapter.search(city, sector, remaining).slice(0, remaining)) {
      const key = JSON.stringify([row.name, row.city, row.sector]);
      const result = grouped.get(key) ?? { ...row, sources: [] as Source[] };
      result.sources.push({ source: adapter.source, observedAt: adapter.observedAt });
      grouped.set(key, result);
      used++;
    }
  }
  return { used, results: [...grouped.values()] };
}
