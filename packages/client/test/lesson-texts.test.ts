import type { Player } from '@ryujin/server/protocol';
import { canPlace, canUnleash, createBattle, dragonIds, dragons, lessonLevel, step } from '@ryujin/sim';
import type { Battle, DragonId } from '@ryujin/sim';
import { describe, expect, it } from 'vitest';
import { describePage, hintOf } from '../src/ui/lesson-texts.ts';
import { noQuests } from './players.ts';

const team: DragonId[] = ['ishigaki', 'okibi', 'ryusei'];
const newcomer: Player = { name: 'Léa', rank: 1, experience: 0, shards: 100, dragons: dragonIds.filter((id) => team.includes(id)).map((id) => ({ id, rank: 1, experience: 0, fusions: 0, spares: 0 })), team, sealed: 1, events: [], quests: noQuests, lesson: null, tips: [], eventsEndIn: 3_600_000, souls: [], won: [] };

const cells = Array.from({ length: 40 * 20 }, (_, i) => ({ q: (i % 40) - 20, r: Math.trunc(i / 40) }));

function placed(dragon: DragonId): Battle {
  const battle = createBattle(lessonLevel(dragon), 1, { [dragon]: 1 });
  step(battle, [{ type: 'place', dragon, hex: cells.find((hex) => canPlace(battle, dragon, hex) === 'ok')! }]);
  return battle;
}

describe('the pages of the lesson', () => {
  it('greet the player by name', () => {
    expect(describePage(0, newcomer, false).text).toMatch(/^Léa, je suis Ryujin/);
  });

  it('present the first dragon drawn, whatever the order of the collection', () => {
    expect(newcomer.dragons[0]!.id).not.toBe('ishigaki');
    expect(describePage(1, newcomer, false)).toMatchObject({ title: 'Ishigaki', next: 'Combattre', other: 'Passer le combat' });
  });

  it('only praise a player who fought', () => {
    expect(describePage(2, newcomer, true).title).toBe('Bien joué');
    expect(describePage(2, newcomer, false).title).toBe('Ton équipe');
    expect(describePage(2, newcomer, false).text).not.toContain('sauvé');
  });

  it('end with the whole team and the shards of the lesson', () => {
    const { text, next, other } = describePage('gift', newcomer, true);
    expect(text).toContain('Ishigaki, Okibi et Ryūsei');
    expect(text).toContain('100 éclats');
    expect([next, other]).toEqual(['Invoquer un dragon', 'Plus tard']);
  });
});

describe('the guide of the first battle', () => {
  it('says where each dragon goes', () => {
    expect(hintOf(createBattle(lessonLevel('okibi'), 1, { okibi: 1 }), 'okibi')).toEqual({ id: 'place', text: 'Glisse la carte Okibi sur une case d’herbe, près du chemin.' });
    expect(hintOf(createBattle(lessonLevel('ishigaki'), 1, { ishigaki: 1 }), 'ishigaki').text).toBe('Glisse la carte Ishigaki sur une case du chemin.');
  });

  it('waits for the energy, asks for the power, then lets the player finish, with every dragon whose power works alone', () => {
    for (const dragon of dragonIds.filter((id) => !dragons[id].power.echoes && !dragons[id].power.hastens)) {
      const battle = placed(dragon);
      expect(hintOf(battle, dragon), dragon).toMatchObject({ id: 'gather', text: expect.stringContaining(`il en faut ${dragons[dragon].power.cost}`) as string });
      while (battle.status === 'running' && canUnleash(battle, dragon) !== 'ok') step(battle, []);
      expect(hintOf(battle, dragon), dragon).toMatchObject({ id: 'power', text: expect.stringContaining(dragons[dragon].power.name) as string });
      step(battle, [{ type: 'power', dragon }]);
      expect(hintOf(battle, dragon).id, dragon).toBe('defend');
    }
  });
});
