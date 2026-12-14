import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import test from "node:test";
import fs from "node:fs";

const database="/tmp/lumen-api-tests.sqlite";
for (const suffix of ["","-shm","-wal"]) fs.rmSync(database+suffix,{force:true});
const server=spawn(process.execPath,["node_modules/tsx/dist/cli.mjs","server/index.ts"],{
  cwd:new URL("..",import.meta.url).pathname,
  env:{...process.env,PORT:"3101",NODE_ENV:"development",SESSION_SECRET:"test-secret-at-least-32-characters",DATABASE_FILE:database,ADMIN_EMAIL:"admin@lumen.test",ADMIN_PASSWORD:"TestAdminPass123"},
  stdio:["ignore","pipe","pipe"],
});
let cookie="";

async function request(path,options={}){
  const response=await fetch(`http://127.0.0.1:3101${path}`,{
    ...options,
    headers:{ "Content-Type":"application/json", ...(cookie?{Cookie:cookie}:{}), ...options.headers },
  });
  const text=await response.text();
  const setCookie=response.headers.get("set-cookie");
  if(setCookie) cookie=setCookie.split(";")[0];
  return {status:response.status,body:text?JSON.parse(text):null};
}

test.before(async()=>{
  for(let i=0;i<40;i++){
    try{await request("/api/health");return}catch{await new Promise(r=>setTimeout(r,100));}
  }
  throw new Error("Test server did not start");
});
test.after(()=>server.kill("SIGTERM"));

test("health and catalog search",async()=>{
  const health=await request("/api/health");assert.equal(health.status,200);assert.equal(health.body.database,true);
  assert.equal(health.body.databasePathConfigured,true);assert.equal("storage" in health.body,false);
  const movies=await request("/api/titles?kind=movie&sort=alphabetical");assert.equal(movies.status,200);assert.ok(movies.body.titles.length>=3);
  const search=await request("/api/titles?q=Blue");assert.ok(search.body.titles.some(t=>t.name==="Blue Hour"));
  const publicTitle=await request("/api/titles/the-last-light");
  assert.equal("videoUrl" in publicTitle.body.title,false);
  assert.equal("playbackUrl" in publicTitle.body.title,false);
  assert.equal((await request("/api/auth/password-reset/request",{method:"POST",body:JSON.stringify({email:"member@lumen.test"})})).body.prototypeToken,undefined);
});

test("registration, watchlist privacy and progress",async()=>{
  const registration=await request("/api/auth/register",{method:"POST",body:JSON.stringify({name:"Test Member",email:"member@lumen.test",password:"lumenpass123"})});
  assert.equal(registration.status,201);assert.equal(registration.body.user.role,"member");
  assert.equal((await request("/api/auth/register",{method:"POST",body:JSON.stringify({name:"Duplicate",email:"member@lumen.test",password:"lumenpass123"})})).status,409);
  assert.equal((await request("/api/watchlist/1",{method:"POST"})).status,204);
  const watchlist=await request("/api/watchlist");assert.ok(watchlist.body.titles.some(t=>t.id===1));
  await request("/api/progress",{method:"PUT",body:JSON.stringify({titleId:1,positionSeconds:32,durationSeconds:100})});
  await request("/api/progress",{method:"PUT",body:JSON.stringify({titleId:1,positionSeconds:52,durationSeconds:100})});
  const continueWatching=await request("/api/progress/continue");
  assert.equal(continueWatching.body.titles.filter(t=>t.title_id===1).length,1);
  assert.equal(continueWatching.body.titles.find(t=>t.title_id===1).position_seconds,52);
  const profile=await request("/api/account/profile",{method:"PATCH",body:JSON.stringify({displayName:"Updated Member",avatar:"moon"})});
  assert.equal(profile.body.user.displayName,"Updated Member");
  assert.equal((await request("/api/account/password",{method:"PATCH",body:JSON.stringify({currentPassword:"lumenpass123",newPassword:"changedpass123"})})).status,200);
  assert.equal((await request("/api/account/email",{method:"PATCH",body:JSON.stringify({email:"updated@lumen.test"})})).status,200);
  assert.equal((await request("/api/auth/logout",{method:"POST"})).status,204);
  assert.equal((await request("/api/me")).body.user,null);
  cookie="";
  assert.equal((await request("/api/auth/login",{method:"POST",body:JSON.stringify({email:"updated@lumen.test",password:"changedpass123"})})).status,200);
  assert.equal((await request("/api/account",{method:"DELETE"})).status,204);
  assert.equal((await request("/api/watchlist")).status,401);
});

test("administrator authorization and member data",async()=>{
  cookie="";
  const login=await request("/api/auth/login",{method:"POST",body:JSON.stringify({email:"admin@lumen.test",password:"TestAdminPass123"})});
  assert.equal(login.status,200);
  assert.equal(login.body.user.role,"admin");
  const summary=await request("/api/admin/summary");assert.equal(summary.status,200);
  assert.equal((await request("/api/admin/members/1",{method:"PATCH",body:JSON.stringify({disabled:true})})).status,400);
  const season=await request("/api/admin/titles/2/seasons",{method:"POST",body:JSON.stringify({seasonNumber:1,title:"Season One",artworkUrl:"/art/blue-hour.svg"})});
  assert.equal(season.status,201);
  const seasonId=season.body.season.id;
  const episode=await request(`/api/admin/seasons/${seasonId}/episodes`,{method:"POST",body:JSON.stringify({episodeNumber:1,title:"Pilot",playbackUrl:"https://media.example.test/pilot.mp4",status:"published"})});
  assert.equal(episode.status,201);
  const publicEpisodes=await request(`/api/seasons/${seasonId}/episodes`);
  assert.equal("playbackUrl" in publicEpisodes.body.episodes[0],false);
  assert.equal(publicEpisodes.body.episodes[0].hasPlayback,1);
  assert.equal((await request(`/api/playback/episodes/${episode.body.episodeId}`)).status,200);
  cookie="";
  assert.equal((await request(`/api/playback/episodes/${episode.body.episodeId}`)).status,401);
  const unauthorized=await request("/api/admin/summary");assert.equal(unauthorized.status,401);
});
