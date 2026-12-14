import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("PostgreSQL adapter translates SQLite table aliases, placeholders, and conflict syntax", () => {
  const script = `
    import { translateSql } from "./server/db.ts";
    console.log(JSON.stringify([
      translateSql("SELECT titles.id FROM titles WHERE titles.name LIKE ? ORDER BY titles.name COLLATE NOCASE"),
      translateSql("SELECT pp.rowid FROM playback_progress pp JOIN titles ON titles.id=pp.title_id WHERE pp.episode_id IS ?"),
      translateSql("INSERT OR IGNORE INTO watchlist(user_id,title_id) VALUES(?,?)"),
      translateSql("INSERT OR REPLACE INTO sessions(sid,sess,expires) VALUES(?,?,?)"),
      translateSql("UPDATE users SET disabled=? WHERE id=?"),
      translateSql("DELETE FROM watchlist WHERE user_id=?")
    ]));
  `;
  const result = spawnSync(process.execPath, ["node_modules/tsx/dist/cli.mjs", "-e", script], {
    cwd: root,
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout.trim()), [
    "SELECT titles.id FROM lumen_titles AS titles WHERE titles.name ILIKE $1 ORDER BY titles.name",
    "SELECT pp.rowid FROM lumen_playback_progress AS pp JOIN lumen_titles AS titles ON titles.id=pp.title_id WHERE pp.episode_id IS NOT DISTINCT FROM $1",
    "INSERT INTO lumen_watchlist(user_id,title_id) VALUES($1,$2) ON CONFLICT DO NOTHING",
    "INSERT INTO lumen_sessions(sid,sess,expires) VALUES($1,$2,$3) ON CONFLICT (sid) DO UPDATE SET sess=EXCLUDED.sess, expires=EXCLUDED.expires",
    "UPDATE lumen_users SET disabled=$1 WHERE id=$2",
    "DELETE FROM lumen_watchlist AS watchlist WHERE user_id=$1"
  ]);
});
