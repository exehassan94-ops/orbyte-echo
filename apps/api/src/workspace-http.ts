import { validProfile, type AssistantProfile } from '@orbyte-echo/contracts';
import type { WalletAction } from './wallet.js';
import { features } from './quotas.js';
import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Inject,
  Req,
  Header,
  HttpCode,
  HttpException,
} from '@nestjs/common';
type Operation =
  | 'assistants'
  | 'publishAssistant'
  | 'retrieve'
  | 'assistantVersion'
  | 'planCommand'
  | 'approvePlan'
  | 'saveRecommendation'
  | 'website'
  | 'discover'
  | 'savedSearches'
  | 'policyHistory'
  | 'reviewLead'
  | 'eligibility'
  | 'grantConsent'
  | 'withdrawConsent'
  | 'suppress'
  | 'leads'
  | 'timeline'
  | 'importLeads'
  | 'updateLead'
  | 'walletEntries'
  | 'walletSummary'
  | 'topUp'
  | 'saveLimits'
  | 'startSandbox'
  | 'verifySandbox'
  | 'checkout'
  | 'invoices'
  | 'cancelSubscription'
  | 'subscription'
  | 'entitlement'
  | 'dashboard'
  | 'saveProfile'
  | 'updateNotifications'
  | 'search'
  | 'export'
  | 'list'
  | 'create'
  | 'members'
  | 'invite'
  | 'accept'
  | 'revoke'
  | 'remove'
  | 'changeRole';
