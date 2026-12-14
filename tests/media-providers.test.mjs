import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const run=spawnSync(process.execPath,["node_modules/tsx/dist/cli.mjs","-e",`
  import {searchMediaProvider,searchAllMediaProviders,getYouTubeEmbedInfo} from "./server/mediaProviders.ts";
  const archiveItem=(identifier,title,year="1950")=>({identifier,title,year,licenseurl:"https://creativecommons.org/publicdomain/mark/1.0/"});
  const metadata=(title,license="https://creativecommons.org/publicdomain/mark/1.0/")=>({metadata:{title,year:"1950",runtime:"1:32:10",licenseurl:license,creator:"Film creator"},files:[{name:"film.mp4",format:"MPEG4"}]});
  const archiveFetch=async url=>{
    const parsed=new URL(url);
    if(parsed.pathname==="/advancedsearch.php")return new Response(JSON.stringify({response:{numFound:10,docs:[
      archiveItem("public-film","Public Film"),archiveItem("restricted-film","Restricted Film","1951"),archiveItem("unsupported-film","Unsupported Film","1952")
    ]}}));
    const id=parsed.pathname.split("/").pop();
    if(id==="unsupported-film")return new Response(JSON.stringify({metadata:{title:"Unsupported Film"},files:[{name:"film.avi",format:"AVI"}]}));
    return new Response(JSON.stringify(metadata(id==="public-film"?"Public Film":"Restricted Film",id==="public-film"?undefined:"https://creativecommons.org/licenses/by-nc/4.0/")));
  };
  const commonsFetch=async url=>{
    const parsed=new URL(url);
    return new Response(JSON.stringify({continue:{gsroffset:1},query:{pages:{"42":{pageid:42,title:"File:Shared Documentary.webm",imageinfo:[{
      url:"https://upload.wikimedia.org/wikipedia/commons/a/a0/Film.webm",
      thumburl:"https://upload.wikimedia.org/wikipedia/commons/thumb/a/a0/Film.webm/480px-Film.webm.jpg",
      mime:"video/webm",descriptionurl:"https://commons.wikimedia.org/wiki/File:Shared_Documentary.webm",
      extmetadata:{ObjectName:{value:"Shared Documentary"},ImageDescription:{value:"A full documentary film."},DateTimeOriginal:{value:"1950-01-01"},
        LicenseShortName:{value:"CC BY-SA 4.0"},LicenseUrl:{value:"https://creativecommons.org/licenses/by-sa/4.0/"},Artist:{value:"Commons creator"}}
    }]}}}}));
  };
  (async()=>{
    const archive=await searchMediaProvider("archive","Public Film",{limit:1,page:2,fetcher:archiveFetch});
    const commons=await searchMediaProvider("commons","film",{limit:1,page:2,fetcher:commonsFetch});
    const all=await searchAllMediaProviders("film",{limit:1,page:1,fetcher:async url=>{
      const parsed=new URL(url);
      if(parsed.hostname==="archive.org"&&parsed.pathname==="/advancedsearch.php")
        return new Response(JSON.stringify({response:{numFound:1,docs:[archiveItem("shared","Shared Documentary")]}}));
      if(parsed.hostname==="archive.org")return new Response(JSON.stringify(metadata("Shared Documentary")));
      return commonsFetch(url);
    }});
    const partial=await searchAllMediaProviders("film",{limit:1,fetcher:async url=>{
      if(new URL(url).hostname==="archive.org")throw new TypeError("upstream unavailable");
      return commonsFetch(url);
    }});
    const youtube=await getYouTubeEmbedInfo("abcdefghijk",async url=>new Response(JSON.stringify({title:"Official film",author_name:"Rights Holder"})));
    const invalidLicense=await (await import("./server/mediaProviders.ts")).isApprovedLicense("https://creativecommons.org/licenses/by-nc/4.0/");
    console.log(JSON.stringify({archive,commons,all,partial,youtube,invalidLicense}));
  })().catch(error=>{console.error(error);process.exitCode=1});
`],{cwd:root,encoding:"utf8"});

test("provider results preserve pagination, licenses, metadata, and source attribution",()=>{
  assert.equal(run.status,0,run.stderr);
  const data=JSON.parse(run.stdout.trim());
  assert.equal(data.archive.results.length,2);
  assert.equal(data.archive.skipped,1);
  assert.equal(data.archive.page,2);
  assert.equal(data.archive.hasMore,true);
  assert.equal(data.archive.total,10);
  assert.equal(data.archive.results[0].eligible,true);
  assert.equal(data.archive.results[0].playbackUrl,"https://archive.org/download/public-film/film.mp4");
  assert.equal(data.archive.results[0].duration,"1h 32m");
  assert.equal(data.archive.results[1].eligible,false);
  assert.equal(data.commons.results.length,1);
  assert.equal(data.commons.results[0].eligible,true);
  assert.equal(data.commons.results[0].attribution,"Commons creator");
  assert.equal(data.commons.page,2);
  assert.equal(data.commons.hasMore,true);
  assert.equal(data.all.results.length,1);
  assert.equal(data.all.skipped,1);
  assert.deepEqual(data.partial.warnings,["Internet Archive is temporarily unavailable."]);
  assert.equal(data.partial.results.length,1);
  assert.equal(data.youtube.channel,"Rights Holder");
  assert.equal(data.invalidLicense,false);
});

test("provider search validates page bounds and YouTube IDs before network access",()=>{
  const script=`
    import {searchMediaProvider,getYouTubeEmbedInfo} from "./server/mediaProviders.ts";
    let called=false;
    const fetcher=async()=>{called=true;return new Response("{}")};
    (async()=>{
      try{await searchMediaProvider("archive","valid query",{page:0,fetcher})}catch{}
      try{await getYouTubeEmbedInfo("invalid",fetcher)}catch{}
      console.log(JSON.stringify({called}));
    })().catch(error=>{console.error(error);process.exitCode=1});
  `;
  const result=spawnSync(process.execPath,["node_modules/tsx/dist/cli.mjs","-e",script],{cwd:root,encoding:"utf8"});
  assert.equal(result.status,0,result.stderr);
  assert.deepEqual(JSON.parse(result.stdout.trim()),{called:false});
});
