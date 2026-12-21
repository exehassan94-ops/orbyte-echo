import childProcess from 'node:child_process';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { connectLocal, localOptions, workspaceIds } from './index.ts';

function deploy(url: string) {
  const require = createRequire(import.meta.url);
  const manifest = 'prisma/package.json';
  const prisma = join(dirname(require.resolve(manifest)), require(manifest).bin.prisma);
  const result = childProcess.spawnSync(
    process.execPath,
    [prisma, 'migrate', 'deploy', '--schema', 'prisma/schema.prisma'],
    {
      cwd: new URL('../', import.meta.url),
      env: { ...process.env, ORBYTE_ECHO_MIGRATION_URL: url, CHECKPOINT_DISABLE: '1' },
      stdio: 'pipe',
    },
  );
  if (result.status !== 0)
    throw new Error('Prisma deployment failed. Inspect local migration history.');
}

export async function run(command: string | undefined, env: NodeJS.ProcessEnv, apply = deploy) {
  if (command === 'seed') {
    const client = await connectLocal('test', env);
    try {
      await client.query(
        `INSERT INTO public.workspaces (id, name)
         VALUES ($1, 'Synthetic Cedar Cafe'), ($2, 'Synthetic Birch Studio')
         ON CONFLICT (id) DO NOTHING`,
        [...workspaceIds],
      );
    } finally {
      await client.end();
    }
    return;
  }
  if (command !== 'migrate') throw new Error('Expected migrate or seed');
  // Preflight both databases before running the first migration.
  const urls: string[] = [];
  for (const target of ['development', 'test'] as const) {
    const client = await connectLocal(target, env);
    await client.end();
    const { host, port, user, password, database } = localOptions(target, env);
    urls.push(`postgresql://${user}:${password}@${host}:${port}/${database}`);
  }
  for (const url of urls) apply(url);
}

if (import.meta.main) {
  await run(process.argv[2], process.env);
  console.log('Local database operation complete.');
}
