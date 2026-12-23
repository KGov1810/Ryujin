import { dragonIds, dragons, starterIds } from '@ryujin/sim';
import type { DragonId, ThreatId } from '@ryujin/sim';
import { abilities, elements, powerTexts, rarityTexts } from './bestiary.ts';
import { threatTexts } from './cards.ts';
import { element, setText } from './dom.ts';

export interface Drill {
  threat: ThreatId;
  difficulty: number;
  place: number;
  team: DragonId[];
}

const STORAGE_KEY = 'ryujin.training';
const MAX_TEAM = 9;
const MAX_DIFFICULTY = 20;
const PLACES = 1000;
const threats = Object.keys(threatTexts) as ThreatId[];

type Choice = Omit<Drill, 'place'>;

function readChoice(): Partial<Choice> {
  try {
    const { threat, difficulty, team } = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<Choice>;
    const known = dragonIds.filter((id) => Array.isArray(team) && team.includes(id)).slice(0, MAX_TEAM);
    return {
      ...(threats.includes(threat!) ? { threat: threat! } : {}),
      ...(Number.isInteger(difficulty) ? { difficulty: Math.min(MAX_DIFFICULTY, Math.max(1, difficulty!)) } : {}),
      ...(known.length > 0 ? { team: known } : {}),
    };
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

function createButton(className: string, choose: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.addEventListener('click', choose);
  return button;
}

export class Training {
  private readonly threatButtons = new Map<ThreatId, HTMLButtonElement>();
  private readonly dragonButtons = new Map<DragonId, HTMLButtonElement>();
  private readonly slider = element<HTMLInputElement>('drill-difficulty');
  private readonly note = element('drill-note');
  private choice: Choice = { threat: 'horde', difficulty: 1, team: [...starterIds] };

  constructor(start: (drill: Drill) => void) {
    for (const id of threats) {
      const button = createButton('option', () => this.change({ threat: id }));
      button.textContent = threatTexts[id].name;
      this.threatButtons.set(id, button);
    }
    for (const id of dragonIds) {
      const button = createButton('recruit', () => this.toggle(id));
      button.dataset['element'] = elements[id];
      button.innerHTML = `<img src="./portraits/${id}.webp" alt="" loading="lazy" draggable="false"><span>${dragons[id].name}</span>`;
      this.dragonButtons.set(id, button);
    }
    element('drill-threats').append(...this.threatButtons.values());
    element('drill-dragons').append(...this.dragonButtons.values());
    this.slider.addEventListener('input', () => this.change({ difficulty: this.slider.valueAsNumber }));
    element('drill-start').addEventListener('click', () => {
      saveChoice(this.choice);
      start({ ...this.choice, place: Math.trunc(Math.random() * PLACES) });
    });
  }

  open(rank: number): void {
    element('training').scrollTop = 0;
    setText(this.note, `Tes dragons se battent à ton niveau (${rank}). L’entraînement ne rapporte rien.`);
    this.change({ difficulty: Math.min(MAX_DIFFICULTY, rank), ...readChoice() });
  }

  private toggle(id: DragonId): void {
    const { team } = this.choice;
    const { name, rarity, cost, power, range } = dragons[id];
    if (team.includes(id)) {
      this.change({ team: team.filter((other) => other !== id) });
      return;
    }
    if (team.length === MAX_TEAM) {
      setText(this.note, `${MAX_TEAM} dragons au maximum : retires-en un d’abord.`);
      return;
    }
    setText(this.note, `${name}, ${rarityTexts[rarity]}, coûte ${cost}. ${abilities[id]} ${power.name}\u00a0: ${powerTexts[id](power.range ?? range)}`);
    this.change({ team: dragonIds.filter((other) => other === id || team.includes(other)) });
  }

  private change(part: Partial<Choice>): void {
    this.choice = { ...this.choice, ...part };
    const { threat, difficulty, team } = this.choice;
    for (const [id, button] of this.threatButtons) button.setAttribute('aria-pressed', String(id === threat));
    for (const [id, button] of this.dragonButtons) button.setAttribute('aria-pressed', String(team.includes(id)));
    setText(element('drill-advice'), threatTexts[threat].advice);
    this.slider.value = String(difficulty);
    setText(element('drill-level'), String(difficulty));
    setText(element('drill-count'), `${team.length} sur ${MAX_TEAM}`);
    element<HTMLButtonElement>('drill-start').disabled = team.length === 0;
  }
}
