import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const MIN_INVITE_LENGTH = 12;
const ATTEMPTS = 36;
const root = new URL('..', import.meta.url).pathname;
const dryRun = process.argv.includes('--dry-run');

function requireSecret(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing secret ${name}: add it in the repository settings, under Secrets and variables, Actions`);
  return value;
}

function deploy(invitation: string): string {
  const folder = mkdtempSync(join(tmpdir(), 'ryujin-deploy-'));
  const secrets = join(folder, 'secrets.json');
  const output = join(folder, 'output.ndjson');
  writeFileSync(secrets, JSON.stringify({ INVITE_CODE: invitation }), { mode: 0o600 });
  const { status } = spawnSync('npx', ['wrangler', 'deploy', '--secrets-file', secrets, ...(dryRun ? ['--dry-run'] : [])], {
    cwd: join(root, 'packages/server'),
    env: { ...process.env, WRANGLER_OUTPUT_FILE_PATH: output, WRANGLER_HIDE_BANNER: 'true' },
    stdio: 'inherit',
  });
  rmSync(secrets);
  if (status !== 0) throw new Error('Deployment failed');
  if (dryRun) return 'https://ryujin.example.workers.dev';
  const entries = readFileSync(output, 'utf8').trim().split('\n').map((line) => JSON.parse(line) as { type: string; targets?: string[] });
  const target = entries.find(({ type }) => type === 'deploy')?.targets?.find((url) => url.includes('workers.dev'));
  if (!target) throw new Error('The deployment did not return an address');
  return target.startsWith('http') ? target : `https://${target}`;
}

async function isHealthy(url: string): Promise<boolean> {
  try {
    const [page, api] = await Promise.all([fetch(url), fetch(new URL('/api/me', url))]);
    const answer = (await api.json()) as { error?: string };
    return page.ok && api.status === 401 && answer.error === 'signed-out';
  } catch {
    return false;
  }
}

async function waitUntilHealthy(url: string): Promise<void> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    if (await isHealthy(url)) return;
    await sleep(5000);
  }
  throw new Error(`${url} does not answer as expected`);
}

function writeRedirect(url: string): void {
  mkdirSync(join(root, 'redirect'), { recursive: true });
  const page = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>Ryujin a déménagé</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<style>
body { display: grid; min-height: 100dvh; margin: 0; padding: 24px; box-sizing: border-box; place-content: center; gap: 20px; background: #1e2233; color: #ffffff; font: 20px/1.4 Georgia, serif; text-align: center; }
h1, p { margin: 0; }
a { padding: 16px 24px; border-radius: 14px; background: #c8402f; color: #ffffff; font-size: 22px; text-decoration: none; }
</style>
</head>
<body>
<h1>Ryujin a déménagé</h1>
<p>Ouvre la nouvelle adresse, puis ajoute-la à ton écran d’accueil à la place de l’ancienne icône.</p>
<a href="${url}">Ouvrir Ryujin</a>
</body>
</html>
`;
  writeFileSync(join(root, 'redirect/index.html'), page);
}

const invitation = requireSecret('INVITE_CODE');
if (invitation.length < MIN_INVITE_LENGTH) throw new Error(`INVITE_CODE is too short: use at least ${MIN_INVITE_LENGTH} characters`);
if (!dryRun) for (const name of ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID']) requireSecret(name);
const address = deploy(invitation);
if (!dryRun) await waitUntilHealthy(address);
writeRedirect(address);
console.log(`Ryujin is online: ${address}`);
