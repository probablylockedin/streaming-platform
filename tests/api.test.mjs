import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import test from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const database=path.join(os.tmpdir(),"lumen-api-tests.sqlite");
for (const suffix of ["","-shm","-wal"]) fs.rmSync(database+suffix,{force:true});
const serverBootstrap=`
  const nativeFetch=globalThis.fetch.bind(globalThis);
  const json=value=>new Response(JSON.stringify(value),{headers:{"Content-Type":"application/json"}});
  globalThis.fetch=async(input,init)=>{
    const url=new URL(typeof input==="string"?input:input instanceof URL?input.href:input.url);
    if(url.hostname==="archive.org"){
      if(url.pathname==="/advancedsearch.php"&&/(commons-only|offline)/.test(url.searchParams.get("q")||""))return new Response("",{status:503});
      if(url.pathname==="/advancedsearch.php")return json({response:{numFound:2,docs:[
        {identifier:"fixture-film",title:"Fixture Film",year:"1940",subject:["Documentary"],description:"A complete licensed documentary.",licenseurl:"https://creativecommons.org/publicdomain/mark/1.0/"},
        {identifier:"fixture-film-two",title:"Second Fixture Film",year:"1941",subject:["Drama"],description:"Another candidate.",licenseurl:"https://creativecommons.org/licenses/by/4.0/"}
      ]}});
      const identifier=url.pathname.split("/").pop();
      return json({metadata:{title:identifier==="fixture-film"?"Fixture Film":"Second Fixture Film",year:"1940",subject:["Documentary"],
        description:"A complete licensed documentary.",runtime:"1:32:10",licenseurl:"https://creativecommons.org/publicdomain/mark/1.0/",creator:"Fixture Rights Holder"},
        files:[{name:"film.mp4",format:"MPEG4"}]});
    }
    if(url.hostname==="commons.wikimedia.org"&&/(offline)/.test(url.searchParams.get("gsrsearch")||""))return new Response("",{status:503});
    if(url.hostname==="commons.wikimedia.org")return json({continue:{gsroffset:2},query:{pages:{"42":{pageid:42,title:"File:Commons Film.webm",imageinfo:[{
      url:"https://upload.wikimedia.org/wikipedia/commons/a/a0/Commons_Film.webm",
      thumburl:"https://upload.wikimedia.org/wikipedia/commons/thumb/a/a0/Commons_Film.webm/480px-Commons_Film.webm.jpg",
      mime:"video/webm",descriptionurl:"https://commons.wikimedia.org/wiki/File:Commons_Film.webm",
      extmetadata:{ObjectName:{value:"Commons Film"},ImageDescription:{value:"A complete short film."},DateTimeOriginal:{value:"1955-01-01"},
        LicenseShortName:{value:"CC BY-SA 4.0"},LicenseUrl:{value:"https://creativecommons.org/licenses/by-sa/4.0/"},Artist:{value:"Commons Artist"}}
    }]}}}});
    if(url.hostname==="www.youtube.com"&&url.pathname==="/oembed")return json({title:"Official Fixture Film",author_name:"Fixture Rights Holder"});
    return nativeFetch(input,init);
  };
  import("./server/index.ts").catch(error=>{console.error(error);process.exitCode=1});
`;
const server=spawn(process.execPath,["node_modules/tsx/dist/cli.mjs","-e",serverBootstrap],{
  cwd:root,
  env:{...process.env,PORT:"3101",NODE_ENV:"development",SESSION_SECRET:"test-secret-at-least-32-characters",DATABASE_FILE:database,ADMIN_EMAIL:"admin@lumen.test",ADMIN_PASSWORD:"TestAdminPass123"},
  stdio:["ignore","pipe","pipe"],
});
let serverOutput="";
server.stdout.on("data",data=>serverOutput+=data);
server.stderr.on("data",data=>serverOutput+=data);
let cookie="";
let fixtureDb;

async function request(path,options={}){
  let response;
  try{response=await fetch(`http://127.0.0.1:3101${path}`,{
      ...options,
      headers:{ "Content-Type":"application/json", ...(cookie?{Cookie:cookie}:{}), ...options.headers },
    })}
  catch(error){throw new Error(`${path} failed to connect: ${error instanceof Error?error.message:String(error)}\n${serverOutput}`)}
  const text=await response.text();
  const setCookie=response.headers.get("set-cookie");
  if(setCookie) cookie=setCookie.split(";")[0];
  return {status:response.status,body:text?JSON.parse(text):null};
}

