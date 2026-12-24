# Mouvements de combat : conception

**Statut :** accord donné le 2026-12-23 (« their weapons and mob should move more realisticly, go ahead »).

## Pourquoi

En combat, les dragons donnent tous le même petit coup de tête (0,3 s) et les ennemis glissent : seules leurs jambes bougent, leurs armes restent figées. Les deux doivent paraître vivants.

## Décidé par le commanditaire

- Un dragon ne fait plus de tour à 360° quand il lance son pouvoir. Il se cabre et grossit, face à sa cible.
- L'attaque automatique des dragons est refaite.
- Les ennemis et leurs armes bougent de façon plus réaliste.

## Dragons : l'attaque

Trois temps : **recul** pendant les 0,16 s avant le tir, **détente** en 0,07 s au moment du tir, **retour** souple en 0,35 s avec un léger dépassement. Les dégâts tombent toujours à l'instant du tir. Le recul ne part que si une cible est à portée ; si elle disparaît, le dragon revient au repos. Il se tourne vers sa cible pendant le recul, sans à-coup.

| Geste | Dragons | Mouvement |
|---|---|---|
| Frappe au sol | Ishigaki, Kurogane | se dresse, puis s'abat ; le corps s'écrase un peu |
| Crachat | Okibi, Hibana, Wakaba, Tsurara, Dokunuma, Kazan, Kodama, Suigin, Gaikotsu | la tête et le cou reculent, puis sont projetés vers la cible |
| Coup d'aile | Hayate, Tsukikage, Inazuma, Kurayami | les ailes se lèvent, puis claquent ; le corps plonge |
| Griffe | Shikkoku | se ramasse, puis bondit vers la cible et revient |
| Fouet | Shizuku, Sango, Ryūsei | le corps ondule en arrière, puis se détend comme un fouet |
| Rayon tenu | Nichirin | pose penchée vers la cible, tenue tant qu'il tire ; aucun battement à chaque tir |

La tête, les ailes et la queue se plient vraiment, sur les modèles sculptés comme sur les formes de secours.

## Ennemis : la marche

- Le pied posé reste en place au sol, l'autre se lève et avance ; le genou plie.
- Le bassin monte et descend deux fois par cycle. Les épaules tournent à l'inverse du bassin, les bras balancent à l'inverse des jambes, la tête reste stable.
- Chaque ennemi a son propre décalage et une légère différence d'amplitude : pas de marche en rang parfait.

| Ennemi | Ce qui bouge en plus |
|---|---|
| Soldat | la lance tangue avec le bras droit, le bouclier suit le bras gauche avec retard |
| Coureur | buste penché, dagues qui pompent avec les bras, cape au vent |
| Chien | vrai galop : dos qui plie, pattes avant puis arrière, queue et tête en contrepoids |
| Porteur | pas lourd, le grand bouclier monte et descend et penche un peu, crête qui tremble |
| Soigneur | le bâton se plante au sol à chaque cycle, puis avance ; la robe ondule |
| Colosse | poids qui bascule d'un pied à l'autre, massue lente et en retard, épaules qui roulent |
| Maître-chasseur | grande cape, lance qui sert de canne, filet qui balance |
| Planeur | inchangé, sauf une légère inclinaison dans les virages |

- **Touché :** le buste part en arrière et l'arme sursaute (0,25 s).
- **Étourdi :** il s'arrête et vacille. **Gelé :** totalement immobile.
- **Ralenti :** la marche ralentit d'elle-même, car elle suit la distance parcourue.

## Limites

- `packages/sim` et `packages/server` ne changent pas.
- Aucun dessin de plus par image, aucun squelette, aucune dépendance, aucun modèle à refaire.
- « Réduire les animations » : pas de marche, de recul ni de sursaut, comme aujourd'hui.
- Doit rester fluide avec 9 dragons et 30 ennemis sur iPhone.

## Pas inclus

- Chute des ennemis à leur mort (la fumée reste), nouveaux modèles, sons.
