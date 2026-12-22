import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('local compose publishes loopback ports, checks all services and requires secrets', () => {
  const source = readFileSync('compose.yaml', 'utf8');
  for (const port of [5432, 6379, 9000])
    assert.ok(source.includes('127.0.0.1:' + port + ':' + port));
  assert.equal(source.match(/healthcheck:/g)?.length, 3);
  for (const name of ['DB_PASSWORD', 'REDIS_PASSWORD', 'STORAGE_SECRET'])
    assert.ok(source.includes('ORBYTE_ECHO_' + name + ':?'));
  assert.match(source, /pgvector\/pgvector:/);
  assert.doesNotMatch(source, /latest|trust|privileged: true/);
});

test('bootstrap markers leave the Prisma schema empty for first deploy', () => {
  const sql = readFileSync('infra/init.sql', 'utf8');
  assert.equal(sql.match(/CREATE TABLE echo_bootstrap[.]echo_local_marker/g)?.length, 2);
  assert.doesNotMatch(sql, /CREATE TABLE public[.]/);
});

test('Redis requires a runtime secret and keeps it out of process arguments', () => {
  const source = readFileSync('compose.yaml', 'utf8');
  assert.doesNotMatch(source, /--requirepass/);
  assert.ok(source.includes('ORBYTE_ECHO_REDIS_PASSWORD: ${ORBYTE_ECHO_REDIS_PASSWORD:?}'));
  assert.match(source, /redis-server - --maxmemory-policy noeviction/);
});
