import { validProfile, type AssistantVersion } from './assistant.ts';
type Passage = { sourceId: string; kind: 'document' | 'faq'; title: string; text: string };
function validPassage(v: unknown) {
  return (
    closed(v, 4) &&
    isUuid(v.sourceId) &&
    (v.kind === 'document' || v.kind === 'faq') &&
    typeof v.title === 'string' &&
    !!v.title.trim() &&
    [...v.title].length <= 160 &&
    typeof v.text === 'string' &&
    !!v.text.trim() &&
    [...v.text].length <= 600
  );
}
function validRetrieval(v: unknown) {
  return (
    closed(v, 2) &&
    Array.isArray(v.passages) &&
    (v.outcome === 'matches'
      ? v.passages.length > 0 && v.passages.length <= 3 && v.passages.every(validPassage)
      : (v.outcome === 'clarify' || v.outcome === 'handoff') && v.passages.length === 0)
  );
}
type Plan = {
  planId: string;
  tool: 'quote_price' | 'prepare_campaign';
  state: 'ready' | 'denied' | 'awaiting-approval';
  costPaise: number;
  reasons: ('below-minimum' | 'no-tariff' | 'over-spend-cap')[];
  expiresAt: string;
};
type PlanApproval = { planId: string; state: 'approved'; costPaise: number; approvedAt: string };
// A denial or quote never carries a charge, and only a chargeable tool can await approval.
function validPlan(v: unknown) {
  if (!closed(v, 6) || !isUuid(v.planId) || !iso(v.expiresAt) || !Array.isArray(v.reasons))
    return false;
  const quote = v.tool === 'quote_price';
  if (!quote && v.tool !== 'prepare_campaign') return false;
  if (v.state === 'awaiting-approval')
    return !quote && v.reasons.length === 0 && positive(v.costPaise);
  if (v.costPaise !== 0) return false;
  if (v.state === 'ready') return quote && v.reasons.length === 0;
  return (
    v.state === 'denied' &&
    v.reasons.length === 1 &&
    (quote ? ['below-minimum'] : ['no-tariff', 'over-spend-cap']).includes(v.reasons[0] as string)
  );
}
function validAssistant(v: unknown) {
  return (
    closed(v, 5) &&
    isUuid(v.assistantId) &&
    isUuid(v.version) &&
    positive(v.revision) &&
    iso(v.publishedAt) &&
    validProfile(v.profile)
  );
}
import { roles } from './index.ts';
type Role = (typeof roles)[number];
export type AssignedRole = Exclude<Role, 'owner'>;
type Workspace = { id: string; name: string; role: Role };
type Member = { userId: string; role: Role };
type Dashboard = {
  timezone?: string;
  profile: null | {
    name: string;
    industry: string;
    description: string;
    language: string;
    version: string;
  };
  notifications: { id: number; message: string; read: boolean }[];
};
type FakeReceipt = {
  memberLimit: number;
  plan: 'Basic' | 'Premium';
  version: number;
  amountPaise: number;
  interval: 'month';
  simulated: true;
  endsAt: string;
};

type Invoice = Pick<FakeReceipt, 'plan' | 'amountPaise' | 'version' | 'endsAt'> & {
  invoiceId: string;
  startsAt: string;
  minutes: number;
  state: 'paid' | 'due' | 'expired' | 'renewed' | 'cancelled' | 'refunded' | 'grace';
};