test.before(async()=>{
  for(let i=0;i<40;i++){
    try{await request("/api/health");break}catch{await new Promise(r=>setTimeout(r,100));}
  }
  if(!(await fetch("http://127.0.0.1:3101/api/health").then(response=>response.ok).catch(()=>false)))throw new Error(`Test server did not start. Server output: ${serverOutput}`);
  fixtureDb=new DatabaseSync(database);
  fixtureDb.prepare(`INSERT INTO titles(slug,name,kind,year,genre,rating,duration,description,poster_url,backdrop_url,status,
    source_provider,source_id,source_url,playback_type,license_name,license_url,attribution,rights_verified,playback_verified,video_url)
    VALUES(?,?,?,?,?,?,?,?,?,?,'published','commons','test-movie','https://commons.wikimedia.org/wiki/File:Test','file',
    'CC BY 4.0','https://creativecommons.org/licenses/by/4.0/','Test creator',1,1,'https://upload.wikimedia.org/wikipedia/commons/test.mp4')`)
    .run("test-film","Test Licensed Film","movie",2024,"Documentary","Unrated","2h","A licensed test fixture.","/poster.svg","/backdrop.svg");
  fixtureDb.prepare(`INSERT INTO titles(slug,name,kind,year,genre,rating,duration,description,poster_url,backdrop_url,status)
    VALUES(?,?,?,?,?,?,?,?,?,?,'draft')`).run("test-series","Test Series","series",2024,"Drama","Unrated","", "Test series fixture.","/poster.svg","/backdrop.svg");
});
test.after(()=>{fixtureDb?.close();server.kill("SIGTERM")});

