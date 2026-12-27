import { enemies } from '@ryujin/sim';
import type { EnemyKind } from '@ryujin/sim';

export type Flyer = 'glider' | 'balloon' | 'commodore';
export type Walker = Exclude<EnemyKind, Flyer>;

export const isFlyer = (kind: EnemyKind): kind is Flyer => enemies[kind].flies === true;
