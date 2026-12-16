import { Worker } from "node:worker_threads";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

const TABLES: Record<string, string> = {
  users: "lumen_users", profiles: "lumen_profiles", titles: "lumen_titles",
  seasons: "lumen_seasons", episodes: "lumen_episodes", watchlist: "lumen_watchlist",
  playback_progress: "lumen_playback_progress", reset_tokens: "lumen_reset_tokens",
  sessions: "lumen_sessions",
};

export function translateSql(input: string, returningId = false): string {
  let sql = input.trim().replace(/;$/, "");
  if (/^PRAGMA\s+quick_check/i.test(sql)) return "SELECT 'ok' AS quick_check";

  const ignoredInsert = /^INSERT\s+OR\s+IGNORE\s+INTO\s+/i.test(sql);
  const replacedSession = /^INSERT\s+OR\s+REPLACE\s+INTO\s+sessions\b/i.test(sql);
  sql = sql.replace(/^INSERT\s+OR\s+(?:IGNORE|REPLACE)\s+INTO\s+/i, "INSERT INTO ");
  const tableNames = "users|profiles|titles|seasons|episodes|watchlist|playback_progress|reset_tokens|sessions";
  const reserved = "WHERE|JOIN|LEFT|RIGHT|INNER|OUTER|FULL|CROSS|ON|SET|VALUES|ORDER|GROUP|LIMIT|OFFSET|RETURNING|UNION|HAVING|FOR|USING|AND|OR";
  sql = sql.replace(new RegExp(`\\b(FROM|JOIN)\\s+(${tableNames})\\b(?:\\s+(?:AS\\s+)?(?!(?:${reserved})\\b)([a-z_][\\w]*))?`, "gi"),
    (_match, verb: string, table: string, alias?: string) => `${verb} ${TABLES[table.toLowerCase()]} AS ${alias ?? table}`);
  sql = sql.replace(new RegExp(`\\b(INTO|UPDATE|DELETE\\s+FROM)\\s+(${tableNames})\\b`, "gi"),
    (_match, verb: string, table: string) => `${verb} ${TABLES[table.toLowerCase()]}`);
  sql = sql.replace(/([\w.]+)\s*=\s*(\$\d+)\s+COLLATE\s+NOCASE/gi, "LOWER($1) = LOWER($2)");
  sql = sql.replace(/\s+COLLATE\s+NOCASE/gi, "");
  sql = sql.replace(/\bLIKE\b/gi, "ILIKE");
  let parameter = 0;
  sql = sql.replace(/\?/g, () => `$${++parameter}`);
  sql = sql.replace(/\b([\w.]+)\s+IS\s+(\$\d+|[\w.]+)\b/gi, (match, left: string, right: string) => {
    if (/^(NULL|NOT|TRUE|FALSE|UNKNOWN)$/i.test(right)) return match;
    return `${left} IS NOT DISTINCT FROM ${right}`;
  });
  if (ignoredInsert) sql += " ON CONFLICT DO NOTHING";
  if (replacedSession) sql += " ON CONFLICT (sid) DO UPDATE SET sess=EXCLUDED.sess, expires=EXCLUDED.expires";
  if (returningId && /^INSERT\s+INTO\s+lumen_(users|titles|seasons|episodes|reset_tokens)\b/i.test(sql) && !/\bRETURNING\b/i.test(sql)) {
    sql += " RETURNING id";
  }
  return sql;
}

type QueryPayload =
  | { ok: true; rows: Record<string, unknown>[]; rowCount: number | null }
  | { ok: false; error: string; code?: string; constraint?: string };
type QuerySuccess = Extract<QueryPayload, { ok: true }>;

