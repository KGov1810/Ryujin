# Travailler à deux sur Ryujin

Deux personnes avancent en même temps, chacune avec son IA. Ce fichier fixe qui touche à quoi, pour ne pas refaire ou écraser le travail de l’autre.

- **Côté code :** Kévin (KGov1810).
- **Côté design :** SamsGhDev.

Avant de modifier un fichier, sache pour quel côté tu travailles. Si tu ne le sais pas, demande-le à la personne qui te parle.

## Qui touche à quoi

Un test suit le fichier qu’il vérifie. Un nouveau fichier suit le dossier où il est créé.

### Design

| Où | Quoi |
| --- | --- |
| `packages/client/public/` | Modèles, portraits, images (sauf `_headers` et `manifest.webmanifest`) |
| `packages/client/src/icons/`, `packages/client/src/models/` | Symboles et formes des dragons |
| `packages/client/src/scene/casts/` | Apparence des pouvoirs |
| `packages/client/src/scene/` | Décors, boss, ennemis, tours, animations et effets, sauf les fichiers listés plus bas |
| `packages/client/src/ui/` | Seulement `summon.css`, `summon-scenery.ts`, `summon-shots.ts` et `rouse.ts` |
| `packages/client/` | `map.ts`, `portraits.ts`, `spells.ts` et leurs pages |
| `scripts/` | `atlas.ts`, `charts.ts`, `marks.ts`, `mend.ts`, `models.ts`, `portraits.ts`, `spells.ts`, `surface.ts` et les fichiers `.py` |
| `docs/art/`, `docs/superpowers/` | Recherches et plans du design |

### Code

| Où | Quoi |
| --- | --- |
| `packages/sim/`, `packages/server/` | Règles, équilibre, comptes, gains |
| `packages/client/src/` | `main.ts`, `board.ts`, `account.ts`, `session.ts`, `kept-*.ts`, `live/` et `theatre/` |
| `packages/client/src/ui/` | Fonctionnement, textes et mise en page des écrans, sauf les fichiers du design |
| `packages/client/src/scene/` | `biomes.ts`, `camera.ts`, `glows.ts`, `highlight.ts`, `kinds.ts`, `map-sight.ts`, `motion.ts`, `pictures.ts`, `quality.ts`, `seat-rings.ts`, `strikes.ts`, `units.ts`, `walk.ts`, `zones.ts` |
| `scripts/` | Le reste |
| `docs/*.md`, `tasks/`, `README.md`, `.github/`, configuration | Le reste du dépôt |

### Fichiers communs

Presque tous les conflits viennent d’ici :

- `packages/client/index.html`
- `packages/client/src/game.ts`
- `packages/client/src/style.css`
- `packages/client/src/scene/` : `dragons.ts`, `effects.ts`, `enemies.ts`, `stage.ts`, `terrain.ts`, `worldmap.ts`

Pour ces fichiers :

1. Ne change que les lignes nécessaires. Pas de renommage, de déplacement ni de remise en forme.
2. Mets le nouveau code dans un nouveau fichier, et n’ajoute ici que l’appel.
3. Si une branche ouverte touche déjà le même fichier, préviens la personne qui te parle avant de commencer.

## Sortir de son côté

- **Besoin d’un changement chez l’autre :** demande-le par un message, ou limite-toi à quelques lignes et signale-les dans la pull request.
- **Nouveau contenu (biome, boss, écran) :** le côté code livre une version simple et provisoire, puis le design l’habille. Le côté code ne refait pas un décor déjà habillé.
- **Règle qui change un décor existant (cases, chemin, eau) :** le côté code prévient avant de commencer, et le design adapte le décor.
- **Noms et paramètres exportés :** ne les change pas dans un fichier utilisé par l’autre côté sans le prévenir.

## Avant de commencer

1. Récupère `main` et regarde les branches en cours :

   ```
   git fetch origin
   git branch -r --no-merged origin/main
   git diff --name-only origin/main...origin/<branche>
   ```

2. Si un fichier que tu vas modifier apparaît dans une de ces branches, arrête-toi et dis-le à la personne qui te parle. La branche envoyée en premier est prioritaire.
3. Côté design, pars du dernier `main`, envoie la branche dès le premier commit et ouvre une pull request en brouillon. Elle dit ce que tu fais et quels fichiers tu touches.

## Pendant le travail

- Une branche porte un seul sujet et vise 2 jours au plus.
- Reprends `main` dans ta branche chaque jour, avec une fusion et sans réécrire l’historique déjà envoyé.
- Lance `npm run fingerprint` seulement du côté code : `packages/sim/src/reference.ts` ne change que si les règles changent.

## Avant d’envoyer sur main

1. Essaie la fusion avec chaque branche en cours. Cette commande ne modifie rien et donne les fichiers en conflit :

   ```
   git merge-tree --write-tree --name-only HEAD origin/<branche>
   ```

2. En cas de conflit, préviens la personne qui te parle avant d’envoyer.
3. Un envoi sur `main` met le jeu en ligne : il faut toujours l’accord de Kévin. Le design passe par une pull request.

## Résoudre un conflit

- La branche fusionnée en second s’adapte.
- Pour l’apparence, on garde la version du design. Pour les règles et le fonctionnement, celle du code.
- Si les deux ne peuvent pas tenir ensemble, demande aux deux personnes. Ne supprime jamais le travail de l’autre pour faire passer la fusion.
- Relance les tests après la résolution.
