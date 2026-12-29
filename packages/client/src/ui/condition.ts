import { definitionOf, dragonOf, modelOf, stageOf } from '@ryujin/sim';
import type { Battle, PlacedDragon } from '@ryujin/sim';
import { counted } from './bestiary.ts';

export function conditionOf(battle: Battle, placed: PlacedDragon): string {
  const { molts, mends, mirrors } = definitionOf(battle, placed.id);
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