test("health and catalog search",async()=>{
  const health=await request("/api/health");assert.equal(health.status,200);assert.equal(health.body.database,true);
  assert.equal(health.body.databasePathConfigured,true);assert.equal("storage" in health.body,false);
  const movies=await request("/api/titles?kind=movie&sort=alphabetical");assert.equal(movies.status,200);assert.equal(movies.body.titles.length,1);
  fixtureDb.prepare(`INSERT INTO titles(slug,name,kind,year,genre,rating,duration,description,poster_url,backdrop_url,status,
    source_provider,source_id,source_url,playback_type,license_name,license_url,attribution,rights_verified,playback_verified,video_url)
    VALUES('test-film-extra','Test Licensed Film Extra','movie',2023,'Documentary','Unrated','','Related test fixture',
    '/poster.svg','/backdrop.svg','published','commons','test-movie-extra','https://commons.wikimedia.org/wiki/File:TestExtra',
    'file','CC BY 4.0','https://creativecommons.org/licenses/by/4.0/','Test creator',1,1,'https://upload.wikimedia.org/wikipedia/commons/test-extra.mp4')`).run();
  const search=await request("/api/titles?q=Test");assert.ok(search.body.titles.some(t=>t.name==="Test Licensed Film"));
  const exactSearch=await request("/api/titles?q=Test%20Licensed%20Film");assert.equal(exactSearch.body.titles[0].name,"Test Licensed Film");
  assert.deepEqual((await request("/api/genres")).body.genres,["Documentary"]);
  const publicTitle=await request("/api/titles/test-film");
  assert.equal("videoUrl" in publicTitle.body.title,false);
  assert.equal("playbackUrl" in publicTitle.body.title,false);
  assert.equal((await request("/api/titles/test-series")).status,404);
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
  assert.equal((await request("/api/discovery")).status,404);
  const savedDraft=await request("/api/admin/titles",{method:"POST",body:JSON.stringify({name:"Persistent Anime Draft",kind:"series",year:2024,genre:"Anime",rating:"TV-14",duration:"",description:"Draft persistence test.",posterUrl:"/poster.svg",backdropUrl:"/backdrop.svg",trailerUrl:"",videoUrl:"",featured:false,status:"draft"})});
  assert.equal(savedDraft.status,201);
  const libraryAfterSave=await request("/api/admin/titles");
  assert.equal(libraryAfterSave.status,200);
  assert.equal(libraryAfterSave.body.titles.find(title=>title.id===savedDraft.body.title.id)?.status,"draft");
  assert.equal((await request("/api/admin/titles/"+savedDraft.body.title.id,{method:"DELETE"})).status,204);
  assert.equal((await request("/api/admin/providers/search?provider=all&q=film&page=1")).status,404);
  assert.equal((await request("/api/admin/providers/import",{method:"POST",body:JSON.stringify({provider:"archive",sourceId:"test",kind:"movie"})})).status,404);
  assert.equal((await request("/api/admin/titles",{method:"POST",body:JSON.stringify({name:"Unverified",kind:"movie",year:2024,genre:"Drama",rating:"Unrated",duration:"",description:"Unverified item",posterUrl:"/poster.svg",backdropUrl:"/backdrop.svg",trailerUrl:"",videoUrl:"",featured:false,status:"published"})})).status,400);
  const season=await request("/api/admin/titles/2/seasons",{method:"POST",body:JSON.stringify({seasonNumber:1,title:"Season One",artworkUrl:"/art/season.svg"})});
  assert.equal(season.status,201);
  const seasonId=season.body.season.id;
  const seriesSeason=seasonId;
  assert.equal((await request("/api/admin/providers/youtube/inspect",{method:"POST",body:JSON.stringify({videoId:"invalid"})})).status,400);
  const inspectedYoutube=await request("/api/admin/providers/youtube/inspect",{method:"POST",body:JSON.stringify({videoId:"abcdefghijk"})});
  assert.deepEqual({title:inspectedYoutube.body.title,channel:inspectedYoutube.body.channel},{title:"Official Fixture Film",channel:"Fixture Rights Holder"});
  const youtubeMismatch=await request("/api/admin/providers/youtube",{method:"POST",body:JSON.stringify({videoId:"abcdefghijk",channel:"Wrong Channel",kind:"movie",
    name:"Official Fixture Film",genre:"Documentary",year:2024,description:"Fixture",posterUrl:"https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg",
    rightsConfirmed:true,embeddingConfirmed:true,playbackConfirmed:true,completenessConfirmed:true,artworkConfirmed:true})});
  assert.equal(youtubeMismatch.status,400);
  const youtube=await request("/api/admin/providers/youtube",{method:"POST",body:JSON.stringify({videoId:"abcdefghijk",channel:"Fixture Rights Holder",kind:"movie",
    name:"Official Fixture Film",genre:"Documentary",year:2024,description:"Fixture",posterUrl:"https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg",
    rightsConfirmed:true,embeddingConfirmed:true,playbackConfirmed:true,completenessConfirmed:true,artworkConfirmed:true})});
  assert.equal(youtube.status,201);
  assert.equal(fixtureDb.prepare("SELECT duration,status,source_provider FROM titles WHERE id=?").get(youtube.body.id).status,"draft");
  const youtubeTitle=fixtureDb.prepare("SELECT slug FROM titles WHERE id=?").get(youtube.body.id);
  const youtubeEpisode=await request("/api/admin/providers/youtube",{method:"POST",body:JSON.stringify({videoId:"zyxwvutsrqp",channel:"Fixture Rights Holder",kind:"episode",
    seasonId:seriesSeason,episodeNumber:5,name:"Official Episode",duration:"22m",rightsConfirmed:true,embeddingConfirmed:true,playbackConfirmed:true,
    completenessConfirmed:true,artworkConfirmed:true})});
  assert.equal(youtubeEpisode.status,201);
  assert.deepEqual({...fixtureDb.prepare("SELECT runtime,status,thumbnail_url FROM episodes WHERE id=?").get(youtubeEpisode.body.id)},
    {runtime:"22m",status:"draft",thumbnail_url:"https://i.ytimg.com/vi/zyxwvutsrqp/hqdefault.jpg"});
  const directStream=await request("/api/admin/providers/direct",{method:"POST",body:JSON.stringify({kind:"movie",playbackType:"hls",mediaUrl:"https://media.example.test/private/index.m3u8",name:"Native Stream Fixture",genre:"Anime",year:2024,description:"Native player integration test.",posterUrl:"https://images.example.test/poster.jpg",backdropUrl:"https://images.example.test/backdrop.jpg",rightsConfirmed:true,playbackConfirmed:true,completenessConfirmed:true})});
  assert.equal(directStream.status,201);
  const directRow=fixtureDb.prepare("SELECT video_url,playback_type,source_provider,status,rights_verified,playback_verified FROM titles WHERE id=?").get(directStream.body.id);
  assert.deepEqual({...directRow},{video_url:"https://media.example.test/private/index.m3u8",playback_type:"hls",source_provider:"direct",status:"draft",rights_verified:1,playback_verified:1});
  fixtureDb.prepare("UPDATE titles SET status='published' WHERE id=?").run(directStream.body.id);
  const nativePlayback=await request("/api/playback/title/"+fixtureDb.prepare("SELECT slug FROM titles WHERE id=?").get(directStream.body.id).slug);
  assert.equal(nativePlayback.status,200);
  assert.equal(nativePlayback.body.playbackType,"hls");
  assert.equal(nativePlayback.body.playbackUrl,"https://media.example.test/private/index.m3u8");
  const directEpisode=await request("/api/admin/providers/direct",{method:"POST",body:JSON.stringify({kind:"episode",playbackType:"file",mediaUrl:"https://media.example.test/anime/episode-01.mp4",seasonId:seriesSeason,episodeNumber:6,name:"Native Episode Fixture",duration:"24m",posterUrl:"https://images.example.test/episode.jpg",rightsConfirmed:true,playbackConfirmed:true,completenessConfirmed:true})});
  assert.equal(directEpisode.status,201);
  const directEpisodeRow=fixtureDb.prepare("SELECT playback_url,playback_type,source_provider,status,rights_verified,playback_verified FROM episodes WHERE id=?").get(directEpisode.body.id);
  assert.deepEqual({...directEpisodeRow},{playback_url:"https://media.example.test/anime/episode-01.mp4",playback_type:"file",source_provider:"direct",status:"draft",rights_verified:1,playback_verified:1});
  assert.equal((await request("/api/admin/episodes/"+directEpisode.body.id,{method:"PUT",body:JSON.stringify({episodeNumber:6,title:"Native Episode Fixture",playbackUrl:"https://media.example.test/anime/episode-01.mp4",status:"published"})})).status,200);
  fixtureDb.prepare("UPDATE titles SET status='published' WHERE id=2").run();
  const nativeEpisodePlayback=await request("/api/playback/episodes/"+directEpisode.body.id);
  assert.equal(nativeEpisodePlayback.status,200);
  assert.equal(nativeEpisodePlayback.body.playbackType,"file");
  assert.equal(nativeEpisodePlayback.body.playbackUrl,"https://media.example.test/anime/episode-01.mp4");
  assert.equal((await request("/api/admin/members/1",{method:"PATCH",body:JSON.stringify({disabled:true})})).status,400);
  assert.equal((await request(`/api/admin/seasons/${seasonId}`,{method:"PUT",body:JSON.stringify({seasonNumber:1,title:"Season One",artworkUrl:"javascript:alert(1)"})})).status,400);
  const episode=await request(`/api/admin/seasons/${seasonId}/episodes`,{method:"POST",body:JSON.stringify({episodeNumber:1,title:"Pilot",playbackUrl:"https://media.example.test/pilot.mp4",status:"published"})});
  assert.equal(episode.status,201);
  assert.equal((await request(`/api/admin/episodes/${episode.body.episodeId}`,{method:"PUT",body:JSON.stringify({episodeNumber:1,title:"Pilot",playbackUrl:"https://media.example.test/pilot.mp4",thumbnailUrl:"javascript:alert(1)",status:"draft"})})).status,400);
  assert.equal((await request(`/api/admin/episodes/${episode.body.episodeId}`,{method:"PUT",body:JSON.stringify({episodeNumber:1,title:"Pilot",playbackUrl:"https://media.example.test/pilot.mp4",thumbnailUrl:"",status:"published"})})).status,400);
  fixtureDb.prepare(`UPDATE episodes SET status='published',source_provider='commons',source_id='test-episode',
    source_url='https://commons.wikimedia.org/wiki/File:TestEpisode',playback_type='file',license_name='CC BY 4.0',
    license_url='https://creativecommons.org/licenses/by/4.0/',attribution='Test creator',rights_verified=1,
    playback_verified=1 WHERE id=?`).run(episode.body.episodeId);
  fixtureDb.prepare(`INSERT INTO episodes(season_id,episode_number,title,status,source_provider,source_id,source_url,
    playback_type,license_name,license_url,attribution,rights_verified,playback_verified,playback_url)
    VALUES(?,2,'Unverified episode','published','commons','unverified-episode','https://commons.wikimedia.org/wiki/File:Unverified',
    'file','CC BY 4.0','https://creativecommons.org/licenses/by/4.0/','Test creator',1,0,'https://media.example.test/unverified.mp4')`)
    .run(seasonId);
  fixtureDb.prepare("UPDATE titles SET status='published' WHERE id=2").run();
  const publicEpisodes=await request(`/api/seasons/${seasonId}/episodes`);
  assert.equal(publicEpisodes.body.episodes.length,2);
  assert.equal("playbackUrl" in publicEpisodes.body.episodes[0],false);
  assert.equal(publicEpisodes.body.episodes[0].hasPlayback,1);
  assert.equal((await request(`/api/playback/episodes/${episode.body.episodeId}`)).status,200);
  assert.equal((await request("/api/playback/title/test-film")).body.playbackUrl,"https://upload.wikimedia.org/wikipedia/commons/test.mp4");
  fixtureDb.prepare("UPDATE titles SET status='published' WHERE id=?").run(youtube.body.id);
  const youtubePlayback=await request(`/api/playback/title/${youtubeTitle.slug}`);
  assert.equal(youtubePlayback.status,200);
  assert.equal(youtubePlayback.body.playbackType,"youtube");
  assert.equal(youtubePlayback.body.videoId,"abcdefghijk");
  cookie="";
  assert.equal((await request(`/api/playback/episodes/${episode.body.episodeId}`)).status,401);
  const unauthorized=await request("/api/admin/summary");assert.equal(unauthorized.status,401);
});
