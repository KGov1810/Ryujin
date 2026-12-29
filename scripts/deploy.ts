import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { answers, publish, requireSecret, waitUntil } from './cloud.ts';

const MIN_INVITE_LENGTH = 12;
const root = new URL('..', import.meta.url).pathname;
const dryRun = process.argv.includes('--dry-run');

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
const address = publish(invitation, dryRun ? ['--dry-run'] : []);
if (!dryRun) await waitUntil(async () => (await fetch(address)).ok && (await answers(address)), `${address} does not answer as expected`);
writeRedirect(address);
console.log(`Ryujin is online: ${address}`);
