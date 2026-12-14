import "dotenv/config";
import { DatabaseSync } from "node:sqlite";
import { Client } from "pg";
import fs from "node:fs";

const file = process.env.DATABASE_FILE || "/var/data/lumen.sqlite";
const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is required before the legacy data migration can run.");
if (!fs.existsSync(file)) {
  console.log("Legacy SQLite file not found; no import is necessary.");
  process.exit(0);
}

const tables = ["users", "profiles", "titles", "seasons", "episodes", "watchlist", "playback_progress", "reset_tokens", "sessions"];
const sqlite = new DatabaseSync(file, { readOnly: true });
const existingTables = new Set(sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((row) => row.name));
const legacy = new Map();
for (const table of tables) {
  if (!existingTables.has(table)) continue;
  let rows = table === "playback_progress"
    ? sqlite.prepare("SELECT rowid AS rowid, * FROM playback_progress").all()
    : sqlite.prepare(`SELECT * FROM "${table}"`).all();
  if (table === "playback_progress") {
    const latest = new Map();
    for (const row of rows) {
      const key = `${row.user_id}:${row.title_id}:${row.episode_id ?? "movie"}`;
      const previous = latest.get(key);
      const currentTime = Date.parse(String(row.updated_at ?? "")) || 0;
      const previousTime = previous ? Date.parse(String(previous.updated_at ?? "")) || 0 : -1;
      if (!previous || currentTime > previousTime || (currentTime === previousTime && row.rowid > previous.rowid)) {
        latest.set(key, row);
      }
    }
    if (latest.size < rows.length) {
      console.log(`Consolidating ${rows.length - latest.size} superseded duplicate playback-progress records.`);
    }
    rows = [...latest.values()];
  }
  legacy.set(table, rows);
}
sqlite.close();

if (![...legacy.values()].some((rows) => rows.length > 0)) {
  console.log("Legacy SQLite database contains no application records; import skipped.");
  process.exit(0);
}

const client = new Client({ connectionString });
await client.connect();
try {
  const marker = await client.query("SELECT 1 FROM public.lumen_migration_state WHERE key=$1", ["sqlite_import_v1"]);
  if (marker.rowCount) {
    console.log("Legacy SQLite import was already completed; skipping.");
    process.exit(0);
  }

  const targetTables = ["users","profiles","titles","seasons","episodes","watchlist","playback_progress","reset_tokens","sessions"];
  for (const table of targetTables) {
    const count = await client.query(`SELECT COUNT(*)::int AS count FROM public.lumen_${table}`);
    if (count.rows[0].count > 0) {
      throw new Error("Persistent database already contains application data; refusing an automatic legacy import to prevent overwriting or merging unrelated records.");
    }
  }

  await client.query("BEGIN");
  const imported = {};
  try {
    for (const table of tables) {
      const rows = legacy.get(table) ?? [];
      if (!rows.length) continue;
      imported[table] = 0;
      for (const sourceRow of rows) {
        const row = { ...sourceRow };
        if (table === "reset_tokens") row.used = 1;
        const columns = Object.keys(row);
        const values = Object.values(row);
        const columnSql = columns.map((name) => `"${name}"`).join(",");
        const placeholders = values.map((_, index) => `$${index + 1}`).join(",");
        const result = await client.query(
          `INSERT INTO public.lumen_${table} (${columnSql}) VALUES (${placeholders}) ON CONFLICT DO NOTHING`,
          values,
        );
        imported[table] += result.rowCount ?? 0;
      }
      if (imported[table] !== rows.length) {
        throw new Error(`Legacy import conflict in ${table}: expected ${rows.length} rows, inserted ${imported[table]}.`);
      }
    }

    for (const [table, column] of [
      ["users","id"],["titles","id"],["seasons","id"],["episodes","id"],
      ["reset_tokens","id"],["playback_progress","rowid"],
    ]) {
      await client.query(
        `SELECT setval(pg_get_serial_sequence('public.lumen_${table}', '${column}'), COALESCE(MAX(${column}),1), MAX(${column}) IS NOT NULL) FROM public.lumen_${table}`,
      );
    }
    await client.query("INSERT INTO public.lumen_migration_state(key) VALUES($1)", ["sqlite_import_v1"]);
    await client.query("COMMIT");
    console.log("Legacy SQLite records imported successfully:", JSON.stringify(imported));
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
} finally {
  await client.end();
}
