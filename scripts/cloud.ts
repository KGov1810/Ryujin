import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const ATTEMPTS = 36;
const PAUSE = 5000;
export const server = new URL('../packages/server/', import.meta.url).pathname;

export function requireSecret(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing secret ${name}: add it in the repository settings, under Secrets and variables, Actions`);
  return value;
}

export function wrangler(args: string[], environment: Record<string, string> = {}): void {
  const { status } = spawnSync('npx', ['wrangler', ...args], { cwd: server, env: { ...process.env, WRANGLER_HIDE_BANNER: 'true', ...environment }, stdio: 'inherit' });
  if (status !== 0) throw new Error(`wrangler ${args[0]} failed`);
}

export function publish(invitation: string, args: string[] = []): string {
  const folder = mkdtempSync(join(tmpdir(), 'ryujin-deploy-'));
  const secrets = join(folder, 'secrets.json');
  const output = join(folder, 'output.ndjson');
  writeFileSync(secrets, JSON.stringify({ INVITE_CODE: invitation }), { mode: 0o600 });
  try {
    wrangler(['deploy', '--secrets-file', secrets, ...args], { WRANGLER_OUTPUT_FILE_PATH: output });
  } finally {
    rmSync(secrets);
  }
  if (args.includes('--dry-run')) return 'https://ryujin.example.workers.dev';
  const entries = readFileSync(output, 'utf8').trim().split('\n').map((line) => JSON.parse(line) as { type: string; targets?: string[] });
  const target = entries.find(({ type }) => type === 'deploy')?.targets?.find((url) => url.includes('workers.dev'));
  if (!target) throw new Error('The deployment did not return an address');
  return target.startsWith('http') ? target : `https://${target}`;
}

export async function waitUntil(isDone: () => Promise<boolean>, otherwise: string, pause = PAUSE): Promise<void> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    if (await isDone().catch(() => false)) return;
    await sleep(pause);
  }
  throw new Error(otherwise);
}

export async function answers(url: string): Promise<boolean> {
  const response = await fetch(new URL('/api/me', url));
  return response.status === 401 && ((await response.json()) as { error?: string }).error === 'signed-out';
}
