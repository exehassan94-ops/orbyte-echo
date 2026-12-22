import { Buffer } from 'node:buffer';
type Order = { reference: string; amount: number };
type Payment =
  | { status: 'pending'; url?: string; linkId?: string }
  | { status: 'verified'; linkId: string }
  | { status: 'failed'; linkId?: string };
export interface SandboxProvider {
  create(order: Order): Promise<Payment>;
  lookup(order: Order): Promise<Payment>;
}
function payment(data: unknown, order: Order): Payment {
  const link = data as Record<string, unknown>;
  if (
    link.reference_id !== order.reference ||
    link.amount !== order.amount ||
    link.currency !== 'INR' ||
    typeof link.id !== 'string' ||
    !/^plink_[a-zA-Z0-9]+$/.test(link.id)
  )
    throw Error('Unexpected payment link');
  if (link.status === 'paid' && link.amount_paid === order.amount)
    return { status: 'verified', linkId: link.id };
  if (link.amount_paid === 0) {
    if (link.status === 'cancelled' || link.status === 'expired')
      return { status: 'failed', linkId: link.id };
    if (
      link.status === 'created' &&
      typeof link.short_url === 'string' &&
      /^https:\/\/(?:rzp\.io|rzp\.io\/rzp|rzp\.io\/i)\/[a-zA-Z0-9_-]+$/.test(link.short_url)
    )
      return { status: 'pending', url: link.short_url, linkId: link.id };
  }
  throw Error('Unconfirmed payment status');
}
export function razorpay(
  env: NodeJS.ProcessEnv,
  send = globalThis.fetch,
): SandboxProvider | undefined {
  if (env.ORBYTE_ECHO_RAZORPAY_SANDBOX !== 'true') return;
  const id = env.ORBYTE_ECHO_RAZORPAY_KEY_ID,
    secret = env.ORBYTE_ECHO_RAZORPAY_KEY_SECRET,
    origin = env.ORBYTE_ECHO_WEB_ORIGIN;
  if (
    env.CI ||
    env.ORBYTE_ECHO_APP_ENV !== 'development' ||
    env.ORBYTE_ECHO_LIVE_PAYMENTS_ENABLED !== 'false' ||
    !id ||
    !/^rzp_test_[a-zA-Z0-9]+$/.test(id) ||
    !secret ||
    !origin ||
    !/^http:\/\/(localhost|127\.0\.0\.1):[1-9]\d{0,4}$/.test(origin)
  )
    throw Error('Invalid Razorpay sandbox configuration');
  const authorization = 'Basic ' + Buffer.from(id + ':' + secret).toString('base64');
  async function request(path: string, body?: object) {
    const response = await send('https://api.razorpay.com/v1/payment_links' + path, {
      method: body ? 'POST' : 'GET',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
      headers: { authorization, 'content-type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (body && [400, 401, 403].includes(response.status)) return null;
    if (!response.ok) throw Error('Sandbox request failed');
    return response.json() as Promise<Record<string, unknown>>;
  }
  return {
    async create(order) {
      const row = await request('', {
        amount: order.amount,
        currency: 'INR',
        accept_partial: false,
        reference_id: order.reference,
        notify: { sms: false, email: false },
        reminder_enable: false,
        callback_url: origin + '/checkout/return',
        callback_method: 'get',
      });
      return row ? payment(row, order) : { status: 'failed' };
    },
    async lookup(order) {
      const rows = (await request('?reference_id=' + encodeURIComponent(order.reference)))
        ?.payment_links;
      if (!Array.isArray(rows) || rows.length > 1) throw Error('Ambiguous payment link');
      return rows.length ? payment(rows[0], order) : { status: 'pending' };
    },
  };
}
