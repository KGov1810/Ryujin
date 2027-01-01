import { DAILY_SHARDS, FULL_DAY_SHARDS } from '@ryujin/sim';
import type { QuestLog, QuestStep } from '@ryujin/server/protocol';
import type { Account } from '../account.ts';
import { element, setLabel, setText } from './dom.ts';
import { dailyTexts, describeCondition, describeCount, describeGain, describeLadder, describeMoves, describeNews, finishedToday, isLocal, journeyKinds, labelQuests, nameStep, successKinds } from './quest-texts.ts';
import type { QuestLine } from './quest-texts.ts';
import { formatCount } from './summon-texts.ts';
import { create } from './summon-tiles.ts';
import { Tabs } from './tabs.ts';

function createGain(gain: string): HTMLElement {
  const parts = gain.split(/( éclats?,?| âmes?)/).filter(Boolean);
  const reward = create('b', 'quest-gain');
  reward.append(...parts.map((part) => (part.startsWith(' éclat') ? create('span', 'quest-unit is-shard', part) : part.startsWith(' âme') ? create('span', 'quest-unit is-soul', part) : part)));
  return reward;
}

function createLine(line: QuestLine): HTMLElement {
  const row = create('li', 'quest');
  row.classList.toggle('is-done', line.progress === line.goal);
  row.classList.toggle('is-begun', line.progress > 0 && line.progress < line.goal);
  const bar = create('div', 'bar');
  const share = create('i');
  share.style.setProperty('--share', String(line.progress / line.goal));
  bar.append(share);
  row.append(create('h4', '', line.title), createGain(line.gain), create('p', '', line.detail), bar, create('span', 'quest-count', describeCount(line)));
  return row;
}

const describeDaily = ({ daily }: QuestLog): QuestLine[] => daily.map(({ id, dragon, progress, goal }) => ({ title: dailyTexts[id].name, detail: dailyTexts[id].task(goal, dragon), progress, goal, gain: describeGain({ shards: DAILY_SHARDS, souls: 0 }) }));

const describeFullDay = (log: QuestLog): QuestLine => ({ title: 'Les 3 quêtes du jour', detail: '', progress: finishedToday(log), goal: log.daily.length, gain: describeGain({ shards: FULL_DAY_SHARDS, souls: 0 }) });

export function showSteps(steps: readonly QuestStep[], note = ''): void {
  const finished = steps.filter(({ progress, goal }) => progress === goal);
  const moving = steps.filter(({ progress, goal }) => progress < goal);
  const rows = finished.map((step) => {
    const row = create('li', 'is-done');
    row.append(create('span', '', nameStep(step.id)), create('b', '', describeGain(step)));
    return row;
  });
  element('gains-quests').replaceChildren(...rows, ...(moving.length > 0 ? [create('li', '', describeMoves(moving))] : []), ...(note ? [create('li', 'is-note', note)] : []));
}

export class Quests {
  private readonly account: Account;
  private readonly panel = element('quests');
  private readonly opener = element('open-quests');
  private readonly news = element('quest-news');
  private readonly tabs = new Tabs('quests', [
    { id: 'daily', name: 'Du jour', page: element('quests-daily') },
    { id: 'journey', name: 'Voyage', page: element('quests-journey') },
    { id: 'success', name: 'Succès', page: element('quests-success') },
  ]);

  constructor(account: Account) {
    this.account = account;
  }

  open(): void {
    this.tabs.show('daily');
    setText(this.news, '');
    this.update();
  }

  update(): void {
    const log = this.account.player?.quests;
    if (!log) return;
    this.showStrip(log);
    if (this.panel.hidden) return;
    this.showBook(log);
    if (log.news.count === 0) return;
    setText(this.news, describeNews(log.news));
    void this.account.seeQuests();
  }

  private showStrip(log: QuestLog): void {
    this.opener.dataset['news'] = log.news.count > 0 ? formatCount(log.news.count) : '';
    setLabel(this.opener, labelQuests(log));
    setText(element('quest-count'), `${finishedToday(log)} sur ${log.daily.length}`);
    element('quest-pips').replaceChildren(...log.daily.map(({ progress, goal }) => create('i', progress === goal ? 'is-done' : '')));
  }

  private showBook(log: QuestLog): void {
    const ladders = (kinds: typeof journeyKinds): HTMLElement[] => kinds.map((kind) => {
      const row = createLine(describeLadder(kind, log.done, log.feats));
      row.classList.toggle('is-local', isLocal(kind));
      return row;
    });
    setText(element('quest-condition'), describeCondition(log));
    element('quest-daily').replaceChildren(...[...describeDaily(log), describeFullDay(log)].map(createLine));
    element('quest-journey').replaceChildren(...ladders(journeyKinds));
    element('quest-success').replaceChildren(...ladders(successKinds));
  }
}
