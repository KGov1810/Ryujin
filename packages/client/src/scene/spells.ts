import { dragonIds } from '@ryujin/sim';
import type { DragonId } from '@ryujin/sim';
import { dokunuma } from './casts/dokunuma.ts';
import { enishi } from './casts/enishi.ts';
import { gaikotsu } from './casts/gaikotsu.ts';
import { goshiki } from './casts/goshiki.ts';
import { hayate } from './casts/hayate.ts';
import { hibana } from './casts/hibana.ts';
import { hotaru } from './casts/hotaru.ts';
import { iai } from './casts/iai.ts';
import { ibuki } from './casts/ibuki.ts';
import { inazuma } from './casts/inazuma.ts';
import { ishigaki } from './casts/ishigaki.ts';
import { kagami } from './casts/kagami.ts';
import { kazan } from './casts/kazan.ts';
import { kiba } from './casts/kiba.ts';
import { kinoko } from './casts/kinoko.ts';
import { kitsunebi } from './casts/kitsunebi.ts';
import { kodama } from './casts/kodama.ts';
import { kogane } from './casts/kogane.ts';
import { kumo } from './casts/kumo.ts';
import { kurayami } from './casts/kurayami.ts';
import { kurogane } from './casts/kurogane.ts';
import { mamori } from './casts/mamori.ts';
import { mogura } from './casts/mogura.ts';
import { nichirin } from './casts/nichirin.ts';
import { okibi } from './casts/okibi.ts';
import { renge } from './casts/renge.ts';
import { ryusei } from './casts/ryusei.ts';
import { sabi } from './casts/sabi.ts';
import { sango } from './casts/sango.ts';
import { shikkoku } from './casts/shikkoku.ts';
import { shizuku } from './casts/shizuku.ts';
import { suigin } from './casts/suigin.ts';
import { suzaku } from './casts/suzaku.ts';
import { taiko } from './casts/taiko.ts';
import { tatsuko } from './casts/tatsuko.ts';
import { toki } from './casts/toki.ts';
import { tsubame } from './casts/tsubame.ts';
import { tsukikage } from './casts/tsukikage.ts';
import { tsurara } from './casts/tsurara.ts';
import { wakaba } from './casts/wakaba.ts';
import type { Spell } from './casts/spell.ts';

export type { Cast, Shot } from './casts/spell.ts';

const spells: Readonly<Record<DragonId, Spell>> = {
  okibi, shizuku, hibana, ishigaki, wakaba, hayate, tsubame, kinoko, kiba, tsurara, dokunuma, kurogane, tsukikage, sango, sabi, hotaru, kumo, renge, kazan, inazuma, shikkoku, kodama, kitsunebi, tatsuko, ibuki, mogura, taiko, mamori, suigin, ryusei, gaikotsu, kagami, goshiki, iai, kogane, nichirin, kurayami, enishi, toki, suzaku,
};

const each = <Act extends keyof Spell>(act: Act): Readonly<Record<DragonId, Spell[Act]>> => Object.fromEntries(dragonIds.map((id) => [id, spells[id][act]])) as Record<DragonId, Spell[Act]>;

export const attacks = each('attack');
export const powers = each('power');
