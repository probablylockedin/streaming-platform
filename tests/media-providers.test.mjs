import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
test("Internet Archive and Commons results normalize real media and exclude unapproved licenses",()=>{
  const script=`
    import {searchMediaProvider} from "./server/mediaProviders.ts";
  (async()=>{
    const calls=[];
    const fetcher=async url=>{
      const parsed=new URL(url); calls.push(parsed.hostname);
      if(parsed.hostname==="archive.org"&&parsed.pathname==="/advancedsearch.php")return new Response(JSON.stringify({response:{docs:[
        {identifier:"public-film",title:"Public Film",year:"1940",licenseurl:"https://creativecommons.org/publicdomain/mark/1.0/"},
        {identifier:"restricted-film",title:"Restricted Film",year:"1941",licenseurl:"https://creativecommons.org/licenses/by-nc/4.0/"}
      ]}}));
      if(parsed.hostname==="archive.org")return new Response(JSON.stringify({metadata:{title:parsed.pathname.split("/").pop()==="public-film"?"Public Film":"Restricted Film",licenseurl:parsed.pathname.endsWith("public-film")?"https://creativecommons.org/publicdomain/mark/1.0/":"https://creativecommons.org/licenses/by-nc/4.0/",creator:"Archive creator"},files:[{name:"film.mp4",format:"MPEG4"}]}));
      if(parsed.hostname==="commons.wikimedia.org")return new Response(JSON.stringify({query:{pages:{"42":{pageid:42,title:"File:Commons Film.webm",imageinfo:[{url:"https://upload.wikimedia.org/wikipedia/commons/a/a0/Film.webm",thumburl:"https://upload.wikimedia.org/wikipedia/commons/thumb/a/a0/Film.webm/480px-Film.webm.jpg",mime:"video/webm",descriptionurl:"https://commons.wikimedia.org/wiki/File:Commons_Film.webm",extmetadata:{LicenseShortName:{value:"CC BY-SA 4.0"},LicenseUrl:{value:"https://creativecommons.org/licenses/by-sa/4.0/"},Artist:{value:"Commons creator"}}}]}}}}));
      throw new Error("Unexpected provider URL "+url);
    };
    const archive=await searchMediaProvider("archive","Public Film",5,fetcher);
    const commons=await searchMediaProvider("commons","test video",5,fetcher);
    console.log(JSON.stringify({archive,commons,calls}));
  })().catch(error=>{console.error(error);process.exitCode=1});
  `;
  const result=spawnSync(process.execPath,["node_modules/tsx/dist/cli.mjs","-e",script],{cwd:root,encoding:"utf8"});
  assert.equal(result.status,0,result.stderr);
  const data=JSON.parse(result.stdout.trim());
  assert.equal(data.archive.length,2);
  assert.equal(data.archive[0].eligible,true);
  assert.equal(data.archive[0].playbackUrl,"https://archive.org/download/public-film/film.mp4");
  assert.equal(data.archive[1].eligible,false);
  assert.equal(data.commons.length,1);
  assert.equal(data.commons[0].eligible,true);
  assert.equal(data.commons[0].attribution,"Commons creator");
  assert.match(data.commons[0].playbackUrl,/upload\.wikimedia\.org/);
});
