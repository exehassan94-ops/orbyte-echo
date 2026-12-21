import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Inject,
  Req,
  Header,
  HttpCode,
  HttpException,
} from '@nestjs/common';
type Operation =
  | 'search'
  | 'export'
  | 'list'
  | 'create'
  | 'members'
  | 'invite'
  | 'accept'
  | 'revoke'
  | 'remove'
  | 'changeRole';
export type Command = {
  op: Operation;
  bearer: string;
  id: string;
  userId: string;
  name: string;
  role: string;
  email: string;
  token: string;
};
export type WorkspaceHandler = ((command: Command) => Promise<object | 401 | 403 | 409>) & {
  authorize?: (bearer: string, id: string) => Promise<boolean>;
  publish?: (id: string) => Promise<void>;
  close?: () => Promise<void>;
};
export const workspaceService = Symbol('workspaces');
type Request = {
  query: Record<string, unknown>;
  params: { id?: string; userId?: string };
  body?: unknown;
  headers: { authorization?: string };
  ip: string;
};
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const fields = {
  search: ['role'],
  export: [],
  list: [],
  create: ['name'],
  members: [],
  invite: ['email', 'role'],
  accept: ['token'],
  remove: [],
  changeRole: ['role'],
  revoke: ['email'],
};
function reject(code: number): never {
  throw new HttpException({ status: 'error' }, code);
}
function parse(op: Operation, req: Request): Command {
  const bearer = /^Bearer ([\w-]{43})$/i.exec(req.headers.authorization ?? '')?.[1];
  if (!bearer) reject(401);
  const { id = '', userId = '' } = req.params;
  if ((id && !uuid.test(id)) || (userId && !uuid.test(userId))) reject(400);
  if (op !== 'search' && Object.keys(req.query).length) reject(400);
  const body = op === 'search' ? req.query : req.body === undefined ? {} : req.body;
  if (
    !body ||
    typeof body !== 'object' ||
    Array.isArray(body) ||
    Object.keys(body).length !== fields[op].length
  )
    reject(400);
  const data = body as Record<string, string>;
  for (const field of fields[op]) {
    const value = data[field];
    if (typeof value !== 'string') reject(400);
    if (
      field === 'name' &&
      (!value.trim() || [...value.trim()].length > 100 || /[\p{Cc}\p{Cs}]/u.test(value))
    )
      reject(400);
    if (
      field === 'email' &&
      (value.length > 254 || !/^[a-z0-9_+.-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(value))
    )
      reject(400);
    if (
      field === 'role' &&
      !(op === 'search' && value === 'owner') &&
      !['administrator', 'manager', 'sales', 'analyst', 'billing'].includes(value)
    )
      reject(400);
    if (field === 'token' && !/^[\w-]{43}$/.test(value)) reject(400);
  }
  return {
    op,
    bearer,
    id: id.toLowerCase(),
    userId: userId.toLowerCase(),
    email: data.email?.toLowerCase() ?? '',
    name: data.name?.trim() ?? '',
    role: data.role ?? '',
    token: data.token ?? '',
  };
}
@Controller('api/v1/workspaces')
export class WorkspaceController {
  constructor(@Inject(workspaceService) private readonly run: WorkspaceHandler) {}
  private until = Date.now() + 60000;
  private readonly counts = new Map<string, number>();
  private async dispatch(op: Operation, req: Request) {
    if (Date.now() >= this.until) {
      this.counts.clear();
      this.until = Date.now() + 60000;
    }
    const key = req.ip + op;
    const count = (this.counts.get(key) ?? 0) + 1;
    this.counts.set(key, count);
    if (count > 30) reject(429);
    const command = parse(op, req);
    let result;
    try {
      result = await this.run(command);
    } catch {
      reject(503);
    }
    return typeof result === 'number' ? reject(result) : result;
  }
  @Get()
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  list(@Req() req: Request) {
    return this.dispatch('list', req);
  }
  @Post()
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  create(@Req() req: Request) {
    return this.dispatch('create', req);
  }
  @Get(':id/members/search')
  @Header('Cache-Control', 'no-store')
  search(@Req() req: Request) {
    return this.dispatch('search', req);
  }
  @Get(':id/members/export')
  @Header('Cache-Control', 'no-store')
  exportMembers(@Req() req: Request) {
    return this.dispatch('export', req);
  }
  @Get(':id/members')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  members(@Req() req: Request) {
    return this.dispatch('members', req);
  }
  @Post(':id/invitations')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  invite(@Req() req: Request) {
    return this.dispatch('invite', req);
  }
  @Post('accept')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  accept(@Req() req: Request) {
    return this.dispatch('accept', req);
  }
  @Delete(':id/members/:userId')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  remove(@Req() req: Request) {
    return this.dispatch('remove', req);
  }
  @Patch(':id/members/:userId')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  changeRole(@Req() req: Request) {
    return this.dispatch('changeRole', req);
  }
  @Delete(':id/invitations')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  revoke(@Req() req: Request) {
    return this.dispatch('revoke', req);
  }
}
