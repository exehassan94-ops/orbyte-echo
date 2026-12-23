import { createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

// v1 fixes the work factor so stored data cannot raise allocation or CPU limits.
// OWASP scrypt profile with 32 MiB working memory per concurrent derivation.
const profile = { N: 2 ** 15, r: 8, p: 3, maxmem: 48 * 1024 * 1024 };
const encoding = /^scrypt-v1\$([a-f0-9]{32})\$([a-f0-9]{64})$/;
function derive(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 32, profile, (error, key) => (error ? reject(error) : resolve(key)));
  });
}
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return ['scrypt-v1', salt.toString('hex'), key.toString('hex')].join('$');
}

export async function matchesPassword(password: string, hash: string | null): Promise<boolean> {
  const fields = encoding.exec(hash ?? '');
  // Missing accounts and malformed records incur the same cost.
  const salt = fields ? Buffer.from(fields[1]!, 'hex') : Buffer.alloc(16);
  const expected = fields ? Buffer.from(fields[2]!, 'hex') : Buffer.alloc(32);
  return timingSafeEqual(await derive(password, salt), expected) && fields !== null;
}

// RFC 6238. The transaction issuing the session must consume the counter once.
export function totpStep(secret: Buffer, code: string, nowMs: number): number | null {
  if (secret.length < 16 || !/^\d{6}$/.test(code) || !Number.isSafeInteger(nowMs) || nowMs < 0)
    return null;
  const current = Math.floor(nowMs / 30000);
  const counter = Buffer.alloc(8);
  const supplied = Buffer.from(code);
  let match: number | null = null;
  for (let step = Math.max(0, current - 1); step <= current + 1; step++) {
    counter.writeBigUInt64BE(BigInt(step));
    const digest = createHmac('sha1', secret).update(counter).digest();
    const offset = digest[19]! & 15;
    const value = (digest.readUInt32BE(offset) & 0x7fffffff) % 1000000;
    const expected = Buffer.from(String(value).padStart(6, '0'));
    if (timingSafeEqual(supplied, expected)) match = step;
  }
  return match;
}
