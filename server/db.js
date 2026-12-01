import Database from "better-sqlite3";

const db = new Database(process.env.DB_PATH ?? "data.db");
db.pragma("journal_mode = WAL"); // concurrency & crash safety
db.pragma("foreign_keys = ON"); // ensure foreign keys aren't ignored

// runs on every start
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id            TEXT PRIMARY KEY,
    email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
    name          TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at    INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS persons (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    display_name TEXT NOT NULL DEFAULT '',
    image        TEXT,
    time_zone    TEXT,
    birthday     TEXT
  );
  CREATE INDEX IF NOT EXISTS persons_user_idx ON persons(user_id);
`);

db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(Date.now()); // tidy up on startup


export default db;