const eventKinds = [
  'included',
  'purchased',
  'promotional',
  'hold',
  'settle',
  'release',
  'adjust',
  'expired',
  'refunded',
] as const;
type StatementEntry = {
  kind: (typeof eventKinds)[number];
  cursor: string;
  eventId: string;
  holdId: string | null;
  createdAt: string;
  timezone: string;
  units: number;
  released: number;
  ratePaise: number | null;
  version: number | null;
  balance: number;
};
function validEntry(e: unknown) {
  return (
    closed(e, 11) &&
    eventKinds.some((k) => k === e.kind) &&
    isUuid(e.cursor) &&
    isUuid(e.eventId) &&
    (e.holdId === null || isUuid(e.holdId)) &&
    iso(e.createdAt) &&
    typeof e.timezone === 'string' &&
    e.timezone.length > 0 &&
    Number.isSafeInteger(e.units) &&
    [e.released, e.balance].every((n) => n === 0 || positive(n)) &&
    [e.ratePaise, e.version].every((n) => n === null || positive(n))
  );
}
const stages = ['New', 'Qualified', 'Proposal', 'Won', 'Lost'] as const;
type Stage = (typeof stages)[number];
type Contact = { name: string; email: string; phone: string; company: string };
type Lead = Contact & {
  id: string;
  ownerId: string | null;
  version: string;
  stage: Stage;
  contactAllowed: false;
};
type ImportRow = Contact & {
  row: number;
  status: 'ready' | 'invalid' | 'duplicate';
  error: string;
};
type LeadEvent = Pick<Lead, 'stage' | 'version' | 'ownerId'> & {
  kind: 'Imported' | 'Updated' | 'Unassigned';
  actorId: string | null;
  createdAt: string;
  timezone: string;
};
function contact(v: Record<string, unknown>) {
  return [v.name, v.company, v.email, v.phone].every((field) => typeof field === 'string');
}
function deal(v: Record<string, unknown>) {
  return (
    isUuid(v.version) &&
    (v.ownerId === null || isUuid(v.ownerId)) &&
    stages.some((s) => s === v.stage)
  );
}
function leadPage(v: unknown) {
  return (
    closed(v, 5) &&
    typeof v.hasMore === 'boolean' &&
    positive(v.limit) &&
    (v.used === 0 || positive(v.used)) &&
    Array.isArray(v.owners) &&
    v.owners.every(validMember) &&
    Array.isArray(v.leads) &&
    v.leads.length <= 25 &&
    v.leads.every(
      (l) => closed(l, 9) && contact(l) && deal(l) && isUuid(l.id) && l.contactAllowed === false,
    )
  );
}
function importReport(v: unknown) {
  return (
    closed(v, 2) &&
    (v.imported === 0 || positive(v.imported)) &&
    Array.isArray(v.rows) &&
    v.rows.length <= 100 &&
    v.rows.every(
      (r) =>
        closed(r, 7) &&
        contact(r) &&
        positive(r.row) &&
        typeof r.error === 'string' &&
        (r.status === 'ready' || r.status === 'invalid' || r.status === 'duplicate'),
    )
  );
}
function timeline(v: unknown) {
  return (
    closed(v, 1) &&
    Array.isArray(v.events) &&
    v.events.length <= 100 &&
    v.events.every(
      (e) =>
        closed(e, 7) &&
        deal(e) &&
        iso(e.createdAt) &&
        typeof e.timezone === 'string' &&
        (e.actorId === null || isUuid(e.actorId)) &&
        (e.kind === 'Imported' || e.kind === 'Updated' || e.kind === 'Unassigned'),
    )
  );
}

