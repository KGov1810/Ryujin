import { CHALLENGE_EXPERIENCE, dragons, experienceToNext, GROWTH_PER_RANK, MAX_RANK } from '@ryujin/sim';
import type { Progress } from '@ryujin/sim';
import type { Outcome, Player } from '@ryujin/server/protocol';
import type { Account } from '../account.ts';
import { element, setText } from './dom.ts';
import { explain } from './messages.ts';

export type AccountScreen = 'home' | 'join' | 'recover' | 'code' | 'account';

const CONFIRMATION_DELAY = 5000;

function shareOf({ rank, experience }: Progress): number {
  return rank === MAX_RANK ? 1 : experience / experienceToNext(rank);
}

function describeProgress({ rank, experience }: Progress): string {
  return rank === MAX_RANK ? 'Niveau maximum' : `${experience} sur ${experienceToNext(rank)} d’expérience`;
}

function readInvitation(): string {
  return new URLSearchParams(location.hash.slice(1)).get('invitation') ?? '';
}

function isUninstalledIphone(): boolean {
  return 'standalone' in navigator && navigator.standalone === false;
}

export class Profile {
  private readonly account: Account;
  private readonly show: (screen: AccountScreen) => void;
  private confirmation = 0;

  constructor(account: Account, show: (screen: AccountScreen) => void) {
    this.account = account;
    this.show = show;
    element('join-install').hidden = !isUninstalledIphone();
    element('open-join').addEventListener('click', () => show('join'));
    element('open-recover').addEventListener('click', () => show('recover'));
    element('open-account').addEventListener('click', () => show('account'));
    element('retry').addEventListener('click', () => void this.retry());
    for (const button of document.querySelectorAll('[data-home]')) button.addEventListener('click', () => show('home'));
    this.onSubmit('join', async (form) => {
      const recovery = await account.join({ invite: String(form.get('invite')), name: String(form.get('name')) });
      history.replaceState(null, '', location.pathname + location.search);
      this.revealCode(recovery);
    });
    this.onSubmit('recover', async (form) => {
      await account.recover(String(form.get('code')));
      show('home');
    });
    element('renew').addEventListener('click', () => void this.attempt('account-error', async () => this.revealCode(await account.renewRecoveryCode())));
    element('copy').addEventListener('click', () => void this.copyCode());
    element('erase').addEventListener('click', () => this.confirmErase());
    window.addEventListener('hashchange', () => this.openInvitation());
    this.openInvitation();
  }

  update(): void {
    const { status, player } = this.account;
    document.body.dataset['account'] = status;
    if (player) this.showPlayer(player);
    if (player && document.body.dataset['screen'] === 'join' && !element<HTMLInputElement>('join-name').value) this.show('home');
  }

  showOutcome(before: Player, outcome: Outcome | null): void {
    const gains = element('gains');
    gains.hidden = false;
    gains.dataset['state'] = outcome ? 'ready' : 'waiting';
    setText(element('gains-challenge'), outcome ? (outcome.challenge ? `Défi réussi : +${CHALLENGE_EXPERIENCE} % d’expérience` : 'Défi manqué') : '');
    if (!outcome) {
      setText(element('gains-text'), 'Pas de réseau : ta victoire est gardée et partira dès que possible.');
      return;
    }
    const { experience, shards, player } = outcome;
    setText(element('gains-experience'), `+${experience}`);
    setText(element('gains-shards'), `+${shards}`);
    const promoted = player.rank > before.rank;
    setText(element('gains-text'), promoted ? `Niveau ${player.rank} atteint ! Tes dragons gagnent ${GROWTH_PER_RANK} % de dégâts.` : describeProgress(player));
    const bar = element('gains-bar');
    bar.style.transition = 'none';
    bar.style.setProperty('--share', String(promoted ? 0 : shareOf(before)));
    void bar.offsetWidth;
    bar.style.transition = '';
    bar.style.setProperty('--share', String(shareOf(player)));
  }

  waitForOutcome(): void {
    element('gains').hidden = false;
    element('gains').dataset['state'] = 'waiting';
    setText(element('gains-challenge'), '');
    setText(element('gains-text'), 'Vérification de ta victoire…');
  }

  failOutcome(error: unknown): void {
    setText(element('gains-text'), explain(error));
  }

  hideOutcome(): void {
    element('gains').hidden = true;
  }

  private openInvitation(): void {
    const invitation = readInvitation();
    if (!invitation || this.account.status === 'member') return;
    element<HTMLInputElement>('join-invite').value = invitation;
    this.show('join');
  }

  private showPlayer(player: Player): void {
    setText(element('player-name'), player.name);
    setText(element('player-rank'), `Niveau ${player.rank}`);
    setText(element('player-experience'), describeProgress(player));
    setText(element('player-shards'), String(player.shards));
    element('player-bar').style.setProperty('--share', String(shareOf(player)));
    element('roster').replaceChildren(
      ...player.dragons.map((dragon) => {
        const item = document.createElement('li');
        const portrait = document.createElement('img');
        portrait.src = `./portraits/${dragon.id}.webp`;
        portrait.alt = '';
        const name = document.createElement('b');
        name.textContent = dragons[dragon.id].name;
        const rank = document.createElement('span');
        rank.textContent = `Niveau ${dragon.rank}`;
        item.append(portrait, name, rank);
        return item;
      }),
    );
  }

  private revealCode(recovery: string): void {
    setText(element('code-value'), recovery);
    setText(element('copy'), 'Copier le code');
    this.show('code');
  }

  private async copyCode(): Promise<void> {
    try {
      await navigator.clipboard.writeText(element('code-value').textContent ?? '');
      setText(element('copy'), 'Code copié');
    } catch {
      setText(element('copy'), 'Appuie longtemps sur le code pour le copier');
    }
  }

  private async retry(): Promise<void> {
    const button = element<HTMLButtonElement>('retry');
    button.disabled = true;
    await this.account.load();
    button.disabled = false;
  }

  private confirmErase(): void {
    const button = element('erase');
    window.clearTimeout(this.confirmation);
    if (!button.classList.contains('is-armed')) {
      button.classList.add('is-armed');
      setText(button, 'Confirmer : tout effacer');
      this.confirmation = window.setTimeout(() => this.disarmErase(), CONFIRMATION_DELAY);
      return;
    }
    this.disarmErase();
    void this.attempt('account-error', async () => {
      await this.account.erase();
      this.show('home');
    });
  }

  private disarmErase(): void {
    element('erase').classList.remove('is-armed');
    setText(element('erase'), 'Supprimer mon compte');
  }

  private onSubmit(name: 'join' | 'recover', action: (form: FormData) => Promise<void>): void {
    const form = element<HTMLFormElement>(`${name}-form`);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const button = form.querySelector<HTMLButtonElement>('button[type=submit]')!;
      button.disabled = true;
      void this.attempt(`${name}-error`, () => action(new FormData(form))).finally(() => {
        button.disabled = false;
      });
    });
  }

  private async attempt(target: string, action: () => Promise<void>): Promise<void> {
    const output = element(target);
    setText(output, '');
    try {
      await action();
    } catch (error) {
      setText(output, explain(error));
    }
  }
}
