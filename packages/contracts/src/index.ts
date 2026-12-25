// Generated from openapi.json by pnpm generate.
import type { AssistantProfile } from './assistant.ts';
export type { AssistantProfile, AssistantVersion } from './assistant.ts';
export { validProfile } from './assistant.ts';
import { requestIdentity } from './identity.ts';
import { requestWorkspace, roleQuery, uuid, type AssignedRole } from './workspaces.ts';
import { probe } from './probe.ts';

export async function checkHealth(signal: AbortSignal) {
  const [live, ready] = await Promise.all([
    probe(signal, '/health/live', 'live'),
    probe(signal, '/health/ready', 'ready'),
  ]);
  return { live, ready };
}

export const auth = {
  register(body: { email: string; password: string }, signal: AbortSignal) {
    return requestIdentity('/api/v1/auth/register', body, 'Accepted', signal);
  },
  verify(body: { token: string; password: string }, signal: AbortSignal) {
    return requestIdentity('/api/v1/auth/verify', body, 'Accepted', signal);
  },
  sessions(body: { email: string; password: string; otp?: string }, signal: AbortSignal) {
    return requestIdentity('/api/v1/auth/sessions', body, 'Session', signal);
  },
  rotate(bearer: string, signal: AbortSignal) {
    return requestIdentity('/api/v1/auth/rotate', {}, 'Session', signal, bearer);
  },
  logout(bearer: string, signal: AbortSignal) {
    return requestIdentity('/api/v1/auth/logout', {}, 'Accepted', signal, bearer);
  },
  forgot(body: { email: string }, signal: AbortSignal) {
    return requestIdentity('/api/v1/auth/forgot', body, 'Accepted', signal);
  },
  reset(body: { token: string; password: string }, signal: AbortSignal) {
    return requestIdentity('/api/v1/auth/reset', body, 'Accepted', signal);
  },
};

