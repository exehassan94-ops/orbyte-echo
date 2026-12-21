import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

const file = '.env';
const existing = existsSync(file);
const template = readFileSync(existing ? file : '.env.example', 'utf8');
const values = parseEnv(template);
const keys = [
  'WORKER_PASSWORD',
  'IDENTITY_PASSWORD',
  'SESSION_SECRET',
  'DB_PASSWORD',
  'REDIS_PASSWORD',
  'STORAGE_SECRET',
].map((key) => 'ORBYTE_ECHO_' + key);
const missing = keys.filter((key) => !values[key]);
if (missing.length) {
  const additions = missing.map((key) => key + '=' + randomBytes(24).toString('hex')).join('\n');
  writeFileSync(file, (existing ? '' : template) + '\n' + additions + '\n', {
    flag: existing ? 'a' : 'wx',
    mode: 0o600,
  });
}
console.log('Local infrastructure secrets configured.');
