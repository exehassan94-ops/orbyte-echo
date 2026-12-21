import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// Register real build, contract and test commands with the first non-TypeScript service.
export function checkServices(root: string) {
  const dir = join(root, 'services');
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    if (name !== '.gitkeep' && name !== 'README.md')
      throw Error('Unregistered service entry: ' + name);
  }
}
if (import.meta.main) {
  checkServices(process.cwd());
  console.log('Verified empty non-TypeScript service inventory.');
}
