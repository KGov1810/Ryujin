# Les boutons du sanctuaire : plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** donner aux boutons et aux compteurs l'aspect laque, pierre, bois et ferrures validé sur maquette, sans changer leur place, leur taille ni leur texte.

**Architecture:** cinq dessins vectoriels, un par matière, posés avec `border-image` : les coins gardent leur forme, le milieu s'étire. Tout passe par les règles communes `.button` et `.chip`. L'épaisseur sous le bouton déborde de 5 px, comme l'ombre d'aujourd'hui, donc rien ne bouge à l'écran.

**Tech Stack:** CSS, SVG, Vite 8, vitest, Playwright.

**Spec:** [2026-12-24-shrine-buttons-design.md](../specs/2026-12-24-shrine-buttons-design.md)

## Global Constraints

- Ni la place, ni la taille, ni le texte, ni le rôle d'un bouton ne changent.
- Ne pas toucher : cartes de dragon, tuiles, âmes, ligne « Équipe » (`#open-squad`), liens (`.link`), panneaux, `soul-ceremony.ts`, `soul-ceremony.css`, `rouse.ts`.
- Aucune dépendance de plus. Aucun commentaire dans le code.
- Contraste du texte : au moins 4,5 pour 1 sur les boutons actifs.
- Chaque dessin pèse moins de 4 096 octets : Vite le met alors dans le CSS, sans téléchargement en plus.
- La couleur unie reste sous le dessin, en secours.
- Écrans à vérifier : 320 × 568, 393 × 852, 852 × 393.
- Commits signés avec l'adresse GitHub no-reply. Rien n'est envoyé sur GitHub sans accord.
- Les tests Playwright lisent le jeu construit : lancer `npm run build -w packages/client` avant chacun.
- Sous Windows, lancer les tests depuis `C:\` avec un C majuscule, sinon vitest échoue sur tous les fichiers.

## Review Focus

- Texte long sur un petit écran (« Entraînement », « Lancer la vague 8 ») : il reste entre les ferrures (tâches 1 et 2, test des écrans).
- Bouton bas (44 px, téléphone à l'horizontale) : les ferrures du haut et du bas ne se chevauchent pas (même test).
- Visiteur sans compte : « Jouer sans compte » reste un simple lien, sans planche ni ombre (tâche 1).
- Dessin bloqué par la règle de sécurité du site : aucun blocage dans la console, et la couleur de secours est là (tâche 1).
- Navigation au clavier : le contour doré reste visible autour de la nouvelle forme (tâche 1).

## Fichiers

| Fichier | Rôle |
|---|---|
| `packages/client/src/icons/{lacquer,stone,charred,timber,gilded}.svg` (nouveaux) | un dessin par matière |
| `packages/client/src/style.css` | règles `.button`, `.chip`, `#wave`, `#map-friends`, visiteur |
| `packages/client/src/ui/summon.css` | taille des ferrures, retrait du style indisponible à part |
| `packages/client/test/buttons.test.ts` (nouveau) | poids et contraste des dessins |
| `e2e/buttons.spec.ts` (nouveau) | états, et place du texte sur tous les écrans |

---

### Task 1: Les dessins et les grands boutons

**Files:**
- Create: `packages/client/src/icons/lacquer.svg`, `stone.svg`, `charred.svg`, `timber.svg`, `gilded.svg`
- Modify: `packages/client/src/style.css` (`:root`, `.actions .button`, `.button` et ses variantes, `body[data-account='guest'] #play`)
- Modify: `packages/client/src/ui/summon.css` (`.offers .button`, `.offers .button:disabled`)
- Test: `packages/client/test/buttons.test.ts`, `e2e/buttons.spec.ts`

**Interfaces:**
- Produces: les cinq dessins, tous de 160 × 62, à découper en `24 24 29`. La variable CSS `--corner` donne la taille des ferrures. Dans `e2e/buttons.spec.ts`, `problemsOf(page: Page, selector: string): Promise<string[]>` rend une ligne par défaut trouvé.

