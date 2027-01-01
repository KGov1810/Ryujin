export type Row = Record<string, SqlStorageValue>;

const TABLES = `
  CREATE TABLE IF NOT EXISTS players (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    name_key TEXT NOT NULL UNIQUE,
    recovery_hash TEXT NOT NULL UNIQUE,
    rank INTEGER NOT NULL DEFAULT 1,
    experience INTEGER NOT NULL DEFAULT 0,
    shards INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS dragons (
    player TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    dragon TEXT NOT NULL,
    rank INTEGER NOT NULL DEFAULT 1,
    experience INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (player, dragon)
  );
  CREATE TABLE IF NOT EXISTS sessions (
    hash TEXT PRIMARY KEY,
    player TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );
  DROP TABLE IF EXISTS battles;
  CREATE TABLE IF NOT EXISTS expeditions (
    id TEXT PRIMARY KEY,
    player TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    q INTEGER NOT NULL,
    r INTEGER NOT NULL,
    seed INTEGER NOT NULL,
    ranks TEXT NOT NULL,
    started_at INTEGER NOT NULL,
    outcome TEXT
  );
  CREATE INDEX IF NOT EXISTS expeditions_by_player ON expeditions (player, started_at);
  CREATE TABLE IF NOT EXISTS victories (
    player TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    q INTEGER NOT NULL,
    r INTEGER NOT NULL,
    won_at INTEGER NOT NULL,
    PRIMARY KEY (player, q, r)
  );
  CREATE INDEX IF NOT EXISTS victories_by_date ON victories (player, won_at);
  CREATE TABLE IF NOT EXISTS failures (
    address TEXT NOT NULL,
    at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS draws (
    id INTEGER PRIMARY KEY,
    player TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    summon TEXT NOT NULL,
    dragon TEXT NOT NULL,
    fate TEXT NOT NULL,
    shards INTEGER NOT NULL,
    drawn_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS draws_by_player ON draws (player, summon);
  CREATE TABLE IF NOT EXISTS souls (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    player TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    soul TEXT,
    dragon TEXT,
    opening TEXT,
    recycled INTEGER NOT NULL DEFAULT 0,
    gained_at INTEGER NOT NULL,
    UNIQUE (player, dragon)
  );
  CREATE TABLE IF NOT EXISTS events (
    player TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    q INTEGER NOT NULL,
    r INTEGER NOT NULL,
    event TEXT NOT NULL,
    PRIMARY KEY (player, q, r)
  );
  CREATE TABLE IF NOT EXISTS daily_quests (
    player TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    quest TEXT NOT NULL,
    dragon TEXT,
    goal INTEGER NOT NULL,
    progress INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (player, quest)
  );
  CREATE TABLE IF NOT EXISTS done_quests (
    player TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    quest TEXT NOT NULL,
    done_at INTEGER NOT NULL,
    PRIMARY KEY (player, quest)
  );
  CREATE TABLE IF NOT EXISTS climbs (
    player TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    floor INTEGER NOT NULL,
    won_at INTEGER NOT NULL,
    PRIMARY KEY (player, floor)
  );
  CREATE TABLE IF NOT EXISTS shared_victories (
    battle TEXT NOT NULL,
    player TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    outcome TEXT NOT NULL,
    paid_at INTEGER NOT NULL,
    PRIMARY KEY (battle, player)
  );
  CREATE TABLE IF NOT EXISTS chores (name TEXT PRIMARY KEY);
  CREATE TABLE IF NOT EXISTS rooms (
    code TEXT PRIMARY KEY,
    host TEXT,
    listing TEXT NOT NULL,
    seen_at INTEGER NOT NULL
  );
`;

const ADDED_COLUMNS = [
  { table: 'players', column: 'team', definition: 'TEXT' },
  { table: 'dragons', column: 'fusions', definition: 'INTEGER NOT NULL DEFAULT 0' },
  { table: 'dragons', column: 'spares', definition: 'INTEGER NOT NULL DEFAULT 0' },
  { table: 'expeditions', column: 'fusions', definition: `TEXT NOT NULL DEFAULT '{}'` },
  { table: 'expeditions', column: 'souls', definition: `TEXT NOT NULL DEFAULT '{}'` },
  { table: 'players', column: 'greeted', definition: 'INTEGER NOT NULL DEFAULT 0' },
  { table: 'players', column: 'joined_with', definition: 'TEXT' },
  { table: 'players', column: 'events_day', definition: 'INTEGER' },
  { table: 'expeditions', column: 'event', definition: 'TEXT' },
  { table: 'players', column: 'quests_day', definition: 'INTEGER' },
  { table: 'players', column: 'quests_news', definition: 'INTEGER NOT NULL DEFAULT 0' },
  { table: 'players', column: 'quests_news_shards', definition: 'INTEGER NOT NULL DEFAULT 0' },
  { table: 'players', column: 'lesson', definition: 'INTEGER' },
  { table: 'players', column: 'tips', definition: 'TEXT' },
  { table: 'daily_quests', column: 'difficulty', definition: 'INTEGER NOT NULL DEFAULT 1' },
  { table: 'victories', column: 'won_event', definition: 'TEXT' },
  { table: 'victories', column: 'won_challenge', definition: 'INTEGER' },
  { table: 'players', column: 'wheel_day', definition: 'INTEGER' },
  { table: 'players', column: 'wheel_spins', definition: 'INTEGER NOT NULL DEFAULT 0' },
  { table: 'players', column: 'wheel_spin', definition: 'TEXT' },
];

const FIRST_WIN = "FROM expeditions AS won WHERE won.player = victories.player AND won.q = victories.q AND won.r = victories.r AND won.outcome ->> 'experience' > 0";
const LEFT_TO_RECALL = 'CREATE INDEX IF NOT EXISTS victories_to_recall ON victories (player) WHERE won_challenge IS NULL';
const RECALL_VICTORIES = `UPDATE victories SET won_event = (SELECT won.event ${FIRST_WIN}), won_challenge = coalesce((SELECT won.outcome ->> 'challenge' ${FIRST_WIN}), 0) WHERE won_challenge IS NULL`;

export function prepareSchema(sql: SqlStorage): void {
  sql.exec(TABLES);
  for (const { table, column, definition } of ADDED_COLUMNS) {
    const columns = sql.exec<{ name: string }>('SELECT name FROM pragma_table_info(?)', table).toArray();
    if (!columns.some(({ name }) => name === column)) sql.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
  sql.exec(LEFT_TO_RECALL);
  sql.exec(RECALL_VICTORIES);
}

export const claimChore = (sql: SqlStorage, name: string): boolean => sql.exec('INSERT OR IGNORE INTO chores (name) VALUES (?) RETURNING name', name).toArray().length > 0;
