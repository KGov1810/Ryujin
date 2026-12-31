import { dragonIds, dragons, effortOf, soulIds, souls, starterIds, suits } from '@ryujin/sim';
import type { Biome, DragonId, SoulId, Souls, Trial } from '@ryujin/sim';
import { abilityOf, elements, powerTexts, rarityTexts } from './bestiary.ts';
import { biomeTexts, effortTexts, threatTexts } from './cards.ts';
import { createButton, element, setLabel, setText, setVariable } from './dom.ts';
import { trialLines } from './soul-offers.ts';
import type { SoulPicker } from './soul-picker.ts';
import { showSoul } from './souls.ts';
import { portraitOf } from './summon-tiles.ts';
import { Tabs } from './tabs.ts';

export interface Drill {
  threat: Trial;
  biome: Biome;
  difficulty: number;
  place: number;
  team: DragonId[];
  souls: Souls;
}

const STORAGE_KEY = 'ryujin.training';
const MAX_TEAM = 9;
const MAX_DIFFICULTY = 20;
const PLACES = 1000;
const INVITATION = `Touche un dragon pour l’ajouter ou le retirer, ${MAX_TEAM} au maximum.`;
const threats = [...Object.keys(threatTexts), 'boss'] as Trial[];
const biomes = Object.keys(biomeTexts) as Biome[];

type Choice = Omit<Drill, 'place'>;

function keptSouls(team: readonly DragonId[], worn: Souls): Souls {
  const kept = team.filter((id) => soulIds.includes(worn[id]!) && suits(worn[id]!, id));
  return Object.fromEntries(kept.map((id) => [id, worn[id]]));
}

export function withSoul(worn: Souls, team: readonly DragonId[], soul: SoulId | null): Souls {
  const next = { ...worn };
  for (const id of team) {
    if (!soul) delete next[id];
    else if (suits(soul, id)) next[id] = soul;
  }
  return next;
}

export function parseChoice(stored: string): Partial<Choice> {
  try {
    const { threat, biome, difficulty, team, souls: worn } = JSON.parse(stored) as Partial<Choice>;
    const known = dragonIds.filter((id) => Array.isArray(team) && team.includes(id)).slice(0, MAX_TEAM);
    return {
      ...(threats.includes(threat!) ? { threat: threat! } : {}),
      ...(biomes.includes(biome!) ? { biome: biome! } : {}),
      ...(Number.isInteger(difficulty) ? { difficulty: Math.min(MAX_DIFFICULTY, Math.max(1, difficulty!)) } : {}),
      ...(known.length > 0 ? { team: known, souls: keptSouls(known, worn ?? {}) } : {}),
    };
  } catch {
    return {};
  }
}

function readChoice(): Partial<Choice> {
  try {
    return parseChoice(localStorage.getItem(STORAGE_KEY) ?? '{}');
  } catch {
    return {};
  }
}

function saveChoice(choice: Choice): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(choice));
  } catch {
    return;
  }
}

export class Training {
  private readonly threatButtons = new Map<Trial, HTMLButtonElement>();
  private readonly biomeButtons = new Map<Biome, HTMLButtonElement>();
  private readonly dragonButtons = new Map<DragonId, HTMLButtonElement>();
  private readonly wearers = new Map<DragonId, HTMLButtonElement>();
  private readonly picker: SoulPicker;
  private readonly slider = element<HTMLInputElement>('drill-difficulty');
  private readonly note = element('drill-note');
  private readonly tabs = new Tabs('training', [
    { id: 'fight', name: 'Combat', page: element('drill-fight') },
    { id: 'team', name: 'Équipe', page: element('drill-team') },
    { id: 'souls', name: 'Âmes', page: element('drill-wearing') },
  ]);
  private rank = 1;
  private choice: Choice = { threat: 'horde', biome: 'forest', difficulty: 1, team: [...starterIds], souls: {} };

  constructor(picker: SoulPicker, start: (drill: Drill) => void) {
    this.picker = picker;
    for (const id of threats) {
      const button = createButton('button plain', () => this.change({ threat: id }));
      button.textContent = id === 'boss' ? 'Boss' : threatTexts[id].name;
      this.threatButtons.set(id, button);
    }
    for (const id of biomes) {
      const button = createButton('button plain', () => this.change({ biome: id }));
      button.textContent = biomeTexts[id].name;
      this.biomeButtons.set(id, button);
    }
    for (const id of dragonIds) {
      const button = createButton('recruit', () => this.toggle(id));
      button.dataset['element'] = elements[id];
      button.innerHTML = `<img src="./portraits/${id}.webp" alt="" loading="lazy" draggable="false"><span>${dragons[id].name}</span>`;
      this.dragonButtons.set(id, button);
      this.wearers.set(id, this.createWearer(id));
    }
    element('drill-threats').append(...this.threatButtons.values());
    element('drill-biomes').append(...this.biomeButtons.values());
    element('drill-dragons').append(...this.dragonButtons.values());
    element('drill-souls').prepend(...this.wearers.values());
    element('drill-everyone').addEventListener('click', () => this.offerSouls(this.choice.team));
    let held = this.slider.valueAsNumber;
    this.slider.addEventListener('pointerdown', () => (held = this.slider.valueAsNumber));
    this.slider.addEventListener('pointercancel', () => this.change({ difficulty: held }));
    this.slider.addEventListener('input', () => this.change({ difficulty: this.slider.valueAsNumber }));
    element('drill-start').addEventListener('click', () => start({ ...this.choice, place: Math.trunc(Math.random() * PLACES) }));
  }