- [ ] **Step 1: Copier les dessins validés**

Ils sont dans `docs/superpowers/mockup/shrine-buttons/` du dossier principal, qui n'est pas sur GitHub. Les copier tels quels. `approved.png` et `sizes.png`, au même endroit, montrent le résultat attendu.

- [ ] **Step 2: Écrire le test des dessins** dans `packages/client/test/buttons.test.ts`

```ts
const labels = { lacquer: '#ffffff', stone: '#1e2233', charred: '#ffffff', timber: '#ffffff', gilded: '#1e2233' };

describe.each(Object.entries(labels))('%s', (name, label) => {
  it('is light enough to travel inside the style sheet', () => {
    expect(statSync(new URL(`${name}.svg`, folder)).size).toBeLessThan(4096);
  });
  it('is cut like the others', () => {
    expect(drawing(name)).toContain('viewBox="0 0 160 62"');
  });
  it('keeps its label readable', () => {
    for (const colour of faceOf(name)) expect(contrast(label, colour)).toBeGreaterThanOrEqual(4.5);
  });
});

it('keeps the turquoise of the friends readable on the timber', () => {
  for (const colour of faceOf('timber')) expect(contrast('#8fe6e0', colour)).toBeGreaterThanOrEqual(4.5);
});
```

`faceOf(name)` rend les deux dernières couleurs du dégradé `id="f"` : le texte se trouve entre elles. `contrast` suit la formule WCAG 2.

- [ ] **Step 3: Lancer le test des dessins**

Run: `npx vitest run packages/client/test/buttons.test.ts`
Expected: PASS, 16 tests. Il vérifie des fichiers déjà validés : s'il échoue, le dessin copié n'est pas le bon.

- [ ] **Step 4: Écrire les tests des états** dans `e2e/buttons.spec.ts`

`styleOf(page, selector)` rend `borderImageSource`, `backgroundColor`, `filter`, `textShadow` et `outlineStyle` calculés. Vite peut écrire le dessin en `data:` : comparer avec le contenu décodé, en cherchant la première couleur du dégradé `f` (`#df5a43` laque, `#eceff2` pierre, `#7d3331` laque brûlée, `#434a72` bois, `#fff0a8` doré).

| Test | Vérifie |
|---|---|
| `each kind of button wears its own material` | `#play` laque, `#open-collection` pierre, `#erase` laque brûlée |
| `erasing the account turns bright before it is confirmed` | après un appui sur `#erase` : laque rouge |
| `a visitor keeps a plain link to play` | invité (`/api/me` en 401) : `#play` a `borderImageSource: none` et `textShadow: none` |
| `an unavailable button fades but keeps its material` | `#summon-ten` avec 0 éclat : `filter: saturate(0.35) brightness(0.75)`, laque |
| `a pressed button sinks and darkens` | souris enfoncée sur `#open-collection` : `brightness(0.88)` |
| `the keyboard outline stays` | `#play` atteint avec Tab : `outlineStyle: solid` |
| `the materials pass the security policy` | aucun message `Content Security Policy`, et `backgroundColor` de `#play` vaut `rgb(200, 64, 47)` |

- [ ] **Step 5: Écrire le test de tous les écrans** dans `e2e/buttons.spec.ts`

`problemsOf` montre chaque bouton là où il vit : il enlève `hidden` de ses parents, ouvre son `dialog`, met `data-place="open"` sur `#sheet`, mesure, puis remet tout en place. La formule de la place libre, à garder telle quelle :

```ts
const room = Math.min(...words.flatMap((word) => {
  const trim = word.height * 0.2;
  return [word.left - box.left, box.right - word.right].flatMap((side) => [
    side / corner + (word.top + trim - box.top) / corner,
    side / corner + (box.bottom + lip - word.bottom + trim) / base,
  ]);
}));
```