const reasons = [
  'suppressed',
  'missing-recipient',
  'missing-evidence',
  'withdrawn',
  'expired',
  'evidence-mismatch',
  'manual-review',
  'outside-window',
  'delivery-disabled',
] as const;
const kinds = [
  'preview',
  'granted',
  'withdrawn',
  'suppressed',
  'verify-source',
  'verify-recipient',
  'resolved',
] as const;
type Reasons = (typeof reasons)[number][];
type PolicyEvent = {
  cursor: string;
  kind: (typeof kinds)[number];
  at: string;
  actorId: string;
  channel: string;
  purpose: string;
  scope: string;
  reasons: Reasons;
  source: string | null;
  reference: string | null;
  grantedAt: string | null;
  expiresAt: string | null;
  timezone: string;
  start: string;
  end: string;
};
function validReasons(v: unknown) {
  return Array.isArray(v) && v.every((r) => reasons.includes(r));
}
function policyEvent(e: unknown) {
  return (
    closed(e, 15) &&
    isUuid(e.cursor) &&
    kinds.some((k) => k === e.kind) &&
    iso(e.at) &&
    isUuid(e.actorId) &&
    validReasons(e.reasons) &&
    [e.channel, e.purpose, e.scope, e.timezone, e.start, e.end].every(
      (v) => typeof v === 'string',
    ) &&
    [e.source, e.reference].every((v) => v === null || typeof v === 'string') &&
    [e.grantedAt, e.expiresAt].every((v) => v === null || iso(v))
  );
}
function validTime(t: unknown) {
  return typeof t === 'string' && /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(t);
}
type Recommendation = { note: string; focus: 'booking' | 'follow-up' | 'tour'; version: string };
function validRecommendation(v: unknown) {
  return (
    closed(v, 3) &&
    validText(v.note, 300) &&
    isUuid(v.version) &&
    ['booking', 'follow-up', 'tour'].includes(v.focus as string)
  );
}
type WebsiteReport = {
  recommendation?: Recommendation;
  capturedAt: string;
  status: 'known' | 'conflict' | 'unknown' | 'removed';
  reason: 'none' | 'timeout' | 'missing' | 'removed';
  evidence: {
    page: string;
    observedAt: string;
    quote: string;
    availability: 'online' | 'in-person';
  }[];
};
function validWebsite(v: unknown) {
  if (!closed(v, 4) && !closed(v, 5)) return false;
  if (
    'recommendation' in v
      ? !closed(v, 5) || v.status === 'removed' || !validRecommendation(v.recommendation)
      : !closed(v, 4)
  )
    return false;
  if (!iso(v.capturedAt) || !Array.isArray(v.evidence) || v.evidence.length > 2) return false;
  if (!v.evidence.length)
    return (
      (v.status === 'unknown' && (v.reason === 'missing' || v.reason === 'timeout')) ||
      (v.status === 'removed' && v.reason === 'removed')
    );
  const claims = new Set();
  for (const entry of v.evidence) {
    if (
      !closed(entry, 4) ||
      typeof entry.page !== 'string' ||
      !/^https:\/\/[a-z]+\.example\.test\/[a-z]+$/.test(entry.page) ||
      !iso(entry.observedAt) ||
      !(
        (entry.availability === 'online' && entry.quote === 'Online booking available.') ||
        (entry.availability === 'in-person' && entry.quote === 'In-person booking only.')
      )
    )
      return false;
    claims.add(entry.availability);
  }
  return v.reason === 'none' && v.status === (claims.size > 1 ? 'conflict' : 'known');
}
type DiscoveryRun = {
  requestId: string;
  city: string;
  sector: string;
  budget: string;
  createdAt: string;
  used: number;
  results: {
    name: string;
    city: string;
    sector: string;
    sources: { source: string; observedAt: string }[];
  }[];
};
function validRun(v: unknown) {
  const cities = ['Delhi', 'Pune', 'Mumbai'],
    sectors = ['Retail', 'Health'];
  if (
    !closed(v, 7) ||
    !isUuid(v.requestId) ||
    !iso(v.createdAt) ||
    !['All', ...cities].includes(v.city as string) ||
    !['All', ...sectors].includes(v.sector as string) ||
    typeof v.budget !== 'string' ||
    !/^[1-6]$/.test(v.budget) ||
    !Array.isArray(v.results) ||
    v.results.length > 6
  )
    return false;
  let used = 0;
  for (const row of v.results) {
    if (
      !closed(row, 4) ||
      !validText(row.name, 100) ||
      !cities.includes(row.city as string) ||
      !sectors.includes(row.sector as string) ||
      (v.city !== 'All' && v.city !== row.city) ||
      (v.sector !== 'All' && v.sector !== row.sector) ||
      !Array.isArray(row.sources) ||
      !row.sources.length
    )
      return false;
    const seen = new Set();
    for (const entry of row.sources) {
      if (
        !closed(entry, 2) ||
        !['Directory', 'Registry'].includes(entry.source as string) ||
        seen.has(entry.source) ||
        !iso(entry.observedAt)
      )
        return false;
      seen.add(entry.source);
      used++;
    }
  }
  return v.used === used && used <= Number(v.budget);
}
type Results = {
  Retrieval: { outcome: 'matches' | 'clarify' | 'handoff'; passages: Passage[] };
  Plan: Plan;
  PlanApproval: PlanApproval;
  AssistantVersion: AssistantVersion;
  AssistantList: { limit: number; assistants: AssistantVersion[] };
  Recommendation: Recommendation;
  WebsiteReport: WebsiteReport;
  DiscoveryRun: DiscoveryRun;
  SavedSearches: { searches: DiscoveryRun[] };
  PolicyHistory: { events: PolicyEvent[]; hasMore: boolean };
  Eligibility: {
    start: string;
    end: string;
    reasons: Reasons;
    review: string;
    reviewVersion: string;
    permissionActive: boolean;
    contactAllowed: false;
    suppressed: boolean;
    consentId: string | null;
    expiresAt: string | null;
    timezone: string;
  };
  LeadPage: { leads: Lead[]; owners: Member[]; hasMore: boolean; limit: number; used: number };
  ImportReport: { rows: ImportRow[]; imported: number };
  LeadTimeline: { events: LeadEvent[] };
  WalletStatement: { entries: StatementEntry[]; hasMore: boolean };
  WalletSummary: {
    available: number;
    held: number;
    spentPaise: number;
    reservedPaise: number;
    limitPaise: number;
    threshold: number;
    reviewCount: number;
    canBuy: boolean;
    version: string;
    invoices: {
      requestId: string;
      invoiceId: string;
      amountPaise: number;
      minutes: number;
      createdAt: string;
    }[];
  };
  Invoices: { invoices: Invoice[] };
  FakeReceipt: FakeReceipt;
  Sandbox: { status: 'pending' | 'verified' | 'failed'; url?: string };
  Subscription: {
    sandbox?: 'ready' | 'pending' | 'unavailable';
    members: number;
    graceEndsAt?: string;
    subscription: FakeReceipt | null;
  };
  Dashboard: Dashboard;
  Workspace: Workspace;
  WorkspaceList: { workspaces: Workspace[] };
  MemberList: { members: Member[] };
  Accepted: { status: 'ok' };
};
function isUuid(value: unknown) {
  return typeof value === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value);
}
export function uuid(value: string) {
  if (!isUuid(value)) throw new Error('Invalid UUID');
  return value;
}
function closed(value: unknown, size: number): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && Object.keys(value).length === size;
}
function validRole(value: unknown) {
  return roles.some((role) => role === value);
}
export function roleQuery(role: Role) {
  if (!validRole(role)) throw new Error('Invalid role');
  return '?role=' + encodeURIComponent(role);
}
function validWorkspace(value: unknown) {
  return (
    closed(value, 3) &&
    isUuid(value.id) &&
    validRole(value.role) &&
    typeof value.name === 'string' &&
    !/[\p{Cc}\p{Cs}]/u.test(value.name) &&
    value.name === value.name.trim() &&
    value.name.length > 0 &&
    [...value.name].length <= 100
  );
}
function validMember(value: unknown) {
  return closed(value, 2) && isUuid(value.userId) && validRole(value.role);
}
function validText(value: unknown, limit: number, multiline = false) {
  if (typeof value !== 'string' || !value || value !== value.trim() || [...value].length > limit)
    return false;
  return !/[\p{Cc}\p{Cs}]/u.test(multiline ? value.replace(/[\r\n]/g, '') : value);
}
function validDashboard(value: unknown) {
  if (!closed(value, 2) && !closed(value, 3)) return false;
  if ('timezone' in value) {
    if (typeof value.timezone !== 'string') return false;
    try {
      new Intl.DateTimeFormat('en-IN', { timeZone: value.timezone });
    } catch {
      return false;
    }
  } else if (!closed(value, 2)) return false;
  const { profile, notifications } = value;
  if (
    profile !== null &&
    !(
      closed(profile, 5) &&
      isUuid(profile.version) &&
      validText(profile.name, 100) &&
      validText(profile.industry, 100) &&
      validText(profile.description, 500, true) &&
      ['English', 'Hindi', 'Hinglish'].includes(profile.language as string)
    )
  )
    return false;
  if (!Array.isArray(notifications) || notifications.length > 50) return false;
  let previous = 2147483648;
  for (const item of notifications) {
    if (
      !closed(item, 3) ||
      typeof item.id !== 'number' ||
      !Number.isInteger(item.id) ||
      item.id <= 0 ||
      item.id >= previous ||
      !validText(item.message, 160) ||
      typeof item.read !== 'boolean'
    )
      return false;
    previous = item.id;
  }
  return true;
}