export const roles = ["owner","administrator","manager","sales","analyst","billing"] as const;
export const workspaces = {
  list(bearer: string, signal: AbortSignal) {
    return requestWorkspace("GET", "/api/v1/workspaces", bearer, signal, "WorkspaceList");
  },
  create(bearer: string, body: { name: string }, signal: AbortSignal) {
    return requestWorkspace("POST", "/api/v1/workspaces", bearer, signal, "Workspace", body);
  },
  members(bearer: string, id: string, signal: AbortSignal) {
    return requestWorkspace("GET", "/api/v1/workspaces/" + uuid(id) + "/members", bearer, signal, "MemberList");
  },
  invite(bearer: string, id: string, body: { email: string; role: AssignedRole }, signal: AbortSignal) {
    return requestWorkspace("POST", "/api/v1/workspaces/" + uuid(id) + "/invitations", bearer, signal, "Accepted", body);
  },
  revoke(bearer: string, id: string, body: { email: string }, signal: AbortSignal) {
    return requestWorkspace("DELETE", "/api/v1/workspaces/" + uuid(id) + "/invitations", bearer, signal, "Accepted", body);
  },
  accept(bearer: string, body: { token: string }, signal: AbortSignal) {
    return requestWorkspace("POST", "/api/v1/workspaces/accept", bearer, signal, "Accepted", body);
  },
  remove(bearer: string, id: string, userId: string, signal: AbortSignal) {
    return requestWorkspace("DELETE", "/api/v1/workspaces/" + uuid(id) + "/members/" + uuid(userId), bearer, signal, "Accepted");
  },
  changeRole(bearer: string, id: string, userId: string, body: { role: AssignedRole }, signal: AbortSignal) {
    return requestWorkspace("PATCH", "/api/v1/workspaces/" + uuid(id) + "/members/" + uuid(userId), bearer, signal, "Accepted", body);
  },
  search(bearer: string, id: string, role: (typeof roles)[number], signal: AbortSignal) {
    return requestWorkspace("GET", "/api/v1/workspaces/" + uuid(id) + "/members/search" + roleQuery(role), bearer, signal, "MemberList");
  },
  export(bearer: string, id: string, signal: AbortSignal) {
    return requestWorkspace("GET", "/api/v1/workspaces/" + uuid(id) + "/members/export", bearer, signal, "MemberList");
  },
  dashboard(bearer: string, id: string, signal: AbortSignal) {
    return requestWorkspace("GET", "/api/v1/workspaces/" + uuid(id) + "/dashboard", bearer, signal, "Dashboard");
  },
  saveProfile(bearer: string, id: string, body: { name: string; industry: string; description: string; language: string; version: string }, signal: AbortSignal) {
    return requestWorkspace("PATCH", "/api/v1/workspaces/" + uuid(id) + "/profile", bearer, signal, "Accepted", body);
  },
  updateNotifications(bearer: string, id: string, body: { action: "read" | "clear"; through: string }, signal: AbortSignal) {
    return requestWorkspace("POST", "/api/v1/workspaces/" + uuid(id) + "/notifications", bearer, signal, "Accepted", body);
  },
  checkout(bearer: string, id: string, body: { plan: "Basic" | "Premium"; interval: "month"; requestId: string }, signal: AbortSignal) {
    return requestWorkspace("POST", "/api/v1/workspaces/" + uuid(id) + "/checkout", bearer, signal, "FakeReceipt", body);
  },
  subscription(bearer: string, id: string, signal: AbortSignal) {
    return requestWorkspace("GET", "/api/v1/workspaces/" + uuid(id) + "/subscription", bearer, signal, "Subscription");
  },
  entitlement(bearer: string, id: string, body: { feature: "crm" | "discovery" | "hinglish" | "calendar" | "email" | "csv" | "advancedReporting" | "workflows" | "whatsapp" | "api" | "webhooks" }, signal: AbortSignal) {
    return requestWorkspace("POST", "/api/v1/workspaces/" + uuid(id) + "/entitlements", bearer, signal, "Accepted", body);
  },
  invoices(bearer: string, id: string, signal: AbortSignal) {
    return requestWorkspace("GET", "/api/v1/workspaces/" + uuid(id) + "/invoices", bearer, signal, "Invoices");
  },
  cancelSubscription(bearer: string, id: string, body: { invoiceId: string }, signal: AbortSignal) {
    return requestWorkspace("POST", "/api/v1/workspaces/" + uuid(id) + "/cancel", bearer, signal, "Accepted", body);
  },
  startSandbox(bearer: string, id: string, body: { plan: "Basic" | "Premium"; interval: "month"; requestId: string }, signal: AbortSignal) {
    return requestWorkspace("POST", "/api/v1/workspaces/" + uuid(id) + "/sandbox", bearer, signal, "Sandbox", body);
  },
  verifySandbox(bearer: string, id: string, signal: AbortSignal) {
    return requestWorkspace("POST", "/api/v1/workspaces/" + uuid(id) + "/sandbox/verify", bearer, signal, "Sandbox");
  },
  walletSummary(bearer: string, id: string, signal: AbortSignal) {
    return requestWorkspace("GET", "/api/v1/workspaces/" + uuid(id) + "/wallet", bearer, signal, "WalletSummary");
  },
  topUp(bearer: string, id: string, body: { requestId: string }, signal: AbortSignal) {
    return requestWorkspace("POST", "/api/v1/workspaces/" + uuid(id) + "/wallet/top-ups", bearer, signal, "WalletSummary", body);
  },
  saveLimits(bearer: string, id: string, body: { limitPaise: string; threshold: string; version: string }, signal: AbortSignal) {
    return requestWorkspace("PATCH", "/api/v1/workspaces/" + uuid(id) + "/wallet/limits", bearer, signal, "WalletSummary", body);
  },
  walletEntries(bearer: string, id: string, before: string | null, signal: AbortSignal) {
    return requestWorkspace("GET", "/api/v1/workspaces/" + uuid(id) + "/wallet/entries" + (before === null ? "" : "?before=" + uuid(before)), bearer, signal, "WalletStatement");
  },
  leads(bearer: string, id: string, before: string | null, signal: AbortSignal) {
    return requestWorkspace("GET", "/api/v1/workspaces/" + uuid(id) + "/leads" + (before === null ? "" : "?before=" + uuid(before)), bearer, signal, "LeadPage");
  },
  importLeads(bearer: string, id: string, body: { csv: string; mode: "preview" | "commit" }, signal: AbortSignal) {
    return requestWorkspace("POST", "/api/v1/workspaces/" + uuid(id) + "/leads/imports", bearer, signal, "ImportReport", body);
  },
  updateLead(bearer: string, id: string, leadId: string, body: { stage: "New" | "Qualified" | "Proposal" | "Won" | "Lost"; ownerId: string; version: string }, signal: AbortSignal) {
    return requestWorkspace("PATCH", "/api/v1/workspaces/" + uuid(id) + "/leads/" + uuid(leadId), bearer, signal, "Accepted", body);
  },
  timeline(bearer: string, id: string, leadId: string, signal: AbortSignal) {
    return requestWorkspace("GET", "/api/v1/workspaces/" + uuid(id) + "/leads/" + uuid(leadId) + "/timeline", bearer, signal, "LeadTimeline");
  },
  eligibility(bearer: string, id: string, body: { leadId: string; channel: "voice" | "email"; purpose: "sales" | "follow-up"; scope: "demo" | "quote" }, signal: AbortSignal) {
    return requestWorkspace("POST", "/api/v1/workspaces/" + uuid(id) + "/eligibility/preview", bearer, signal, "Eligibility", body);
  },
  grantConsent(bearer: string, id: string, body: { leadId: string; channel: "voice" | "email"; purpose: "sales" | "follow-up"; scope: "demo" | "quote"; source: "signed-form" | "verified-opt-in"; reference: string; grantedAt: string; expiresAt: string }, signal: AbortSignal) {
    return requestWorkspace("POST", "/api/v1/workspaces/" + uuid(id) + "/consents", bearer, signal, "Accepted", body);
  },
  withdrawConsent(bearer: string, id: string, body: { leadId: string; consentId: string }, signal: AbortSignal) {
    return requestWorkspace("POST", "/api/v1/workspaces/" + uuid(id) + "/consents/withdrawals", bearer, signal, "Accepted", body);
  },
  suppress(bearer: string, id: string, body: { leadId: string }, signal: AbortSignal) {
    return requestWorkspace("POST", "/api/v1/workspaces/" + uuid(id) + "/suppressions", bearer, signal, "Accepted", body);
  },
  reviewLead(bearer: string, id: string, body: { leadId: string; review: "verify-source" | "verify-recipient" | "resolved"; version: string }, signal: AbortSignal) {
    return requestWorkspace("POST", "/api/v1/workspaces/" + uuid(id) + "/eligibility/reviews", bearer, signal, "Accepted", body);
  },
  policyHistory(bearer: string, id: string, leadId: string, before: string | null, signal: AbortSignal) {
    return requestWorkspace("GET", "/api/v1/workspaces/" + uuid(id) + "/leads/" + uuid(leadId) + "/policy-history" + (before === null ? "" : "?before=" + uuid(before)), bearer, signal, "PolicyHistory");
  },
  savedSearches(bearer: string, id: string, signal: AbortSignal) {
    return requestWorkspace("GET", "/api/v1/workspaces/" + uuid(id) + "/discovery", bearer, signal, "SavedSearches");
  },
  discover(bearer: string, id: string, body: { requestId: string; city: string; sector: string; budget: string }, signal: AbortSignal) {
    return requestWorkspace("POST", "/api/v1/workspaces/" + uuid(id) + "/discovery", bearer, signal, "DiscoveryRun", body);
  },
  website(bearer: string, id: string, body: { requestId: string; position: string; operation: string }, signal: AbortSignal) {
    return requestWorkspace("POST", "/api/v1/workspaces/" + uuid(id) + "/discovery/website", bearer, signal, "WebsiteReport", body);
  },
  saveRecommendation(bearer: string, id: string, body: { requestId: string; position: string; note: string; focus: string; version: string }, signal: AbortSignal) {
    return requestWorkspace("POST", "/api/v1/workspaces/" + uuid(id) + "/discovery/recommendation", bearer, signal, "Recommendation", body);
  },
  assistants(bearer: string, id: string, signal: AbortSignal) {
    return requestWorkspace("GET", "/api/v1/workspaces/" + uuid(id) + "/assistants", bearer, signal, "AssistantList");
  },
  publishAssistant(bearer: string, id: string, assistantId: string, body: { version: string; profile: AssistantProfile }, signal: AbortSignal) {
    return requestWorkspace("POST", "/api/v1/workspaces/" + uuid(id) + "/assistants/" + uuid(assistantId) + "/publish", bearer, signal, "AssistantVersion", body);
  },
  assistantVersion(bearer: string, id: string, assistantId: string, body: { revision: string }, signal: AbortSignal) {
    return requestWorkspace("POST", "/api/v1/workspaces/" + uuid(id) + "/assistants/" + uuid(assistantId) + "/history", bearer, signal, "AssistantVersion", body);
  },
  retrieve(bearer: string, id: string, assistantId: string, body: { version: string; query: string }, signal: AbortSignal) {
    return requestWorkspace("POST", "/api/v1/workspaces/" + uuid(id) + "/assistants/" + uuid(assistantId) + "/retrieve", bearer, signal, "Retrieval", body);
  },
  planCommand(bearer: string, id: string, assistantId: string, body: { version: string; tool: "quote_price" | "prepare_campaign"; amount: string }, signal: AbortSignal) {
    return requestWorkspace("POST", "/api/v1/workspaces/" + uuid(id) + "/assistants/" + uuid(assistantId) + "/plans", bearer, signal, "Plan", body);
  },
  approvePlan(bearer: string, id: string, assistantId: string, planId: string, body: { version: string }, signal: AbortSignal) {
    return requestWorkspace("POST", "/api/v1/workspaces/" + uuid(id) + "/assistants/" + uuid(assistantId) + "/plans/" + uuid(planId) + "/approve", bearer, signal, "PlanApproval", body);
  },
};