  open(rank: number): void {
    this.rank = rank;
    this.tabs.show('fight');
    setText(element('drill-terms'), `Tes dragons se battent à ton niveau (${rank}). L’entraînement ne rapporte rien.`);
    setText(this.note, INVITATION);
    this.change({ difficulty: Math.min(MAX_DIFFICULTY, rank), ...readChoice() });
  }

  private createWearer(id: DragonId): HTMLButtonElement {
    const button = createButton('wearer', () => this.offerSouls([id]));
    button.dataset['element'] = elements[id];
    button.innerHTML = `<img src="${portraitOf(id)}" alt="" loading="lazy" draggable="false"><i class="soul-badge"></i><span><b>${dragons[id].name}</b><small></small></span>`;
    return button;
  }

  private offerSouls(team: readonly DragonId[]): void {
    const { souls: worn } = this.choice;
    this.picker.open({
      receivers: team,
      invitation: team.length === 1 ? 'Choisis son âme.' : 'Choisis la même âme pour tous.',
      lines: trialLines(team, worn),
      isBare: team.every((id) => !worn[id]),
      give: (soul) => this.change({ souls: withSoul(worn, team, soul) }),
    });
  }

  private toggle(id: DragonId): void {
    const { team, souls: worn } = this.choice;
    const { name, rarity, cost, power, range } = dragons[id];
    if (team.includes(id)) {
      const rest = team.filter((other) => other !== id);
      this.change({ team: rest, souls: keptSouls(rest, worn) });
      return;
    }
    if (team.length === MAX_TEAM) {
      setText(this.note, `${MAX_TEAM} dragons au maximum : retires-en un d’abord.`);
      return;
    }
    setText(this.note, `${name}, ${rarityTexts[rarity]}, coûte ${cost}. ${abilityOf(id)} ${power.name}\u00a0: ${powerTexts[id](power.range ?? range)}`);
    this.change({ team: dragonIds.filter((other) => other === id || team.includes(other)) });
  }

  private change(part: Partial<Choice>): void {
    this.choice = { ...this.choice, ...part };
    saveChoice(this.choice);
    const { threat, biome, difficulty, team, souls: worn } = this.choice;
    const { ground, den } = biomeTexts[biome];
    for (const [id, button] of this.threatButtons) button.setAttribute('aria-pressed', String(id === threat));
    for (const [id, button] of this.biomeButtons) button.setAttribute('aria-pressed', String(id === biome));
    for (const [id, button] of this.dragonButtons) button.setAttribute('aria-pressed', String(team.includes(id)));
    setText(element('drill-advice'), threat === 'boss' ? den.advice : threatTexts[threat].advice);
    setText(element('drill-ground'), ground ? `${ground.name} : ${ground.effect}` : '');
    this.showDifficulty(difficulty);
    setText(element('drill-count'), `${team.length} sur ${MAX_TEAM}`);
    element<HTMLButtonElement>('drill-start').disabled = team.length === 0;
    this.showSouls(team, worn);
  }

  private showDifficulty(difficulty: number): void {
    const effort = effortOf(difficulty, this.rank);
    const text = `${difficulty}, ${effortTexts[effort]}`;
    this.slider.value = String(difficulty);
    this.slider.dataset['effort'] = effort;
    this.slider.setAttribute('aria-valuetext', text);
    setVariable(this.slider, '--share', String((difficulty - 1) / (MAX_DIFFICULTY - 1)));
    setText(element('drill-level'), text);
  }

  private showSouls(team: readonly DragonId[], worn: Souls): void {
    element('drill-bare').hidden = team.length > 0;
    element('drill-everyone').hidden = team.length < 2;
    setText(element('drill-worn'), `${team.filter((id) => worn[id]).length} sur ${team.length}`);
    for (const [id, button] of this.wearers) {
      const soul = worn[id];
      button.hidden = !team.includes(id);
      button.dataset['rarity'] = soul ? souls[soul].rarity : '';
      showSoul(button.querySelector('i')!, soul);
      setText(button.querySelector('small')!, soul ? souls[soul].name : 'Aucune');
      setLabel(button, `${dragons[id].name}, ${soul ? `âme ${souls[soul].name}` : 'aucune âme'}`);
    }
  }
}
