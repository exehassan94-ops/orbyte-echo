import { WebhookController } from './webhook.js';
import { attachLive } from './live.js';
import { WorkspaceController, workspaceService, type WorkspaceHandler } from './workspace-http.js';
import { AuthController, identityService, type Handler } from './auth.js';
import 'reflect-metadata';
import { dependencyProbe } from './dependencies.js';
import { Controller, Get, Header, HttpException, HttpStatus, Inject, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';

type Readiness = (signal: AbortSignal) => Promise<boolean>;
const readiness = Symbol('readiness');
const probeTimeoutMs = 1500;

async function isReady(check: Readiness) {
  const controller = new AbortController();
  const timeout = new Promise<boolean>((resolve) => {
    controller.signal.addEventListener('abort', () => resolve(false), { once: true });
  });
  const timer = setTimeout(() => controller.abort(), probeTimeoutMs);
  try {
    return await Promise.race([check(controller.signal), timeout]);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

@Controller('health')
class HealthController {
  constructor(@Inject(readiness) private readonly check: Readiness) {}

  @Get('live')
  @Header('Cache-Control', 'no-store')
  live() {
    return { status: 'live' };
  }

  @Get('ready')
  @Header('Cache-Control', 'no-store')
  async ready() {
    if (await isReady(this.check)) return { status: 'ready' };
    throw new HttpException({ status: 'unavailable' }, HttpStatus.SERVICE_UNAVAILABLE);
  }
}

@Module({ controllers: [WebhookController, HealthController, AuthController, WorkspaceController] })
class ApiModule {}

export function apiPort(origin = 'http://127.0.0.1:4000') {
  const port = Number(/^http:\/\/(?:127\.0\.0\.1|localhost):([1-9]\d{0,4})\/?$/.exec(origin)?.[1]);
  if (!Number.isInteger(port) || port > 65535) throw new Error('Invalid ORBYTE_ECHO_API_ORIGIN');
  return port;
}

// Tests can supply a controlled probe. The production entry point always uses the local stack.
export async function listen(
  port: number,
  check: Readiness = async () => true,
  auth: Handler = async () => null,
  workspace: WorkspaceHandler = async () => 401,
) {
  const app = await NestFactory.create<NestFastifyApplication>(
    {
      module: ApiModule,
      providers: [
        { provide: workspaceService, useValue: workspace },
        { provide: identityService, useValue: auth },
        { provide: readiness, useValue: check },
      ],
    },
    new FastifyAdapter(),
    { rawBody: true, logger: ['error', 'warn'], abortOnError: false },
  );
  if (workspace.authorize) {
    const live = attachLive(app.getHttpServer(), workspace.authorize);
    workspace.publish = live.publish;
    app
      .getHttpAdapter()
      .getInstance()
      .addHook('preClose', async () => live.close());
  }
  if (workspace.close)
    app
      .getHttpAdapter()
      .getInstance()
      .addHook('onClose', async () => workspace.close!());
  app.enableShutdownHooks();
  await app.listen(port, '127.0.0.1');
  return app;
}

if (import.meta.main)
  await listen(
    apiPort(process.env.ORBYTE_ECHO_API_ORIGIN),
    dependencyProbe(process.env),
    (await import('./identity.js')).identity(process.env),
    (await import('./workspaces.js')).workspaces(process.env),
  );
