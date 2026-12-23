import { randomBytes, createHmac } from 'node:crypto';
import assert from 'node:assert/strict';
import { listen } from '../apps/api/dist/main.js';
import { workspaces } from '../apps/api/dist/workspaces.js';
export async function exerciseWorkspaces(db, env) {
  const mail = [];
  const service = workspaces(env, async (message) => {
    if (message.email === 'offline@example.org') throw Error('delivery failed');
    mail.push(message);
  });
  const app = await listen(0, undefined, undefined, service);
  try {
    const url = (await app.getUrl()) + '/api/v1/workspaces';
    async function account(email, privileged = false) {
      const { id } = (
        await db.query(
          "INSERT INTO auth_users(email,password_hash,verified,privileged,mfa_secret) VALUES($1,'disabled',true,$2,$3) RETURNING id",
          [email, privileged, privileged ? randomBytes(20) : null],
        )
      ).rows[0];
      const bearer = randomBytes(32).toString('base64url');
      const digest = createHmac('sha256', env.ORBYTE_ECHO_SESSION_SECRET)
        .update(bearer)
        .digest('hex');
      await db.query(
        "INSERT INTO auth_tokens(digest,user_id,kind,expires_at) VALUES($1,$2,'session',now()+interval '1 hour')",
        [digest, id],
      );
      return { id, email, bearer };
    }
    const owner = await account('owner@example.org', true),
      admin = await account('admin@example.org', true),
      sales = await account('sales@example.org'),
      other = await account('other@example.org');
    async function send(actor, method, path, body, expected = 200) {
      const res = await globalThis.fetch(url + path, {
        method,
        headers: {
          authorization: 'Bearer ' + actor.bearer,
          ...(body ? { 'content-type': 'application/json' } : {}),
        },
        body: JSON.stringify(body),
      });
      if (expected === 0) return res.status;
      assert.equal(res.status, expected, method + ' ' + path);
      const result = await res.json();
      if (res.status !== 200) assert.deepEqual(result, { status: 'error' });
      return result;
    }
    const create = (actor, name, status) => send(actor, 'POST', '', { name }, status);
    await create(sales, 'Denied', 403);
    const a = await create(owner, 'Alpha'),
      b = await create(admin, 'Beta');
    assert.equal(a.role, 'owner');
    const members = '/' + a.id + '/members',
      invites = '/' + a.id + '/invitations';
    const invite = async (actor, person, role, status) => {
      await send(actor, 'POST', invites, { email: person.email, role }, status);
      return mail.at(-1)?.token;
    };
    const accept = (actor, token, status) => send(actor, 'POST', '/accept', { token }, status);
    const change = (actor, person, role, status) =>
      send(actor, 'PATCH', members + '/' + person.id, { role }, status);
    await send(admin, 'GET', members, undefined, 403);
    assert.deepEqual((await send(admin, 'GET', '')).workspaces, [b]);
    await invite(owner, admin, 'administrator', 409);
    await db.query('UPDATE workspaces SET member_limit=3 WHERE id=$1', [a.id]);
    await invite(owner, owner, 'manager', 409);
    await invite(owner, { email: 'offline@example.org' }, 'manager', 503);
    assert.equal((await db.query('SELECT * FROM invitations')).rowCount, 0);
    const one = await invite(owner, sales, 'administrator');
    await accept(sales, one, 403);
    await send(owner, 'DELETE', invites, { email: sales.email });
    await accept(sales, one, 403);
    const replaced = await invite(owner, admin, 'administrator');
    const token = await invite(owner, admin, 'administrator');
    await accept(admin, replaced, 403);
    await accept(other, token, 403);
    await accept(admin, token);
    await accept(admin, token, 403);
    await change(admin, owner, 'manager', 403);
    await change(admin, admin, 'manager', 403);
    await invite(admin, other, 'administrator', 403);
    await invite(owner, other, 'administrator');
    await send(admin, 'DELETE', invites, { email: other.email }, 403);
    await invite(admin, other, 'analyst', 403);
    const expired = await invite(admin, sales, 'sales');
    await db.query("UPDATE invitations SET expires_at=now()-interval '1 day'");
    await accept(sales, expired, 403);
    const left = await invite(admin, sales, 'sales'),
      right = await invite(owner, other, 'billing');
    assert.deepEqual(
      (await Promise.all([accept(sales, left, 0), accept(other, right, 0)])).sort(),
      [200, 409],
    );
    const roster = (await send(owner, 'GET', members)).members;
    assert.equal(roster.length, 3);
    const active = roster.some((m) => m.userId === sales.id) ? sales : other;
    await change(owner, active, 'administrator', 403);
    await change(admin, active, 'manager');
    await change(owner, active, 'analyst');
    await invite(active, other, 'sales', 403);
    await send(active, 'GET', '/' + b.id + '/members', undefined, 403);
    await send(owner, 'DELETE', members + '/' + active.id);
    await send(active, 'GET', members, undefined, 403);
    assert.deepEqual((await send(active, 'GET', '')).workspaces, []);
    await send(owner, 'DELETE', members + '/' + owner.id, undefined, 403);
    const pending = await invite(admin, sales, 'sales');
    await change(owner, admin, 'billing');
    await accept(sales, pending, 403);
    await send(admin, 'GET', members);
    await db.query('DELETE FROM auth_tokens WHERE user_id=$1', [admin.id]);
    await send(admin, 'GET', '', undefined, 401);
    for (const id of [a.id, b.id]) {
      await db.query('BEGIN; SET LOCAL ROLE echo_identity');
      await db.query("SELECT set_config('echo.workspace_id',$1,true)", [id]);
      assert.deepEqual((await db.query('SELECT id FROM workspaces')).rows, [{ id }]);
      await db.query('COMMIT');
      await db.query('BEGIN; SET LOCAL ROLE echo_identity');
      assert.equal((await db.query('SELECT * FROM memberships')).rowCount, 0);
      await db.query('ROLLBACK');
    }
  } finally {
    await app.close();
  }
}
