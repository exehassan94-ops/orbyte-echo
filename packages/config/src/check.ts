import { parseEnv } from 'node:util';
import { readFileSync } from 'node:fs';
import { validateLocal } from './index.ts';

const defaults = parseEnv(readFileSync('.env.example', 'utf8'));
for (const [key, value] of Object.entries(process.env)) {
  const canonical = key.toUpperCase();
  if (!canonical.startsWith('ORBYTE_ECHO_')) continue;
  if (key !== canonical) throw new Error('Use uppercase setting ' + canonical);
  defaults[key] = value;
}
validateLocal(defaults);
console.log('Local database targets and fake-provider settings verified.');