`words` : les rectangles d'un `Range` sur le contenu. `corner` et `base` : première et troisième valeurs de `border-image-width`. `lip` : le débord du bas de `border-image-outset`. Une place inférieure à 1,07 veut dire que le texte touche une ferrure.

Défauts signalés : `touches a fitting` (place < 1,07), `is cut` (texte hors du bouton), `fittings overlap` (`corner + base > hauteur + lip` ou `2 × corner > largeur`).

Textes les plus longs, posés avant la mesure :

```ts
const longest = { '#wave': 'Lancer la vague 8', '#lives': '20', '#map-name': 'Essai, niveau 3', '#map-shards': '12 340', '#map-friends': '9 amis', '#unleash': 'Floraison (12)', '#retreat': 'Retirer (+10)', '#hoard-many': 'Ouvrir 10', '#ceremony-next': 'Continuer', '#ceremony-count': '10 sur 10', '#hatching-next': 'Continuer', '#hatching-count': '10 sur 10', '#erase': 'Confirmer : tout effacer' };
```

Le test `no label touches a fitting at ${width}x${height}` tourne pour les 3 écrans et pour `data-account` à `member`, `guest` et `offline` : `expect(await problemsOf(page, '.button')).toEqual([])`. Il vérifie aussi que plus de 20 boutons ont été mesurés, pour ne pas réussir à vide. Exclure `#play` pour l'invité : c'est un lien.

- [ ] **Step 6: Lancer les tests des états et des écrans**

Run: `npx playwright test e2e/buttons.spec.ts --project=android`
Expected: FAIL, car `borderImageSource` vaut `none`.

- [ ] **Step 7: Changer les styles**

Dans `style.css`, remplacer les règles `.button` à `.button.danger.is-armed` par :

```css
.button {
  --corner: 22px;
  width: min(100%, 320px);
  min-height: 60px;
  padding: 0 20px 3px;
  border: 2px solid transparent;
  border-image: url('./icons/lacquer.svg') 24 24 29 fill / var(--corner) var(--corner) calc(var(--corner) + 5px);
  border-image-outset: 0 0 5px;
  border-radius: 8px;
  background: var(--torii);
  color: #ffffff;
  font-size: 27px;
  font-weight: 600;
  text-shadow: 0 1px 2px rgb(0 0 0 / 0.45);
  transition: transform 120ms var(--press), filter 120ms var(--press);
}

.button:active { transform: translateY(3px); filter: brightness(0.88); }

.button:is(.plain, .danger) { --corner: 20px; min-height: 52px; font-size: 21px; }
.button.plain { border-image-source: url('./icons/stone.svg'); background: var(--stone); color: var(--ink); text-shadow: 0 1px 0 rgb(255 255 255 / 0.7); }
.button.danger { border-image-source: url('./icons/charred.svg'); background: #6e2a2a; }
.button.danger.is-armed { border-image-source: url('./icons/lacquer.svg'); background: var(--torii); }
.button:disabled { filter: saturate(0.35) brightness(0.75); }
```

Puis :
- Après ces règles, ajouter `.actions .button.button { --corner: 16px; }`. La classe répétée passe devant `.button:is(.plain, .danger)`. Ne pas toucher à la règle `.actions .button` existante : la rendre plus précise changerait la hauteur et le texte des boutons gris.
- `body[data-account='guest'] #play` : remplacer `box-shadow: none` par `border-image: none; text-shadow: none`.
- `:root` : retirer `--torii-deep`, qui ne sert plus.
- `summon.css`, `.offers .button` : ajouter `--corner: 16px`. Supprimer `.offers .button:disabled`, la règle commune suffit.

- [ ] **Step 8: Relancer les tests de la tâche**

Run: `npx playwright test e2e/buttons.spec.ts --project=android`
Expected: PASS. Si un texte touche une ferrure, baisser `--corner` pour ce bouton seulement, 12 px au minimum. Ne pas réduire le texte.