function openPostgresDatabase(connectionString: string): any {
  const worker = new Worker(new URL("./postgres-worker.mjs", import.meta.url), {
    workerData: { connectionString },
  });
  worker.unref();

  const execute = (sql: string, params: unknown[] = [], returningId = false): QuerySuccess => {
    const sab = new SharedArrayBuffer(8 + 8 * 1024 * 1024);
    const header = new Int32Array(sab, 0, 2);
    worker.postMessage({ sql: translateSql(sql, returningId), params, sab });
    const state = Atomics.wait(header, 0, 0, 30_000);
    if (state === "timed-out") throw new Error("PostgreSQL query timed out after 30 seconds.");
    const length = Atomics.load(header, 1);
    const payload = JSON.parse(new TextDecoder().decode(new Uint8Array(sab, 8, length))) as QueryPayload;
    if (payload.ok === false) {
      const message = payload.code === "23505"
        ? `UNIQUE constraint failed: ${payload.constraint ?? "duplicate value"}`
        : payload.code === "23503" ? "FOREIGN KEY constraint failed" : payload.error;
      const error = new Error(message) as Error & { code?: string; constraint?: string };
      error.code = payload.code;
      error.constraint = payload.constraint;
      throw error;
    }
    return payload;
  };

  execute("SELECT 1");

  return {
    prepare(sql: string) {
      return {
        get(...params: unknown[]) {
          const row = execute(sql, params).rows[0];
          if (row?.sess && typeof row.sess === "object") row.sess = JSON.stringify(row.sess);
          return row;
        },
        all(...params: unknown[]) {
          return execute(sql, params).rows.map((row) => {
            if (row.sess && typeof row.sess === "object") row.sess = JSON.stringify(row.sess);
            return row;
          });
        },
        run(...params: unknown[]) {
          const result = execute(sql, params, true);
          return { changes: result.rowCount ?? 0, lastInsertRowid: result.rows[0]?.id === undefined ? undefined : Number(result.rows[0].id) };
        },
      };
    },
    transaction<T extends (...args: any[]) => any>(callback: T) {
      return (...args: Parameters<T>): ReturnType<T> => {
        execute("BEGIN");
        try {
          const result = callback(...args);
          execute("COMMIT");
          return result;
        } catch (error) {
          try { execute("ROLLBACK"); } catch { /* retain the original error */ }
          throw error;
        }
      };
    },
    close() { void worker.terminate(); },
  };
}

export function openDatabase(databaseFile: string): any {
  const connectionString = process.env.DATABASE_URL;
  if (connectionString) {
    try {
      return openPostgresDatabase(connectionString);
    } catch (error) {
      console.warn(
        "[AI Studio] PostgreSQL connection failed — falling back to local SQLite:",
        error instanceof Error ? error.message : String(error),
      );
    }
  }
  if (process.env.NODE_ENV === "production" && !connectionString) {
    console.warn("[AI Studio] DATABASE_URL not set — using local SQLite fallback.");
  }
  return openSqliteDatabase(databaseFile);
}

function normalizeSqliteParams(params: unknown[]): never[] {
  return params.map((value) => (value === true ? 1 : value === false ? 0 : value)) as never[];
}

