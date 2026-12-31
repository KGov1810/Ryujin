import { definitionOf, dragonOf, energyOf, modelOf, souls, stageOf } from '@ryujin/sim';
import type { Battle, PlacedDragon } from '@ryujin/sim';
import { counted } from './bestiary.ts';

const share = (percent: number): string => `${String(percent).replace('.', ',')} %`;

function soulConditionOf({ souls: worn, level, lives }: Battle, { id, felled }: PlacedDragon): string {
  const { thriving, grudge, name = '' } = worn[id] ? souls[worn[id]] : {};
  const gain = thriving ? Math.min(thriving.limit, thriving.damage * felled) : grudge ? Math.min(grudge.limit, grudge.damage * (level.lives - lives)) : undefined;
  return gain === undefined ? '' : `${name} : ${share(gain)} de dégâts en plus pour l’instant.`;
}

export const conditionOf = (battle: Battle, placed: PlacedDragon): string => `${abilityConditionOf(battle, placed)} ${soulConditionOf(battle, placed)}`.trim();

function abilityConditionOf(battle: Battle, placed: PlacedDragon): string {
  const { molts, mends, mirrors, hoards, drums, revives } = definitionOf(battle, placed.id);
  if (hoards) return `${share(Math.min(hoards.limit, hoards.percent * energyOf(battle, placed.id)))} de dégâts en plus pour l’instant.`;
  if (drums) return `Prochain coup de tambour : ${placed.beats} sur ${drums.every} attaques.`;
  if (revives) return battle.isRelit ? 'Il a déjà relevé le sanctuaire.' : 'Il n’a pas encore relevé le sanctuaire.';
  if (molts) {
    const stage = stageOf(battle, { ...placed, molting: 0 });
    const goal = [molts.middle.kills, molts.last.kills][stage];
    return goal === undefined ? 'Dernière forme atteinte.' : `Prochaine forme : ${placed.felled} sur ${goal} ennemis.`;
  }
  if (mends) return `${counted(battle.mended[placed.id] ?? 0, 'vie')} rendue${(battle.mended[placed.id] ?? 0) >= 2 ? 's' : ''} sur ${mends.most}.`;
  if (!mirrors) return '';
  const model = modelOf(battle, placed);
  return model ? `Il copie ${dragonOf(model.id).name}.` : 'Il ne copie personne.';
}