export type Command = {
  assistantId?: string;
  planId?: string;
  tool?: string;
  amount?: string;
  query?: string;
  revision?: string;
  profile?: AssistantProfile;
  note?: string;
  focus?: string;
  position?: string;
  operation?: string;
  city?: string;
  sector?: string;
  budget?: string;
  review?: string;
  channel?: string;
  purpose?: string;
  scope?: string;
  source?: string;
  reference?: string;
  grantedAt?: string;
  expiresAt?: string;
  consentId?: string;
  csv?: string;
  mode?: string;
  ownerId?: string;
  stage?: string;
  leadId?: string;
  before?: string;
  op: Operation;
  limitPaise?: string;
  threshold?: string;
  plan: string;
  requestId: string;
  feature: string;
  bearer: string;
  id: string;
  userId: string;
  name: string;
  role: string;
  email: string;
  token: string;
  industry: string;
  language: string;
  description: string;
  version: string;
  action: string;
  through: string;
};
export type WorkspaceHandler = ((command: Command) => Promise<object | 401 | 403 | 409>) & {
  wallet?: (bearer: string, id: string, action: WalletAction) => Promise<object | 401 | 403 | 409>;
  webhook?: (raw: Buffer, signature: string) => Promise<number>;
  authorize?: (bearer: string, id: string) => Promise<boolean>;
  publish?: (id: string) => Promise<void>;
  close?: () => Promise<void>;
};
export const workspaceService = Symbol('workspaces');
type Request = {
  query: Record<string, unknown>;
  params: { assistantId?: string; planId?: string; leadId?: string; id?: string; userId?: string };
  body?: unknown;
  headers: { authorization?: string };
  ip: string;
};
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const matchFields = ['leadId', 'channel', 'purpose', 'scope'];
const fields = {
  assistants: [],
  publishAssistant: ['version', 'profile'],
  retrieve: ['version', 'query'],
  assistantVersion: ['revision'],
  planCommand: ['version', 'tool', 'amount'],
  approvePlan: ['version'],
  saveRecommendation: ['requestId', 'position', 'note', 'focus', 'version'],
  website: ['requestId', 'position', 'operation'],
  discover: ['requestId', 'city', 'sector', 'budget'],
  savedSearches: [],
  policyHistory: [],
  reviewLead: ['leadId', 'review', 'version'],
  eligibility: matchFields,
  grantConsent: [...matchFields, 'source', 'reference', 'grantedAt', 'expiresAt'],
  withdrawConsent: ['leadId', 'consentId'],
  suppress: ['leadId'],
  leads: [],
  timeline: [],
  importLeads: ['csv', 'mode'],
  updateLead: ['ownerId', 'stage', 'version'],
  walletEntries: [],
  walletSummary: [],
  topUp: ['requestId'],
  saveLimits: ['limitPaise', 'threshold', 'version'],
  startSandbox: ['plan', 'interval', 'requestId'],
  verifySandbox: [],
  checkout: ['plan', 'interval', 'requestId'],
  invoices: [],
  cancelSubscription: ['invoiceId'],
  subscription: [],
  entitlement: ['feature'],
  dashboard: [],
  saveProfile: ['name', 'industry', 'language', 'description', 'version'],
  updateNotifications: ['action', 'through'],
  search: ['role'],
  export: [],
  list: [],
  create: ['name'],
  members: [],
  invite: ['email', 'role'],
  accept: ['token'],
  remove: [],
  changeRole: ['role'],
  revoke: ['email'],
};
function reject(code: number): never {
  throw new HttpException({ status: 'error' }, code);
}
function parse(op: Operation, req: Request): Command {
  const bearer = /^Bearer ([\w-]{43})$/i.exec(req.headers.authorization ?? '')?.[1];
  if (!bearer) reject(401);
  const { id = '', userId = '' } = req.params;
  if ((id && !uuid.test(id)) || (userId && !uuid.test(userId))) reject(400);
  if (req.params.leadId && !uuid.test(req.params.leadId)) reject(400);
  let before: string | undefined;
  if (op !== 'search' && Object.keys(req.query).length) {
    const value = req.query.before;
    if (
      (op !== 'walletEntries' && op !== 'policyHistory' && op !== 'leads') ||
      Object.keys(req.query).length !== 1 ||
      typeof value !== 'string' ||
      !uuid.test(value)
    )
      reject(400);
    before = value;
  }
  const body = op === 'search' ? req.query : req.body === undefined ? {} : req.body;
  if (
    !body ||
    typeof body !== 'object' ||
    Array.isArray(body) ||
    Object.keys(body).length !== fields[op].length
  )
    reject(400);
  const assistantId = req.params.assistantId;
  if (assistantId && !uuid.test(assistantId)) reject(400);
  const planId = req.params.planId;
  if (planId && !uuid.test(planId)) reject(400);
  const profile = (body as Record<string, unknown>).profile;
  const data = body as Record<string, string>;
  for (const field of fields[op]) {
    if (field === 'profile') {
      if (!validProfile(profile)) reject(400);
      continue;
    }
    const value = data[field];
    if (typeof value !== 'string') reject(400);
    if (
      (field === 'name' || field === 'industry') &&
      (!value.trim() || [...value.trim()].length > 100 || /[\p{Cc}\p{Cs}]/u.test(value))
    )
      reject(400);
    if (
      field === 'email' &&
      (value.length > 254 || !/^[a-z0-9_+.-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(value))
    )
      reject(400);
    if (
      field === 'role' &&
      !(op === 'search' && value === 'owner') &&
      !['administrator', 'manager', 'sales', 'analyst', 'billing'].includes(value)
    )
      reject(400);
    if (
      field === 'description' &&
      (!value.trim() ||
        [...value.trim()].length > 500 ||
        /[\p{Cc}\p{Cs}]/u.test(value.replace(/[\r\n]/g, '')))
    )
      reject(400);

    if (
      (field === 'limitPaise' || field === 'threshold') &&
      (!/^(0|[1-9]\d{0,8})$/.test(value) ||
        Number(value) > (field === 'threshold' ? 1000000 : 100000000))
    )
      reject(400);
    if (field === 'operation' && !['analyze', 'remove'].includes(value)) reject(400);
    if (
      field === 'note' &&
      (!value.trim() ||
        value !== value.trim() ||
        [...value].length > 300 ||
        /[\p{Cc}\p{Cs}]/u.test(value))
    )
      reject(400);
    if (field === 'focus' && !['booking', 'follow-up', 'tour'].includes(value)) reject(400);
    if (
      field === 'query' &&
      (!/[\p{L}\p{N}]/u.test(value) || /[\p{Cc}\p{Cs}]/u.test(value) || [...value].length > 120)
    )
      reject(400);
    if (
      field === 'version' &&
      (op === 'retrieve' || op === 'planCommand' || op === 'approvePlan') &&
      !uuid.test(value)
    )
      reject(400);
    if (field === 'tool' && !['quote_price', 'prepare_campaign'].includes(value)) reject(400);
    if (
      field === 'amount' &&
      !(data.tool === 'quote_price' ? /^[1-9]\d{0,8}$/ : /^[1-9]\d{0,2}$/).test(value)
    )
      reject(400);
    if (field === 'amount' && data.tool === 'prepare_campaign' && Number(value) > 500) reject(400);
    if (field === 'revision' && !/^[1-9]\d{0,8}$/.test(value)) reject(400);
    if (field === 'position' && !/^[0-5]$/.test(value)) reject(400);
    if (field === 'city' && !['All', 'Delhi', 'Pune', 'Mumbai'].includes(value)) reject(400);
    if (field === 'sector' && !['All', 'Retail', 'Health'].includes(value)) reject(400);
    if (field === 'budget' && !/^[1-6]$/.test(value)) reject(400);
    if (field === 'csv' && (!value.trim() || Buffer.byteLength(value) > 32768)) reject(400);
    if (field === 'mode' && !['preview', 'commit'].includes(value)) reject(400);

    if ((field === 'leadId' || field === 'consentId') && !uuid.test(value)) reject(400);
    if (field === 'channel' && !['voice', 'email'].includes(value)) reject(400);
    if (field === 'purpose' && !['sales', 'follow-up'].includes(value)) reject(400);
    if (field === 'review' && !['verify-source', 'verify-recipient', 'resolved'].includes(value))
      reject(400);
    if (field === 'scope' && !['demo', 'quote'].includes(value)) reject(400);
    if (field === 'source' && !['signed-form', 'verified-opt-in'].includes(value)) reject(400);
    if (field === 'reference' && !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,95}$/.test(value)) reject(400);
    if (
      (field === 'grantedAt' || field === 'expiresAt') &&
      (value.startsWith('0000') ||
        value.length !== 24 ||
        !Number.isFinite(Date.parse(value)) ||
        new Date(value).toISOString() !== value)
    )
      reject(400);
    if (field === 'stage' && !['New', 'Qualified', 'Proposal', 'Won', 'Lost'].includes(value))
      reject(400);
    if ((field === 'ownerId' || (field === 'version' && op === 'updateLead')) && !uuid.test(value))
      reject(400);
    if (field === 'plan' && value !== 'Basic' && value !== 'Premium') reject(400);
    if (field === 'interval' && value !== 'month') reject(400);
    if ((field === 'requestId' || field === 'invoiceId') && !uuid.test(value)) reject(400);
    if (field === 'feature' && !features.includes(value)) reject(400);
    if (field === 'language' && !['English', 'Hindi', 'Hinglish'].includes(value)) reject(400);
    if (field === 'version' && value !== '' && !uuid.test(value)) reject(400);
    if (field === 'action' && value !== 'read' && value !== 'clear') reject(400);
    if (field === 'through' && (!/^[1-9]\d{0,9}$/.test(value) || Number(value) > 2147483647))
      reject(400);
    if (field === 'token' && !/^[\w-]{43}$/.test(value)) reject(400);
  }
  return {
    op,
    ...(assistantId ? { assistantId } : {}),
    ...(planId ? { planId: planId.toLowerCase() } : {}),
    ...(op === 'planCommand' ? { tool: data.tool!, amount: data.amount! } : {}),
    ...(op === 'publishAssistant' ? { profile: profile as AssistantProfile } : {}),
    ...(op === 'retrieve' ? { query: data.query! } : {}),
    ...(op === 'assistantVersion' ? { revision: data.revision! } : {}),
    ...(op === 'saveRecommendation'
      ? { position: data.position!, note: data.note!, focus: data.focus! }
      : {}),
    ...(op === 'website' ? { position: data.position!, operation: data.operation! } : {}),
    ...(op === 'discover' ? { city: data.city!, sector: data.sector!, budget: data.budget! } : {}),
    leadId: req.params.leadId ?? data.leadId ?? '',
    channel: data.channel ?? '',
    purpose: data.purpose ?? '',
    scope: data.scope ?? '',
    source: data.source ?? '',
    reference: data.reference ?? '',
    grantedAt: data.grantedAt ?? '',
    expiresAt: data.expiresAt ?? '',
    review: data.review ?? '',
    consentId: data.consentId ?? '',
    csv: data.csv ?? '',
    mode: data.mode ?? '',
    ownerId: data.ownerId ?? '',
    stage: data.stage ?? '',
    ...(before ? { before } : {}),
    limitPaise: data.limitPaise ?? '',
    threshold: data.threshold ?? '',
    plan: data.plan ?? '',
    requestId: data.requestId ?? data.invoiceId ?? '',
    feature: data.feature ?? '',
    bearer,
    id: id.toLowerCase(),
    userId: userId.toLowerCase(),
    email: data.email?.toLowerCase() ?? '',
    name: data.name?.trim() ?? '',
    role: data.role ?? '',
    industry: data.industry?.trim() ?? '',
    language: data.language ?? '',
    description: data.description?.trim() ?? '',
    version: data.version ?? '',
    action: data.action ?? '',
    through: data.through ?? '',
    token: data.token ?? '',
  };
}
@Controller('api/v1/workspaces')
export class WorkspaceController {
  constructor(@Inject(workspaceService) private readonly run: WorkspaceHandler) {}
  private until = Date.now() + 60000;
  private readonly counts = new Map<string, number>();
  private async dispatch(op: Operation, req: Request) {
    if (Date.now() >= this.until) {
      this.counts.clear();
      this.until = Date.now() + 60000;
    }
    const key = req.ip + op;
    const count = (this.counts.get(key) ?? 0) + 1;
    this.counts.set(key, count);
    if (count > 30) reject(429);
    const command = parse(op, req);
    let result;
    try {
      result = await this.run(command);
    } catch {
      reject(503);
    }
    return typeof result === 'number' ? reject(result) : result;
  }

