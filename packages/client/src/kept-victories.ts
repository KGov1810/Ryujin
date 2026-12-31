import type { FinishRequest } from '@ryujin/server/protocol';

const KEY = 'ryujin.pending';
const MOST = 20;

export interface KeptVictory extends FinishRequest {
  id: string;
  owner?: string;
}

export const isOwn = ({ owner }: KeptVictory, player: string | undefined): boolean => owner === undefined || player === undefined || owner === player;

export class KeptVictories {
  private unsaved: KeptVictory[] = [];
  private readonly removed = new Set<string>();

  list(): KeptVictory[] {
    return [...this.read(), ...this.unsaved].filter(({ id }) => !this.removed.has(id));
  }

  add(victory: KeptVictory): void {
    if (!this.write([...this.read(), victory])) this.unsaved.push(victory);
  }

  remove(id: string): void {
    this.removed.add(id);
    this.write(this.read().filter((victory) => victory.id !== id));
  }

  hand(player: string, heir: string): void {
    const inherit = (victory: KeptVictory): KeptVictory => (victory.owner === player ? { ...victory, owner: heir } : victory);
    this.unsaved = this.unsaved.map(inherit);
    this.write(this.read().map(inherit));
  }

  forget(player: string | undefined): void {
    const isOther = (victory: KeptVictory): boolean => !isOwn(victory, player);
    this.unsaved = this.unsaved.filter(isOther);
    this.write(this.read().filter(isOther));
  }

  private read(): KeptVictory[] {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
      return Array.isArray(stored) ? stored.filter((victory): victory is KeptVictory => typeof victory?.id === 'string') : [];
    } catch {
      return [];
    }
  }

  private write(victories: KeptVictory[]): boolean {
    try {
      localStorage.setItem(KEY, JSON.stringify(victories.slice(-MOST)));
      return true;
    } catch {
      console.warn('Kept victories could not be stored');
      return false;
    }
  }
}
