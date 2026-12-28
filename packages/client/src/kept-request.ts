export interface CountedRequest {
  id: string;
  count: number;
}

interface Kept extends CountedRequest {
  owner: string;
}

export class KeptRequest {
  private readonly key: string;
  private kept: Kept | null = null;

  constructor(key: string) {
    this.key = key;
  }

  of(owner: string | undefined): CountedRequest | null {
    const kept = this.kept ?? this.read();
    return kept && kept.owner === owner ? { id: kept.id, count: kept.count } : null;
  }

  keep({ id, count }: CountedRequest, owner: string): void {
    this.kept = { id, count, owner };
    this.write((storage) => storage.setItem(this.key, JSON.stringify(this.kept)));
  }

  hand(owner: string, heir: string): void {
    const request = this.of(owner);
    if (request) this.keep(request, heir);
  }

  forget(): void {
    this.kept = null;
    this.write((storage) => storage.removeItem(this.key));
  }

  private read(): Kept | null {
    try {
      const { id, count, owner } = JSON.parse(localStorage.getItem(this.key) ?? '{}') as Partial<Kept>;
      return typeof id === 'string' && Number.isInteger(count) && typeof owner === 'string' ? { id, count: count!, owner } : null;
    } catch {
      return null;
    }
  }

  private write(change: (storage: Storage) => void): void {
    try {
      change(localStorage);
    } catch {
      console.warn('A pending request could not be stored');
    }
  }
}