  @Post(':id/assistants/:assistantId/retrieve')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  retrieve(@Req() req: Request) {
    return this.dispatch('retrieve', req);
  }
  @Get(':id/assistants')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  assistants(@Req() req: Request) {
    return this.dispatch('assistants', req);
  }
  @Post(':id/assistants/:assistantId/publish')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  publishAssistant(@Req() req: Request) {
    return this.dispatch('publishAssistant', req);
  }
  @Post(':id/assistants/:assistantId/plans')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  planCommand(@Req() req: Request) {
    return this.dispatch('planCommand', req);
  }
  @Post(':id/assistants/:assistantId/plans/:planId/approve')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  approvePlan(@Req() req: Request) {
    return this.dispatch('approvePlan', req);
  }
  @Post(':id/assistants/:assistantId/history')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  assistantVersion(@Req() req: Request) {
    return this.dispatch('assistantVersion', req);
  }
  @Post(':id/discovery/recommendation')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  saveRecommendation(@Req() req: Request) {
    return this.dispatch('saveRecommendation', req);
  }
  @Post(':id/discovery/website')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  website(@Req() req: Request) {
    return this.dispatch('website', req);
  }
  @Get(':id/discovery')
  @Header('Cache-Control', 'no-store')
  savedSearches(@Req() req: Request) {
    return this.dispatch('savedSearches', req);
  }
  @Post(':id/discovery')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  discover(@Req() req: Request) {
    return this.dispatch('discover', req);
  }
  @Get(':id/leads/:leadId/policy-history')
  @Header('Cache-Control', 'no-store')
  policyHistory(@Req() req: Request) {
    return this.dispatch('policyHistory', req);
  }
  @Post(':id/eligibility/reviews')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  reviewLead(@Req() req: Request) {
    return this.dispatch('reviewLead', req);
  }
  @Post(':id/eligibility/preview')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  eligibility(@Req() req: Request) {
    return this.dispatch('eligibility', req);
  }
  @Post(':id/consents')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  grantConsent(@Req() req: Request) {
    return this.dispatch('grantConsent', req);
  }
  @Post(':id/consents/withdrawals')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  withdrawConsent(@Req() req: Request) {
    return this.dispatch('withdrawConsent', req);
  }
  @Post(':id/suppressions')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  suppress(@Req() req: Request) {
    return this.dispatch('suppress', req);
  }
  @Get(':id/leads')
  @Header('Cache-Control', 'no-store')
  leads(@Req() req: Request) {
    return this.dispatch('leads', req);
  }
  @Post(':id/leads/imports')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  importLeads(@Req() req: Request) {
    return this.dispatch('importLeads', req);
  }
  @Patch(':id/leads/:leadId')
  @Header('Cache-Control', 'no-store')
  updateLead(@Req() req: Request) {
    return this.dispatch('updateLead', req);
  }
  @Get(':id/leads/:leadId/timeline')
  @Header('Cache-Control', 'no-store')
  timeline(@Req() req: Request) {
    return this.dispatch('timeline', req);
  }
  @Get(':id/wallet/entries')
  @Header('Cache-Control', 'no-store')
  walletEntries(@Req() req: Request) {
    return this.dispatch('walletEntries', req);
  }
  @Get(':id/wallet')
  @Header('Cache-Control', 'no-store')
  walletSummary(@Req() req: Request) {
    return this.dispatch('walletSummary', req);
  }
  @Post(':id/wallet/top-ups')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  topUp(@Req() req: Request) {
    return this.dispatch('topUp', req);
  }
  @Patch(':id/wallet/limits')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  saveLimits(@Req() req: Request) {
    return this.dispatch('saveLimits', req);
  }
  @Post(':id/sandbox')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  startSandbox(@Req() req: Request) {
    return this.dispatch('startSandbox', req);
  }
  @Post(':id/sandbox/verify')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  verifySandbox(@Req() req: Request) {
    return this.dispatch('verifySandbox', req);
  }
  @Post(':id/checkout')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  checkout(@Req() req: Request) {
    return this.dispatch('checkout', req);
  }
  @Post(':id/entitlements')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  entitlement(@Req() req: Request) {
    return this.dispatch('entitlement', req);
  }

