import { dragonIds } from '@ryujin/sim';
import type { DragonId } from '@ryujin/sim';
import { dokunuma } from './casts/dokunuma.ts';
import { gaikotsu } from './casts/gaikotsu.ts';
import { hayate } from './casts/hayate.ts';
import { inazuma } from './casts/inazuma.ts';
import { ishigaki } from './casts/ishigaki.ts';
import { kazan } from './casts/kazan.ts';
import { kodama } from './casts/kodama.ts';
import { kurayami } from './casts/kurayami.ts';
import { kurogane } from './casts/kurogane.ts';
import { nichirin } from './casts/nichirin.ts';
import { ryusei } from './casts/ryusei.ts';
import { sango } from './casts/sango.ts';
import { shikkoku } from './casts/shikkoku.ts';
import { suigin } from './casts/suigin.ts';
import { tsukikage } from './casts/tsukikage.ts';
import { tsurara } from './casts/tsurara.ts';
import { wakaba } from './casts/wakaba.ts';
import type { Spell } from './casts/spell.ts';

export type { Cast, Shot } from './casts/spell.ts';

const okibi: Spell = {
  attack: (effects, { from, points }) => effects.breathe(from, points[0]),
  power: (effects, { center, radius, points }) => effects.blaze(center, radius, points),
};

const shizuku: Spell = {
  attack: (effects, { from, points }) => effects.lob('water', from, points[0]),
  power: (effects, { center, radius, points }) => effects.surge('water', center, radius, points),
};

const hibana: Spell = {
  attack: (effects, { from, points }) => effects.strike('lightning', [from, ...points]),
  power: (effects, { points }) => effects.storm('lightning', points),
};

const spells: Readonly<Record<DragonId, Spell>> = {
  okibi, shizuku, hibana, ishigaki, wakaba, hayate, tsurara, dokunuma, kurogane, tsukikage, sango, kazan, inazuma, shikkoku, kodama, suigin, ryusei, gaikotsu, nichirin, kurayami,
};

const each = <Act extends keyof Spell>(act: Act): Readonly<Record<DragonId, Spell[Act]>> => Object.fromEntries(dragonIds.map((id) => [id, spells[id][act]])) as Record<DragonId, Spell[Act]>;

export const attacks = each('attack');
export const powers = each('power');