- [ ] **Step 9: Commit**

`feat: dress the buttons in lacquer, stone and gold`

---

### Task 2: Les petits boutons et les compteurs

**Files:**
- Modify: `packages/client/src/style.css` (`.chip`, `button.chip`, `#wave`, `#map-friends`, `#top .chip` et `#top #wave` sous 350 px)
- Test: `e2e/buttons.spec.ts`

**Interfaces:**
- Consumes: `timber.svg`, `gilded.svg`, `problemsOf(page, selector)` et `styleOf(page, selector)` de la tâche 1.

- [ ] **Step 1: Ajouter les tests**

| Test | Vérifie |
|---|---|
| `the counters and small buttons are made of timber` | `#pause`, `#speed`, `#map-home` : bois |
| `the wave turns to gold only when it can be called` | `#wave` désactivé : bois. Activé : doré, texte `rgb(30, 34, 51)` |
| `the friends keep their turquoise` | `#map-friends` : bois, texte `rgb(143, 230, 224)` |

Dans le test des écrans, remplacer le sélecteur `.button` par `.button, .chip`.

- [ ] **Step 2: Lancer les tests**

Run: `npx playwright test e2e/buttons.spec.ts --project=android`
Expected: FAIL sur les trois nouveaux tests.

- [ ] **Step 3: Changer les styles** dans `style.css`

`.chip` garde sa taille et son texte. Seules ces propriétés changent :

```css
  padding: 0 12px 3px;
  border: 1px solid transparent;
  border-image: url('./icons/timber.svg') 24 24 29 fill / 14px 14px 18px;
  border-radius: 8px;
  background: #2d3252;
```

- Retirer `button.chip:active { transform: scale(0.93) }`. La règle `.button:active` devient `.button:active, button.chip:active`, et `button.chip` prend la même `transition` que `.button`.
- `#wave:not(:disabled)` : ajouter `border-image-source: url('./icons/gilded.svg')`.
- `#map-friends` : retirer `border-color` et `background`, ajouter `color: #8fe6e0`.
- Sous 350 px : `#top .chip` passe à `padding: 0 9px 3px` et `#top #wave` à `padding: 0 2px 3px`.

- [ ] **Step 4: Relancer les tests touchés**

Run: `npx playwright test e2e/buttons.spec.ts e2e/interface.spec.ts --project=android`
Expected: PASS, y compris `the wave label stays on one line on a small phone`.

- [ ] **Step 5: Commit**

`feat: carve the counters and small buttons in dark timber`

---

### Task 3: Vérifier à l'œil et tout relancer

**Files:**
- Modify: `docs/superpowers/specs/2026-12-24-shrine-buttons-design.md` (état et résultats)

- [ ] **Step 1: Captures**

Avec un script hors du dépôt, photographier aux 3 tailles : accueil (membre, invité, hors ligne), carte, combat avec la fiche d'un dragon, pause, résultat, invocation, âmes, compte, équipe, fiche de collection. Ajouter l'accueil et le combat dans WebKit avec `deviceScaleFactor: 3`, pour vérifier la netteté sur iPhone. Comparer avec `approved.png`.

- [ ] **Step 2: Montrer les captures à l'utilisateur** et attendre son accord avant de continuer.

- [ ] **Step 3: Toute la suite, une seule fois**

Run, en parallèle :
- `npx vitest run --shard=1/2 --maxWorkers=40%` et `--shard=2/2`
- `npm run build`

Puis, en parallèle, avec un `E2E_PORT` et un `--output` différents :
- `npx playwright test --shard=1/2` et `--shard=2/2`

Expected: tout passe.

- [ ] **Step 4: Mettre à jour la spec**, avec l'état et le nombre d'écrans vérifiés, puis commit.

`docs: record the checks of the shrine buttons`

- [ ] **Step 5: Demander à l'utilisateur** avant d'envoyer la branche ou d'ouvrir une pull request.
