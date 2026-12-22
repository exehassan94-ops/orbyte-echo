import process from 'node:process';

import { existsSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';

const localEnv = fileURLToPath(new URL('../../.env', import.meta.url));
if (existsSync(localEnv)) process.loadEnvFile(localEnv);
const origin = process.env.ORBYTE_ECHO_API_ORIGIN ?? 'http://127.0.0.1:4000';
const port = Number(/^http:\/\/(?:localhost|127\.0\.0\.1):([1-9]\d{0,4})\/?$/.exec(origin)?.[1]);
if (!Number.isInteger(port) || port > 65535) throw new Error('Invalid ORBYTE_ECHO_API_ORIGIN');

export default {
  poweredByHeader: false,
  transpilePackages: ['@orbyte-echo/contracts'],
  async rewrites() {
    return [
      {
        source: '/api/v1/auth/:operation',
        destination: 'http://127.0.0.1:' + port + '/api/v1/auth/:operation',
      },
      {
        source: '/api/v1/workspaces/:path*',
        destination: 'http://127.0.0.1:' + port + '/api/v1/workspaces/:path*',
      },
      ...['live', 'ready'].map((probe) => ({
        source: '/health/' + probe,
        destination: 'http://127.0.0.1:' + port + '/health/' + probe,
      })),
    ];
  },
};
