import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const file=path.join(os.tmpdir(),`lumen-legacy-migration-${process.pid}.sqlite`);

test("legacy catalog data survives migration and receives schema additions",()=>{
  for(const suffix of ["","-shm","-wal"])fs.rmSync(file+suffix,{force:true});
  const legacy=new DatabaseSync(file);
  legacy.exec(`
    CREATE TABLE users(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL,email TEXT NOT NULL UNIQUE COLLATE NOCASE,password_hash TEXT NOT NULL,role TEXT NOT NULL DEFAULT 'member',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE titles(id INTEGER PRIMARY KEY AUTOINCREMENT,slug TEXT NOT NULL UNIQUE,name TEXT NOT NULL,kind TEXT NOT NULL,year INTEGER NOT NULL,genre TEXT NOT NULL,rating TEXT NOT NULL DEFAULT 'TV-MA',duration TEXT NOT NULL,description TEXT NOT NULL,poster_url TEXT NOT NULL,backdrop_url TEXT NOT NULL,video_url TEXT NOT NULL DEFAULT '',featured INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE profiles(user_id INTEGER PRIMARY KEY,display_name TEXT NOT NULL,avatar TEXT NOT NULL DEFAULT '✦');
    CREATE TABLE playback_progress(user_id INTEGER NOT NULL,title_id INTEGER NOT NULL,episode_id INTEGER,position_seconds REAL NOT NULL DEFAULT 0,duration_seconds REAL NOT NULL DEFAULT 0,completed INTEGER NOT NULL DEFAULT 0,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(user_id,title_id,episode_id));
  `);
  legacy.prepare("INSERT INTO users(name,email,password_hash) VALUES(?,?,?)").run("Legacy Member","legacy@test.local","already-hashed");
  legacy.prepare("INSERT INTO profiles(user_id,display_name) VALUES(1,?)").run("Legacy Member");
  legacy.prepare("INSERT INTO titles(slug,name,kind,year,genre,duration,description,poster_url,backdrop_url) VALUES(?,?,?,?,?,?,?,?,?)")
    .run("legacy-film","Legacy Film","movie",2021,"Drama","1h 30m","Existing record","/poster.svg","/backdrop.svg");
  legacy.prepare("INSERT INTO playback_progress(user_id,title_id,episode_id,position_seconds,duration_seconds) VALUES(1,1,NULL,12,100)").run();
  legacy.prepare("INSERT INTO playback_progress(user_id,title_id,episode_id,position_seconds,duration_seconds) VALUES(1,1,NULL,24,100)").run();
  legacy.close();

  const script=`import {openDatabase} from "./server/db.ts"; const db=openDatabase(${JSON.stringify(file)}); console.log(JSON.stringify({title:db.prepare("SELECT slug,status,updated_at,source_provider,rights_verified,playback_verified FROM titles WHERE id=1").get(),episodeColumns:db.prepare("PRAGMA table_info(episodes)").all().map(row=>row.name),user:db.prepare("SELECT email,disabled FROM users WHERE id=1").get(),progress:db.prepare("SELECT position_seconds FROM playback_progress ORDER BY position_seconds").all(),foreignKeys:db.pragma("foreign_keys",{simple:true}),versions:db.prepare("SELECT version FROM schema_migrations ORDER BY version").all()})); db.close();`;
  const migration=spawnSync(process.execPath,["node_modules/tsx/dist/cli.mjs","-e",script],{cwd:root,encoding:"utf8"});
  assert.equal(migration.status,0,migration.stderr);
  const result=JSON.parse(migration.stdout.trim());
  assert.equal(result.title.slug,"legacy-film");
  assert.equal(result.title.status,"published");
  assert.ok(result.title.updated_at);
  assert.equal(result.title.source_provider,"");
  assert.equal(result.title.rights_verified,0);
  assert.equal(result.title.playback_verified,0);
  assert.ok(result.episodeColumns.includes("youtube_video_id"));
  assert.equal(result.user.email,"legacy@test.local");
  assert.equal(result.user.disabled,0);
  assert.deepEqual(result.progress.map(row=>row.position_seconds),[12,24]);
  assert.equal(result.foreignKeys,1);
  assert.deepEqual(result.versions.map(row=>row.version),[1,2,3,4,5]);
  for(const suffix of ["","-shm","-wal"])fs.rmSync(file+suffix,{force:true});
});
