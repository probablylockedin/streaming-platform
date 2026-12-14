import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

export function openDatabase(databaseFile: string) {
  fs.mkdirSync(path.dirname(databaseFile), { recursive: true });
  const db = new Database(databaseFile);
  db.pragma("foreign_keys = ON");
  db.pragma("journal_mode = WAL");
  db.pragma("busy_timeout = 5000");

  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const migration = db.prepare("INSERT OR IGNORE INTO schema_migrations (version) VALUES (?)");
  db.transaction(() => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE COLLATE NOCASE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'member' CHECK(role IN ('member','admin')),
        disabled INTEGER NOT NULL DEFAULT 0,
        avatar TEXT NOT NULL DEFAULT 'spark',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS profiles (
        user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        display_name TEXT NOT NULL,
        avatar TEXT NOT NULL DEFAULT 'spark'
      );
      CREATE TABLE IF NOT EXISTS titles (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        kind TEXT NOT NULL CHECK(kind IN ('movie','series')),
        year INTEGER NOT NULL,
        genre TEXT NOT NULL,
        rating TEXT NOT NULL DEFAULT 'TV-MA',
        duration TEXT NOT NULL DEFAULT '',
        description TEXT NOT NULL,
        poster_url TEXT NOT NULL,
        backdrop_url TEXT NOT NULL,
        trailer_url TEXT NOT NULL DEFAULT '',
        video_url TEXT NOT NULL DEFAULT '',
        featured INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'published' CHECK(status IN ('draft','published')),
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS seasons (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        series_id INTEGER NOT NULL REFERENCES titles(id) ON DELETE CASCADE,
        season_number INTEGER NOT NULL,
        title TEXT NOT NULL DEFAULT '',
        description TEXT NOT NULL DEFAULT '',
        artwork_url TEXT NOT NULL DEFAULT '',
        release_year INTEGER,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(series_id, season_number)
      );
      CREATE TABLE IF NOT EXISTS episodes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        season_id INTEGER NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
        episode_number INTEGER NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        runtime TEXT NOT NULL DEFAULT '',
        thumbnail_url TEXT NOT NULL DEFAULT '',
        playback_url TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'published' CHECK(status IN ('draft','published')),
        release_date TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(season_id, episode_number)
      );
      CREATE TABLE IF NOT EXISTS watchlist (
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title_id INTEGER NOT NULL REFERENCES titles(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY(user_id,title_id)
      );
      CREATE TABLE IF NOT EXISTS playback_progress (
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title_id INTEGER NOT NULL REFERENCES titles(id) ON DELETE CASCADE,
        episode_id INTEGER REFERENCES episodes(id) ON DELETE CASCADE,
        position_seconds REAL NOT NULL DEFAULT 0,
        duration_seconds REAL NOT NULL DEFAULT 0,
        completed INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY(user_id,title_id,episode_id)
      );
      CREATE TABLE IF NOT EXISTS reset_tokens (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token_hash TEXT NOT NULL UNIQUE,
        expires_at INTEGER NOT NULL,
        used INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS sessions (
        sid TEXT PRIMARY KEY,
        sess TEXT NOT NULL,
        expires INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_seasons_series ON seasons(series_id,season_number);
      CREATE INDEX IF NOT EXISTS idx_episodes_season ON episodes(season_id,episode_number);
      CREATE INDEX IF NOT EXISTS idx_watchlist_user ON watchlist(user_id);
      CREATE INDEX IF NOT EXISTS idx_progress_user ON playback_progress(user_id,updated_at);
      CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires);
    `);
    migration.run(1);
  })();

  const columns = (table: string) => db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  const addColumn = (table: string, name: string, definition: string) => {
    if (!columns(table).some((column) => column.name === name)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`);
    }
  };
  addColumn("titles", "trailer_url", "TEXT NOT NULL DEFAULT ''");
  addColumn("titles", "status", "TEXT NOT NULL DEFAULT 'published'");
  addColumn("titles", "updated_at", "TEXT NOT NULL DEFAULT ''");
  addColumn("users", "disabled", "INTEGER NOT NULL DEFAULT 0");
  addColumn("users", "avatar", "TEXT NOT NULL DEFAULT 'spark'");
  addColumn("users", "updated_at", "TEXT NOT NULL DEFAULT ''");
  addColumn("titles", "source_provider", "TEXT NOT NULL DEFAULT ''");
  addColumn("titles", "source_id", "TEXT NOT NULL DEFAULT ''");
  addColumn("titles", "source_url", "TEXT NOT NULL DEFAULT ''");
  addColumn("titles", "playback_type", "TEXT NOT NULL DEFAULT 'file'");
  addColumn("titles", "license_name", "TEXT NOT NULL DEFAULT ''");
  addColumn("titles", "license_url", "TEXT NOT NULL DEFAULT ''");
  addColumn("titles", "attribution", "TEXT NOT NULL DEFAULT ''");
  addColumn("titles", "rights_verified", "INTEGER NOT NULL DEFAULT 0");
  addColumn("titles", "playback_verified", "INTEGER NOT NULL DEFAULT 0");
  addColumn("titles", "metadata_refreshed_at", "TEXT");
  addColumn("titles", "cast_crew", "TEXT NOT NULL DEFAULT ''");
  addColumn("episodes", "source_provider", "TEXT NOT NULL DEFAULT ''");
  addColumn("episodes", "source_id", "TEXT NOT NULL DEFAULT ''");
  addColumn("episodes", "source_url", "TEXT NOT NULL DEFAULT ''");
  addColumn("episodes", "playback_type", "TEXT NOT NULL DEFAULT 'file'");
  addColumn("episodes", "license_name", "TEXT NOT NULL DEFAULT ''");
  addColumn("episodes", "license_url", "TEXT NOT NULL DEFAULT ''");
  addColumn("episodes", "attribution", "TEXT NOT NULL DEFAULT ''");
  addColumn("episodes", "rights_verified", "INTEGER NOT NULL DEFAULT 0");
  addColumn("episodes", "playback_verified", "INTEGER NOT NULL DEFAULT 0");
  addColumn("episodes", "metadata_refreshed_at", "TEXT");
  addColumn("episodes", "youtube_video_id", "TEXT NOT NULL DEFAULT ''");
  addColumn("titles", "youtube_video_id", "TEXT NOT NULL DEFAULT ''");
  db.exec("UPDATE titles SET updated_at=created_at WHERE updated_at=''");
  db.exec("UPDATE users SET updated_at=created_at WHERE updated_at=''");
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_titles_kind_status ON titles(kind,status);
    CREATE INDEX IF NOT EXISTS idx_titles_featured ON titles(featured,status);
    CREATE INDEX IF NOT EXISTS idx_titles_created ON titles(created_at);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_title_provider_source ON titles(source_provider,source_id)
      WHERE source_provider!='' AND source_id!='';
    CREATE UNIQUE INDEX IF NOT EXISTS idx_episode_provider_source ON episodes(source_provider,source_id)
      WHERE source_provider!='' AND source_id!='';
  `);
  migration.run(2);

  if (migration.run(3).changes) {
    db.prepare("UPDATE reset_tokens SET used=1").run();
  }

  db.exec("DROP INDEX IF EXISTS idx_progress_unique_episode");
  migration.run(4);
  migration.run(5);

  return db;
}