function openSqliteDatabase(databaseFile: string): any {
  fs.mkdirSync(path.dirname(databaseFile), { recursive: true });
  const native = new DatabaseSync(databaseFile);
  native.exec("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;");
  const db = {
    exec: (sql: string) => native.exec(sql),
    prepare(sql: string) {
      const statement = native.prepare(sql);
      return {
        get: (...params: unknown[]) => statement.get(...normalizeSqliteParams(params)),
        all: (...params: unknown[]) => statement.all(...normalizeSqliteParams(params)),
        run: (...params: unknown[]) => {
          const result = statement.run(...normalizeSqliteParams(params));
          return { changes: Number(result.changes), lastInsertRowid: Number(result.lastInsertRowid) };
        },
      };
    },
    transaction<T extends (...args: any[]) => any>(callback: T) {
      return (...args: Parameters<T>): ReturnType<T> => {
        native.exec("BEGIN");
        try {
          const result = callback(...args);
          native.exec("COMMIT");
          return result;
        } catch (error) {
          native.exec("ROLLBACK");
          throw error;
        }
      };
    },
    pragma(name: string, options?: { simple?: boolean }) {
      const result = native.prepare(`PRAGMA ${name}`).get() as Record<string, unknown> | undefined;
      return options?.simple ? (result ? Object.values(result)[0] : undefined) : result;
    },
    close: () => native.close(),
  };

  native.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
  const migration = db.prepare("INSERT OR IGNORE INTO schema_migrations (version) VALUES (?)");
  db.transaction(() => {
    native.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE COLLATE NOCASE, password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'member' CHECK(role IN ('member','admin')),
        disabled INTEGER NOT NULL DEFAULT 0, avatar TEXT NOT NULL DEFAULT 'spark',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS profiles (
        user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        display_name TEXT NOT NULL, avatar TEXT NOT NULL DEFAULT 'spark'
      );
      CREATE TABLE IF NOT EXISTS titles (
        id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
        kind TEXT NOT NULL CHECK(kind IN ('movie','series')), year INTEGER NOT NULL, genre TEXT NOT NULL,
        rating TEXT NOT NULL DEFAULT 'TV-MA', duration TEXT NOT NULL DEFAULT '', description TEXT NOT NULL,
        poster_url TEXT NOT NULL, backdrop_url TEXT NOT NULL, trailer_url TEXT NOT NULL DEFAULT '',
        video_url TEXT NOT NULL DEFAULT '', featured INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'published' CHECK(status IN ('draft','published')),
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS seasons (
        id INTEGER PRIMARY KEY AUTOINCREMENT, series_id INTEGER NOT NULL REFERENCES titles(id) ON DELETE CASCADE,
        season_number INTEGER NOT NULL, title TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '',
        artwork_url TEXT NOT NULL DEFAULT '', release_year INTEGER, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(series_id, season_number)
      );
      CREATE TABLE IF NOT EXISTS episodes (
        id INTEGER PRIMARY KEY AUTOINCREMENT, season_id INTEGER NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
        episode_number INTEGER NOT NULL, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
        runtime TEXT NOT NULL DEFAULT '', thumbnail_url TEXT NOT NULL DEFAULT '', playback_url TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'published' CHECK(status IN ('draft','published')), release_date TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(season_id, episode_number)
      );
      CREATE TABLE IF NOT EXISTS watchlist (
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title_id INTEGER NOT NULL REFERENCES titles(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(user_id,title_id)
      );
      CREATE TABLE IF NOT EXISTS playback_progress (
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title_id INTEGER NOT NULL REFERENCES titles(id) ON DELETE CASCADE,
        episode_id INTEGER REFERENCES episodes(id) ON DELETE CASCADE,
        position_seconds REAL NOT NULL DEFAULT 0, duration_seconds REAL NOT NULL DEFAULT 0,
        completed INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY(user_id,title_id,episode_id)
      );
      CREATE TABLE IF NOT EXISTS reset_tokens (
        id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token_hash TEXT NOT NULL UNIQUE, expires_at INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS sessions (sid TEXT PRIMARY KEY, sess TEXT NOT NULL, expires INTEGER NOT NULL);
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
    if (!columns(table).some((column) => column.name === name)) native.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`);
  };
  addColumn("titles", "trailer_url", "TEXT NOT NULL DEFAULT ''");
  addColumn("titles", "status", "TEXT NOT NULL DEFAULT 'published'");
  addColumn("titles", "updated_at", "TEXT NOT NULL DEFAULT ''");
  addColumn("users", "disabled", "INTEGER NOT NULL DEFAULT 0");
  addColumn("users", "avatar", "TEXT NOT NULL DEFAULT 'spark'");
  addColumn("users", "updated_at", "TEXT NOT NULL DEFAULT ''");
  for (const [table, name, definition] of [
    ["titles","source_provider","TEXT NOT NULL DEFAULT ''"],["titles","source_id","TEXT NOT NULL DEFAULT ''"],
    ["titles","source_url","TEXT NOT NULL DEFAULT ''"],["titles","playback_type","TEXT NOT NULL DEFAULT 'file'"],
    ["titles","license_name","TEXT NOT NULL DEFAULT ''"],["titles","license_url","TEXT NOT NULL DEFAULT ''"],
    ["titles","attribution","TEXT NOT NULL DEFAULT ''"],["titles","rights_verified","INTEGER NOT NULL DEFAULT 0"],
    ["titles","playback_verified","INTEGER NOT NULL DEFAULT 0"],["titles","metadata_refreshed_at","TEXT"],
    ["titles","cast_crew","TEXT NOT NULL DEFAULT ''"],["titles","youtube_video_id","TEXT NOT NULL DEFAULT ''"],
    ["episodes","source_provider","TEXT NOT NULL DEFAULT ''"],["episodes","source_id","TEXT NOT NULL DEFAULT ''"],
    ["episodes","source_url","TEXT NOT NULL DEFAULT ''"],["episodes","playback_type","TEXT NOT NULL DEFAULT 'file'"],
    ["episodes","license_name","TEXT NOT NULL DEFAULT ''"],["episodes","license_url","TEXT NOT NULL DEFAULT ''"],
    ["episodes","attribution","TEXT NOT NULL DEFAULT ''"],["episodes","rights_verified","INTEGER NOT NULL DEFAULT 0"],
    ["episodes","playback_verified","INTEGER NOT NULL DEFAULT 0"],["episodes","metadata_refreshed_at","TEXT"],
    ["episodes","youtube_video_id","TEXT NOT NULL DEFAULT ''"],
  ] as const) addColumn(table, name, definition);

  native.exec("UPDATE titles SET updated_at=created_at WHERE updated_at=''");
  native.exec("UPDATE users SET updated_at=created_at WHERE updated_at=''");
  native.exec(`
    CREATE INDEX IF NOT EXISTS idx_titles_kind_status ON titles(kind,status);
    CREATE INDEX IF NOT EXISTS idx_titles_featured ON titles(featured,status);
    CREATE INDEX IF NOT EXISTS idx_titles_created ON titles(created_at);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_title_provider_source ON titles(source_provider,source_id)
      WHERE source_provider!='' AND source_id!='';
    CREATE UNIQUE INDEX IF NOT EXISTS idx_episode_provider_source ON episodes(source_provider,source_id)
      WHERE source_provider!='' AND source_id!='';
  `);
  migration.run(2);
  if (migration.run(3).changes) db.prepare("UPDATE reset_tokens SET used=1").run();
  native.exec("DROP INDEX IF EXISTS idx_progress_unique_episode");
  migration.run(4);
  migration.run(5);
  return db;
}
