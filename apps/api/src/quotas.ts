type Limits = { members: number; assistants: number; campaigns: number; leads: number };
export function canAdd<K extends keyof Limits>(
  plan: Pick<Limits, K> | null,
  resource: K,
  used: number,
  amount = 1,
) {
  return (
    !!plan &&
    Object.hasOwn(plan, resource) &&
    ['members', 'assistants', 'campaigns', 'leads'].includes(resource) &&
    Number.isSafeInteger(used) &&
    used >= 0 &&
    Number.isSafeInteger(amount) &&
    amount > 0 &&
    amount <= plan[resource] - used
  );
}
const shared = ['crm', 'discovery', 'hinglish', 'calendar', 'email', 'csv'];
const advanced = ['advancedReporting', 'workflows', 'whatsapp', 'api', 'webhooks'];
export const features = [...shared, ...advanced];
export function canUse(plan: { advanced: boolean } | null, feature: string) {
  return !!plan && (shared.includes(feature) || (plan.advanced && advanced.includes(feature)));
}