function positive(value: unknown) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}
function iso(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString() === value
  );
}
function priced(v: Record<string, unknown>) {
  return (
    positive(v.version) &&
    iso(v.endsAt) &&
    ((v.plan === 'Basic' && v.amountPaise === 39900) ||
      (v.plan === 'Premium' && v.amountPaise === 59900))
  );
}
function validReceipt(v: unknown): v is FakeReceipt {
  return (
    closed(v, 7) &&
    positive(v.memberLimit) &&
    v.simulated === true &&
    v.interval === 'month' &&
    priced(v)
  );
}
function validInvoice(v: unknown) {
  return (
    closed(v, 8) &&
    isUuid(v.invoiceId) &&
    typeof v.state === 'string' &&
    ['paid', 'due', 'expired', 'renewed', 'cancelled', 'refunded', 'grace'].includes(v.state) &&
    iso(v.startsAt) &&
    typeof v.endsAt === 'string' &&
    v.startsAt < v.endsAt &&
    positive(v.minutes) &&
    priced(v)
  );
}

function validPack(v: unknown) {
  return (
    closed(v, 5) &&
    isUuid(v.invoiceId) &&
    isUuid(v.requestId) &&
    v.amountPaise === 1000 &&
    v.minutes === 10 &&
    iso(v.createdAt)
  );
}
function validWallet(v: unknown) {
  return (
    closed(v, 10) &&
    [
      v.available,
      v.held,
      v.spentPaise,
      v.reservedPaise,
      v.limitPaise,
      v.threshold,
      v.reviewCount,
    ].every((n) => n === 0 || positive(n)) &&
    typeof v.canBuy === 'boolean' &&
    (v.version === '' || isUuid(v.version)) &&
    Array.isArray(v.invoices) &&
    v.invoices.every(validPack)
  );
}
const validate = {
  Retrieval: validRetrieval,
  Plan: validPlan,
  PlanApproval: (v: unknown) =>
    closed(v, 4) &&
    isUuid(v.planId) &&
    v.state === 'approved' &&
    positive(v.costPaise) &&
    iso(v.approvedAt),
  AssistantVersion: validAssistant,
  AssistantList: (v: unknown) =>
    closed(v, 2) &&
    positive(v.limit) &&
    Array.isArray(v.assistants) &&
    v.assistants.every(validAssistant),
  Recommendation: validRecommendation,
  WebsiteReport: validWebsite,
  DiscoveryRun: validRun,
  SavedSearches: (v: unknown) =>
    closed(v, 1) &&
    Array.isArray(v.searches) &&
    v.searches.length <= 20 &&
    v.searches.every(validRun),
  PolicyHistory: (v: unknown) =>
    closed(v, 2) &&
    typeof v.hasMore === 'boolean' &&
    Array.isArray(v.events) &&
    v.events.length <= 25 &&
    v.events.every(policyEvent),
  Eligibility: (v: unknown) =>
    closed(v, 11) &&
    validTime(v.start) &&
    validTime(v.end) &&
    validReasons(v.reasons) &&
    Array.isArray(v.reasons) &&
    v.reasons.includes('delivery-disabled') &&
    (v.review === '' || v.review === 'verify-source' || v.review === 'verify-recipient') &&
    ((v.reviewVersion === '' && v.review === '') || isUuid(v.reviewVersion)) &&
    v.contactAllowed === false &&
    typeof v.suppressed === 'boolean' &&
    typeof v.timezone === 'string' &&
    (v.permissionActive === true
      ? !v.suppressed && isUuid(v.consentId) && iso(v.expiresAt)
      : v.permissionActive === false && v.consentId === null && v.expiresAt === null),
  LeadPage: leadPage,
  ImportReport: importReport,
  LeadTimeline: timeline,
  WalletStatement: (v: unknown) =>
    closed(v, 2) &&
    typeof v.hasMore === 'boolean' &&
    Array.isArray(v.entries) &&
    v.entries.length <= 25 &&
    v.entries.every(validEntry),
  WalletSummary: validWallet,
  Invoices: (value: unknown) =>
    closed(value, 1) && Array.isArray(value.invoices) && value.invoices.every(validInvoice),
  FakeReceipt: validReceipt,

  Sandbox: (v: unknown) =>
    closed(v, 1)
      ? v.status === 'pending' || v.status === 'failed' || v.status === 'verified'
      : closed(v, 2) &&
        v.status === 'pending' &&
        typeof v.url === 'string' &&
        /^https:\/\/rzp\.io\/(?:rzp\/|i\/)?[a-zA-Z0-9_-]+$/.test(v.url),
  Subscription: (v: unknown) => {
    if (!v || typeof v !== 'object') return false;
    const { sandbox, ...rest } = v as Record<string, unknown>;
    if (
      sandbox !== undefined &&
      sandbox !== 'ready' &&
      sandbox !== 'pending' &&
      sandbox !== 'unavailable'
    )
      return false;
    if (Object.keys(rest).length === 2)
      return (
        positive(rest.members) && (rest.subscription === null || validReceipt(rest.subscription))
      );
    return (
      closed(rest, 3) &&
      positive(rest.members) &&
      validReceipt(rest.subscription) &&
      iso(rest.graceEndsAt) &&
      rest.graceEndsAt > rest.subscription.endsAt
    );
  },
  Dashboard: validDashboard,
  Workspace: validWorkspace,
  WorkspaceList: (data: unknown) =>
    closed(data, 1) && Array.isArray(data.workspaces) && data.workspaces.every(validWorkspace),
  MemberList: (data: unknown) =>
    closed(data, 1) && Array.isArray(data.members) && data.members.every(validMember),
  Accepted: (data: unknown) => closed(data, 1) && data.status === 'ok',
};
export async function requestWorkspace<K extends keyof Results>(
  method: string,
  path: string,
  bearer: string,
  signal: AbortSignal,
  result: K,
  body?: object,
): Promise<Results[K]> {
  const response = await fetch(path, {
    method,
    signal,
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    headers: {
      Authorization: 'Bearer ' + bearer,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (response.status !== 200)
    throw Object.assign(new Error('Workspace request failed'), { status: response.status });
  const data: unknown = await response.json();
  if (!validate[result](data)) throw new Error('Invalid workspace response');
  return data as Results[K];
}
