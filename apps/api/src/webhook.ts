import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Pool } from 'pg';
import { Controller, Post, HttpCode, Req, Inject, Header, HttpException } from '@nestjs/common';
import { workspaceService, type WorkspaceHandler } from './workspace-http.js';

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
export function fakeWebhook(pool: Pool, env: NodeJS.ProcessEnv) {
  const key = env.ORBYTE_ECHO_FAKE_WEBHOOK_SECRET;
  return async (raw: Buffer, signature: string) => {
    if (
      !key ||
      !/^[0-9a-f]{64}$/.test(key) ||
      env.ORBYTE_ECHO_PROVIDER_MODE !== 'fake' ||
      env.ORBYTE_ECHO_LIVE_PAYMENTS_ENABLED !== 'false' ||
      !['development', 'test'].includes(env.ORBYTE_ECHO_APP_ENV ?? '') ||
      !/^[0-9a-f]{64}$/.test(signature) ||
      !timingSafeEqual(
        createHmac('sha256', key).update(raw).digest(),
        Buffer.from(signature, 'hex'),
      )
    )
      return 401;
    const body = JSON.parse(raw.toString('utf8')) as Record<string, unknown>;
    if (!body || Object.keys(body).length !== 5) return 400;
    const { eventId, invoiceId, workspaceId, kind, amountPaise } = body;
    if (
      ![eventId, invoiceId, workspaceId].every((x) => typeof x === 'string' && uuid.test(x)) ||
      typeof kind !== 'string' ||
      !['failed', 'renewed', 'cancelled', 'refunded'].includes(kind) ||
      typeof amountPaise !== 'number' ||
      !Number.isSafeInteger(amountPaise) ||
      amountPaise <= 0 ||
      amountPaise > 2147483647
    )
      return 400;
    const result = await pool.query('SELECT public.apply_billing_event($1,$2,$3,$4,$5) AS ok', [
      workspaceId,
      invoiceId,
      eventId,
      kind,
      amountPaise,
    ]);
    return result.rows[0].ok ? 200 : 409;
  };
}
@Controller('api/v1/webhooks')
export class WebhookController {
  constructor(@Inject(workspaceService) private readonly run: WorkspaceHandler) {}
  private until = 0;
  private count = 0;
  @Post('fake')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async receive(@Req() req: { rawBody?: Buffer; headers: Record<string, string> }) {
    if (Date.now() >= this.until) {
      this.until = Date.now() + 60000;
      this.count = 0;
    }
    let status = 401;
    if (++this.count > 120) status = 429;
    else if (req.rawBody && this.run.webhook) {
      if (
        req.rawBody.length > 2048 ||
        !/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? '')
      )
        status = 400;
      else
        try {
          status = await this.run.webhook(req.rawBody, req.headers['x-echo-signature'] ?? '');
        } catch {
          status = 503;
        }
    }
    if (status !== 200) throw new HttpException({ status: 'error' }, status);
    return { status: 'ok' };
  }
}