  @Get(':id/invoices')
  @Header('Cache-Control', 'no-store')
  invoices(@Req() req: Request) {
    return this.dispatch('invoices', req);
  }
  @Post(':id/cancel')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  cancelSubscription(@Req() req: Request) {
    return this.dispatch('cancelSubscription', req);
  }
  @Get(':id/subscription')
  @Header('Cache-Control', 'no-store')
  subscription(@Req() req: Request) {
    return this.dispatch('subscription', req);
  }
  @Get(':id/dashboard')
  @Header('Cache-Control', 'no-store')
  dashboard(@Req() req: Request) {
    return this.dispatch('dashboard', req);
  }
  @Patch(':id/profile')
  @Header('Cache-Control', 'no-store')
  saveProfile(@Req() req: Request) {
    return this.dispatch('saveProfile', req);
  }
  @Post(':id/notifications')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  updateNotifications(@Req() req: Request) {
    return this.dispatch('updateNotifications', req);
  }
  @Get()
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  list(@Req() req: Request) {
    return this.dispatch('list', req);
  }
  @Post()
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  create(@Req() req: Request) {
    return this.dispatch('create', req);
  }
  @Get(':id/members/search')
  @Header('Cache-Control', 'no-store')
  search(@Req() req: Request) {
    return this.dispatch('search', req);
  }
  @Get(':id/members/export')
  @Header('Cache-Control', 'no-store')
  exportMembers(@Req() req: Request) {
    return this.dispatch('export', req);
  }
  @Get(':id/members')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  members(@Req() req: Request) {
    return this.dispatch('members', req);
  }
  @Post(':id/invitations')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  invite(@Req() req: Request) {
    return this.dispatch('invite', req);
  }
  @Post('accept')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  accept(@Req() req: Request) {
    return this.dispatch('accept', req);
  }
  @Delete(':id/members/:userId')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  remove(@Req() req: Request) {
    return this.dispatch('remove', req);
  }
  @Patch(':id/members/:userId')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  changeRole(@Req() req: Request) {
    return this.dispatch('changeRole', req);
  }
  @Delete(':id/invitations')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  revoke(@Req() req: Request) {
    return this.dispatch('revoke', req);
  }
}
