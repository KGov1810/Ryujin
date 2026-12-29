import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { publish, requireSecret, server, wrangler } from './cloud.ts';
import { rehearse } from './rehearsal.ts';

const NAME = 'ryujin-drill';
const CONNECTION = 10_000;
const settings = JSON.parse(readFileSync(join(server, 'wrangler.jsonc'), 'utf8')) as { main: string };
const config = join(mkdtempSync(join(tmpdir(), 'ryujin-drill-')), 'wrangler.json');
writeFileSync(config, JSON.stringify({ ...settings, name: NAME, main: join(server, settings.main), assets: undefined }));

const invitation = randomUUID();
const deployCopy = (args: string[]): string => publish(invitation, ['--config', config, '--durable-objects-code-update-mode', 'immediate', ...args]);

if (process.argv.includes('--dry-run')) {
  deployCopy(['--var', 'RESCUE:2026-12-29 14:30:00', '--dry-run']);
  process.exit();
}

for (const name of ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID']) requireSecret(name);
const tails: ChildProcess[] = [];
let heard = '';

function listen(): void {
  tails.pop()?.kill();
  const tail = spawn('npx', ['wrangler', 'tail', NAME, '--config', config, '--format', 'json'], { cwd: server, stdio: ['ignore', 'pipe', 'inherit'] });
  tail.stdout.on('data', (chunk: Buffer) => (heard += chunk.toString()));
  tails.push(tail);
}

try {
  await rehearse({
    invitation,
    publish: async (rescue) => {
      const address = deployCopy(rescue ? ['--var', `RESCUE:${rescue}`] : []);
      listen();
      await sleep(CONNECTION);
      return address;
    },
    logs: () => heard,
  });
} finally {
  tails.pop()?.kill();
  for (const line of new Set(heard.match(/Rescue[^"\\]*/g))) console.log(line);
  try {
    wrangler(['delete', '--config', config, '--force']);
  } catch (error) {
    console.error(`${NAME} is still online: delete it in the dashboard`, error);
    process.exitCode = 1;
  }
}
process.exit();
