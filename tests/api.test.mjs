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
    return nativeFetch(input,init);
  };
  import("./server/index.ts").catch(error=>{console.error(error);process.exitCode=1});
`;
const server=spawn(process.execPath,["node_modules/tsx/dist/cli.mjs","-e",serverBootstrap],{
  cwd:root,
  env:{...process.env,PORT:"3101",NODE_ENV:"development",SESSION_SECRET:"test-secret-at-least-32-characters",DATABASE_FILE:database,ADMIN_EMAIL:"admin@lumen.test",ADMIN_PASSWORD:"TestAdminPass123",DISCORD_DM_ACCESS_APPROVED:"false"},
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
  for(let i=0;i<120;i++){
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
  const movies=await request("/api/titles?kind=movie&sort=alphabetical");assert.equal(movies.status,200);assert.equal(movies.body.titles.length,7);
  fixtureDb.prepare(`INSERT INTO titles(slug,name,kind,year,genre,rating,duration,description,poster_url,backdrop_url,status,
    source_provider,source_id,source_url,playback_type,license_name,license_url,attribution,rights_verified,playback_verified,video_url)
    VALUES('test-film-extra','Test Licensed Film Extra','movie',2023,'Documentary','Unrated','','Related test fixture',
    '/poster.svg','/backdrop.svg','published','commons','test-movie-extra','https://commons.wikimedia.org/wiki/File:TestExtra',
    'file','CC BY 4.0','https://creativecommons.org/licenses/by/4.0/','Test creator',1,1,'https://upload.wikimedia.org/wikipedia/commons/test-extra.mp4')`).run();
  const search=await request("/api/titles?q=Test");assert.ok(search.body.titles.some(t=>t.name==="Test Licensed Film"));
  const exactSearch=await request("/api/titles?q=Test%20Licensed%20Film");assert.equal(exactSearch.body.titles[0].name,"Test Licensed Film");
  assert.deepEqual((await request("/api/genres")).body.genres,["Anime","Documentary"]);
  const animeCatalog=await request("/api/titles?genre=Anime&sort=alphabetical");
  assert.equal(animeCatalog.status,200);
  assert.equal(animeCatalog.body.total,6);
  assert.deepEqual(animeCatalog.body.titles.map(title=>title.slug),["arichan-the-ant-1941","kobu-tori-jiisan-1929","my-big-emergency-1936","namakura-gatana-1917","old-man-goichi-1931","the-quack-infantry-troop-1940"]);
  for (const title of animeCatalog.body.titles) { const detail=await request(`/api/titles/${title.slug}`); assert.equal(detail.status,200,`missing detail page for ${title.slug}`); }
  const quack=fixtureDb.prepare("SELECT video_url AS videoUrl,playback_type AS playbackType FROM titles WHERE slug=?").get("the-quack-infantry-troop-1940");
  const arichan=fixtureDb.prepare("SELECT video_url AS videoUrl,playback_type AS playbackType FROM titles WHERE slug=?").get("arichan-the-ant-1941");
  assert.match(quack.videoUrl,/\.240p\.vp9\.webm$/); assert.equal(quack.playbackType,"file");
  assert.match(arichan.videoUrl,/\.240p\.vp9\.webm$/); assert.equal(arichan.playbackType,"file");
  assert.ok(animeCatalog.body.titles.every(title=>title.kind==="movie"&&title.hasPlayback));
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
  const testSeriesId=fixtureDb.prepare("SELECT id FROM titles WHERE slug='test-series'").get().id;
  for (const [slug, expectedUrl] of [
    ["namakura-gatana-1917","https://upload.wikimedia.org/wikipedia/commons/b/bf/Kouichi_Jun%27ichi_-_Namakura_Gatana_%281917%29_-_4-minute_restored_version.webm"],
    ["kobu-tori-jiisan-1929","https://upload.wikimedia.org/wikipedia/commons/3/32/Kobu-tori_Jiisan_%281929%29.webm"],
    ["old-man-goichi-1931","https://upload.wikimedia.org/wikipedia/commons/transcoded/8/8c/Sanae_Yamamoto-_Old_Man_Goichi_%281931%29.ogv/Sanae_Yamamoto-_Old_Man_Goichi_%281931%29.ogv.240p.vp9.webm"],
    ["my-big-emergency-1936","https://upload.wikimedia.org/wikipedia/commons/transcoded/4/4a/Sanae_Yamamoto-_My_Big_Emergency_%281936%29.ogv/Sanae_Yamamoto-_My_Big_Emergency_%281936%29.ogv.240p.vp9.webm"]
  ]) {
    const catalogTitle=await request("/api/titles/"+slug);
    assert.equal(catalogTitle.status,200);
    assert.equal(Boolean(catalogTitle.body.title.hasPlayback),true);
    const native=await request("/api/playback/title/"+slug);
    assert.equal(native.status,200);
    assert.equal(native.body.playbackType,"file");
    assert.equal(native.body.playbackUrl,expectedUrl);
    assert.equal("videoId" in native.body,false);
  }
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
  const season=await request("/api/admin/titles/"+testSeriesId+"/seasons",{method:"POST",body:JSON.stringify({seasonNumber:1,title:"Season One",artworkUrl:"/art/season.svg"})});
  assert.equal(season.status,201);
  const seasonId=season.body.season.id;
  const seriesSeason=seasonId;
  assert.equal((await request("/api/admin/providers/youtube/inspect",{method:"POST",body:JSON.stringify({videoId:"abcdefghijk"})})).status,404);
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
  fixtureDb.prepare("UPDATE titles SET status='published' WHERE id=?").run(testSeriesId);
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
  fixtureDb.prepare("UPDATE titles SET status='published' WHERE id=?").run(testSeriesId);
  const publicEpisodes=await request(`/api/seasons/${seasonId}/episodes`);
  assert.equal(publicEpisodes.body.episodes.length,2);
  assert.equal("playbackUrl" in publicEpisodes.body.episodes[0],false);
  assert.equal(publicEpisodes.body.episodes[0].hasPlayback,1);
  assert.equal((await request(`/api/playback/episodes/${episode.body.episodeId}`)).status,200);
  assert.equal((await request("/api/playback/title/test-film")).body.playbackUrl,"https://upload.wikimedia.org/wikipedia/commons/test.mp4");
  cookie="";
  assert.equal((await request(`/api/playback/episodes/${episode.body.episodeId}`)).status,401);
  const unauthorized=await request("/api/admin/summary");assert.equal(unauthorized.status,401);
});
test("member connections, direct messages and synchronized watch parties",async()=>{
  cookie="";
  const alice=await request("/api/auth/register",{method:"POST",body:JSON.stringify({name:"Alice Social",email:"alice-social@lumen.test",password:"lumenpass123"})});
  assert.equal(alice.status,201);const aliceId=alice.body.user.id,aliceCookie=cookie;
  cookie="";
  const bob=await request("/api/auth/register",{method:"POST",body:JSON.stringify({name:"Bob Social",email:"bob-social@lumen.test",password:"lumenpass123"})});
  assert.equal(bob.status,201);const bobId=bob.body.user.id,bobCookie=cookie;
  cookie=aliceCookie;
  const search=await request("/api/social/users?q=Bob%20Social");assert.equal(search.status,200);assert.ok(search.body.users.some(user=>user.id===bobId));
  const sent=await request("/api/social/requests",{method:"POST",body:JSON.stringify({userId:bobId})});assert.equal(sent.status,201);
  cookie=bobCookie;
  const inbox=await request("/api/social/requests");assert.equal(inbox.status,200);assert.equal(inbox.body.incoming.length,1);
  assert.equal((await request(`/api/social/requests/${sent.body.id}/respond`,{method:"POST",body:JSON.stringify({accept:true})})).status,200);
  const bobConversations=await request("/api/messages/conversations");assert.equal(bobConversations.body.conversations.length,1);const conversationId=bobConversations.body.conversations[0].id;
  assert.equal((await request(`/api/messages/conversations/${conversationId}`,{method:"POST",body:JSON.stringify({body:"Hello from Bob"})})).status,201);
  cookie=aliceCookie;
  const aliceConversations=await request("/api/messages/conversations");assert.equal(aliceConversations.body.conversations.length,1);
  const thread=await request(`/api/messages/conversations/${conversationId}`);assert.equal(thread.status,200);assert.equal(thread.body.messages[0].body,"Hello from Bob");
  assert.equal((await request(`/api/messages/conversations/${conversationId}`,{method:"POST",body:JSON.stringify({body:"Hello Alice here"})})).status,201);
  cookie="";const charlie=await request("/api/auth/register",{method:"POST",body:JSON.stringify({name:"Charlie Social",email:"charlie-social@lumen.test",password:"lumenpass123"})});assert.equal(charlie.status,201);const charlieId=charlie.body.user.id,charlieCookie=cookie;
  cookie=aliceCookie;const charlieRequest=await request("/api/social/requests",{method:"POST",body:JSON.stringify({userId:charlieId})});assert.equal(charlieRequest.status,201);
  cookie=charlieCookie;assert.equal((await request(`/api/social/requests/${charlieRequest.body.id}/respond`,{method:"POST",body:JSON.stringify({accept:true})})).status,200);
  cookie=aliceCookie;const group=await request("/api/messages/groups",{method:"POST",body:JSON.stringify({title:"Movie Night Crew",userIds:[bobId,charlieId]})});assert.equal(group.status,201);
  const groupList=await request("/api/messages/conversations");const groupRow=groupList.body.conversations.find(c=>c.id===group.body.id);assert.equal(groupRow.kind,"group");assert.equal(groupRow.displayName,"Movie Night Crew");assert.equal(groupRow.memberCount,3);
  assert.equal((await request(`/api/messages/conversations/${group.body.id}`,{method:"POST",body:JSON.stringify({body:"Welcome to the group"})})).status,201);
  cookie=bobCookie;assert.equal((await request(`/api/messages/conversations/${group.body.id}`)).body.messages[0].body,"Welcome to the group");
  cookie=aliceCookie;const titleId=fixtureDb.prepare("SELECT id FROM titles WHERE slug='test-film'").get().id;
  const created=await request("/api/watch-parties",{method:"POST",body:JSON.stringify({titleId})});assert.equal(created.status,201);
  cookie=bobCookie;
  assert.equal((await request("/api/watch-parties/join",{method:"POST",body:JSON.stringify({code:created.body.code})})).status,200);
  const room=await request(`/api/watch-parties/${created.body.code}`);assert.equal(room.status,200);assert.equal(room.body.members.length,2);
  assert.equal((await request(`/api/watch-parties/${created.body.code}`,{method:"PATCH",body:JSON.stringify({positionSeconds:20,isPlaying:true})})).status,403);
  cookie=aliceCookie;
  assert.equal((await request(`/api/watch-parties/${created.body.code}`,{method:"PATCH",body:JSON.stringify({positionSeconds:20,isPlaying:true})})).status,200);
  cookie=bobCookie;
  const synced=await request(`/api/watch-parties/${created.body.code}`);assert.equal(synced.body.party.positionSeconds,20);assert.equal(Boolean(synced.body.party.isPlaying),true);
  assert.equal((await request(`/api/watch-parties/${created.body.code}/leave`,{method:"POST"})).status,200);
  cookie=aliceCookie;
  assert.equal((await request(`/api/watch-parties/${created.body.code}/leave`,{method:"POST"})).status,200);
  assert.equal((await request(`/api/watch-parties/${created.body.code}`)).status,404);
});

test("Discord account linking stays private and personal DMs stay gated without partner approval",async()=>{
  cookie="";
  const created=await request("/api/auth/register",{method:"POST",body:JSON.stringify({name:"Discord Link Test",email:"discord-link@lumen.test",password:"lumenpass123"})});
  assert.equal(created.status,201);
  const account=await request("/api/discord/account");
  assert.equal(account.status,200);
  assert.equal(account.body.connected,false);
  assert.equal(account.body.configured,false);
  assert.equal(account.body.dmAccess,false);
  assert.equal(account.body.dmApprovalRequired,true);
  const dms=await request("/api/discord/dms");
  assert.equal(dms.status,403);
  assert.equal(dms.body.code,"DISCORD_SCOPE_APPROVAL_REQUIRED");
});
