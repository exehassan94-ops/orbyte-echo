import { Controller, Header, HttpCode, HttpException, Inject, Post, Req } from '@nestjs/common';
const fields = {
  register: ['email', 'password'],
  verify: ['token', 'password'],
  sessions: ['email', 'password'],
  rotate: [],
  logout: [],
  forgot: ['email'],
  reset: ['token', 'password'],
};
export type Operation = keyof typeof fields;
export type Input = { email: string; password: string; token: string; otp?: string };
export type Handler = (
  op: Operation,
  input: Input,
) => Promise<{ status: 'ok' } | { accessToken: string } | null>;
export const identityService = Symbol('identity');
function reject(code: number): never {
  throw new HttpException({ status: 'error' }, code);
}
type Request = { ip: string; url: string; body: unknown; headers: { authorization?: string } };
function parse(op: Operation, req: Request) {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) reject(400);
  const data = { ...body } as Input;
  const required: readonly string[] = fields[op];
  const otp = op === 'sessions' && Object.hasOwn(data, 'otp');
  if (Object.keys(data).length !== required.length + Number(otp)) reject(400);
  if (otp && (typeof data.otp !== 'string' || !/^\d{6}$/.test(data.otp))) reject(400);
  for (const field of required) {
    const value = data[field as keyof Input];
    if (typeof value !== 'string' || /[\uD800-\uDFFF]/u.test(value)) reject(400);
    if (field === 'email') {
      if (value.length > 254 || !/^[a-z0-9_+.-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(value))
        reject(400);
      data.email = value.toLowerCase();
    }
    if (
      field === 'password' &&
      (!value.trim() || [...value].length < 15 || [...value].length > 128)
    )
      reject(400);
    if (field === 'token' && !/^[\w-]{43}$/.test(value)) reject(400);
  }
  if (!required.length) {
    const match = /^Bearer ([\w-]{43})$/i.exec(req.headers.authorization ?? '');
    if (!match) reject(401);
    data.token = match[1]!;
  }
  return data;
}
@Controller('api/v1/auth')
export class AuthController {
  private readonly counts = new Map<string, number>();
  private until = Date.now() + 60000;
  constructor(@Inject(identityService) private readonly handle: Handler) {}
  @Post(Object.keys(fields))
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async dispatch(@Req() req: Request) {
    const op = req.url.split('?')[0]!.split('/').at(-1) as Operation;
    if (!Object.hasOwn(fields, op)) reject(400);
    if (Date.now() >= this.until) {
      this.counts.clear();
      this.until = Date.now() + 60000;
    }
    const key = req.ip + ':' + op;
    const count = (this.counts.get(key) ?? 0) + 1;
    this.counts.set(key, count);
    if (count > 30) reject(429);
    const input = parse(op, req);
    let result;
    try {
      result = await this.handle(op, input);
    } catch {
      reject(503);
    }
    return result ?? reject(401);
  }
}
