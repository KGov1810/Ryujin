# Plan de l'étape 4 : les âmes de dragon

Référence validée le 24 décembre 2026 : [plan de l'étape 4](../../docs/step-4.md). Ce fichier garde les décisions techniques.

## Livraisons

1. Les 15 âmes à l'entraînement
2. Gain, ouverture, équipement et recyclage

Chaque livraison attend l'accord du joueur avant la suivante.

## Décisions techniques

- **Âmes en données :** `packages/sim/src/souls.ts` décrit les effets des 15 âmes. Le moteur lit ces effets avec `soulOf(battle, dragon)`, sans cas particulier par âme.
- **Combat :** `createBattle` reçoit les âmes portées (`Souls`, un dragon vers une âme). Sans âme, un combat donne exactement le même résultat qu'avant.
- **Hasard :** Fureur, Jumelle et Moisson tirent leur chance de l'empreinte du combat (`isLucky`), donc le serveur retrouve le même résultat.
- **Vivacité :** le temps gagné s'accumule (`lead`), sinon l'arrondi au tick la rendrait inutile sur les dragons rapides comme Shizuku.
- **Fureur :** `doubled` double tout ce que l'attaque inflige : coup, brûlure, ronces et doses de poison.
- **Ryujin :** `fusionsOf` ajoute 5 fusions. Les capacités continuent sur la même pente, jusqu'à 10 fusions.
- **Compatibilité :** `suits(soul, dragon)` refuse Longue-vue sur Kurayami et Perçante sur Kurogane.
- **Difficulté :** `usualCompany` n'a pas d'âme, donc les cartes et leurs couleurs ne changent pas.
- **Force :** `npm run balance:souls` donne un seul porteur à la fois, tour à tour parmi les 20 dragons, puis dans les tanières et dans des équipes de 5, 7 et 9.
- **Symboles :** un fichier d'une seule couleur par âme dans `packages/client/public/souls`. Pour en changer un, remplacer le fichier.
- **Textes :** `packages/client/src/ui/soul-texts.ts` lit les chiffres dans les données.
- **Bilan d'entraînement :** `battle.stats.dealt` compte la vie que chaque dragon fait perdre. L'apport d'une âme se mesure avec `rehearse` : mêmes placements, ennemis qui ne meurent pas. Dans un vrai combat, les dragons se volent les ennemis et le chiffre dépend du hasard.
- **Référence :** une partie de contrôle sur quatre porte des âmes.

### Livraison 2

- **Table `souls` :** une ligne par âme. `soul` est vide tant qu'elle est scellée, `dragon` dit qui la porte, `recycled` garde la trace d'une âme recyclée. `UNIQUE (player, dragon)` interdit deux âmes sur un dragon.
- **Âme offerte :** la colonne `players.greeted` dit qui l'a déjà reçue. `offerFirstSouls` passe au démarrage du serveur et à chaque inscription.
- **Gain :** tiré dans la même transaction que la victoire et gardé dans son résultat. Renvoyer un résultat ne donne rien de plus.
- **Rareté :** tirée à l'ouverture, avec `drawSoul`. Le numéro de la demande est écrit sur chaque âme ouverte : la même demande rend les mêmes âmes, même recyclées depuis.
- **Combat :** les âmes portées sont copiées dans `expeditions.souls` au départ. Les retirer ou les recycler pendant le combat ne change rien au résultat.
- **Sagesse :** l'expérience en plus est ajoutée sur le serveur, dans `reward`.
- **Demandes gardées :** `kept-request.ts` garde une invocation ou une ouverture jusqu'à ce que le joueur en voie le résultat.
- **Animation d'ouverture :** seule dans `soul-ceremony.ts` et `soul-ceremony.css`, dessin compris. Pour la remplacer, garder `play(souls, shown)` et `isPlaying`.
- **Fluidité de l'ouverture :** l'œuf et les lumières sont des images (`public/souls`), et l'œuf n'a qu'une seule animation. Safari sort de la voie rapide dès que deux animations bougent le même élément.
- **Images à jour :** portraits, modèles, effets et symboles sont vérifiés à chaque chargement (`no-cache` dans `_headers`). Un nouveau dessin se voit tout de suite, et un fichier inchangé ne se télécharge pas deux fois.
- **Écrans :** deux âmes identiques se valent, donc `stockOf` les regroupe. Il n'y a jamais plus de 15 lignes.

### Dessin à part

- **Pourquoi :** en économie d'énergie, l'iPhone limite une page à 30 images par seconde, mais pas un dessin fait dans un worker. Mesuré sur l'iPhone du joueur : 24 images contre 58.
- **Un seul moteur :** `Theatre` réunit le combat, la carte, le dragon de l'accueil et le sanctuaire. Il tourne dans un worker, ou dans la page si le worker ne peut pas dessiner. `openShow` choisit.
- **Qui décide :** le moteur garde le vrai combat et l'enregistrement que juge le serveur. La page garde une copie (`RemoteGame`) pour répondre tout de suite au doigt, avec les mêmes règles et la même caméra (`Board`, `MapSight`).
- **Échanges :** `orders.ts` décrit les ordres de la page et les réponses du moteur. Un numéro de manche écarte les nouvelles du combat d'avant.
- **Rythme :** `Pace` suit les images du worker. Si le téléphone les limite aussi, il passe à une horloge à 60 images par seconde.
- **Position à l'écran :** la page mesure les textes et les boutons, et envoie la place du dragon de l'accueil et du sanctuaire (`View`).
- **Dans `scene/`, pas de `window` ni de `document` :** ils n'existent pas dans un worker. Passer par `isCalm`, `loadPicture` et `createBoard`.
- **Essais :** `?drawing=page` force le dessin dans la page. Les parties automatiques qui regardent dans le moteur s'en servent.

## Force des 15 âmes

Écart de victoires en points, avec un seul porteur.

| Âme | 3 dragons | Bon joueur | Joueur ordinaire | Boss | 5 dragons | 9 dragons |
| --- | --- | --- | --- | --- | --- | --- |
| Force | +4,6 | +5,0 | +4,2 | +0,7 | +10,2 | +1,5 |
| Vivacité | +3,9 | +4,4 | +3,3 | +0,6 | +11,2 | +2,0 |
| Économie | +4,0 | +4,1 | +4,0 | −1,5 | +7,3 | 0,0 |
| Brume | +2,7 | +2,8 | +2,6 | +5,5 | +13,3 | +2,8 |
| Sagesse | 0,0 | 0,0 | 0,0 | 0,0 | 0,0 | 0,0 |
| Perçante | +10,8 | +13,3 | +8,3 | +5,2 | +17,2 | +3,1 |
| Chasseresse | +8,3 | +10,1 | +6,5 | +1,8 | +13,5 | +2,9 |
| Moisson | +9,7 | +12,2 | +7,1 | +1,6 | +15,5 | +3,0 |
| Braises | +8,7 | +9,5 | +7,8 | +2,4 | +13,3 | +2,8 |
| Longue-vue | +13,6 | +14,2 | +13,0 | +9,6 | +18,3 | +8,0 |
| Fureur | +12,3 | +13,8 | +10,9 | +9,1 | +15,8 | +5,6 |
| Tueuse de géants | +12,8 | +15,1 | +10,6 | +11,7 | +19,0 | +3,9 |
| Jumelle | +20,0 | +22,4 | +17,6 | +15,6 | +24,5 | +7,6 |
| Meute | +5,2 | +7,4 | +3,1 | +5,9 | +15,5 | +4,9 |
| Ryujin | +38,0 | +39,2 | +36,7 | +34,4 | +48,3 | +15,0 |

Sans âme, les victoires vont de 20,4 % (joueur ordinaire) à 37,8 % (bon joueur) à 3 dragons. Avec une âme par dragon, un bon joueur passe de 46 à 78 % à son niveau.
