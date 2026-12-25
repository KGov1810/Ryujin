import type { FinishRequest } from '@ryujin/server/protocol';

const KEY = 'ryujin.pending';
const MOST = 20;

export interface KeptVictory extends FinishRequest {
  id: string;
}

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

  clear(): void {
    this.unsaved = [];
    this.write([]);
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
