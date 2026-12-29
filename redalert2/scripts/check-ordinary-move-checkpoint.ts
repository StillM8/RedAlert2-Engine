import {chromium} from "playwright";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
const result=await Bun.build({entrypoints:[fileURLToPath(new URL("fixtures/ordinary-move-checkpoint.browser.ts",import.meta.url))],target:"browser",format:"esm",define:{"process.env.NODE_ENV":JSON.stringify("production")}});
if(!result.success)throw Error(result.logs.join("\n"));
const bundle=await result.outputs[0].text(),errors:string[]=[],requests:string[]=[];
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--mute-audio","--disable-dev-shm-usage"]});
try{
 const fresh=async()=>{const page=await browser.newPage();page.on("pageerror",err=>errors.push(err.message));await page.route("**/*",route=>{requests.push(route.request().url());return route.abort();});await page.setContent("<title>Ordinary move checkpoint</title><body></body>");await page.addScriptTag({type:"module",content:bundle});return {page,click:(name:string)=>page.getByRole("button",{name,exact:true}).click({timeout:45000}),read:async()=>JSON.parse(await page.locator("output").innerText()),save:page.getByRole("textbox",{name:"Checkpoint"})};};
 const advance=async(p:Awaited<ReturnType<typeof fresh>>,n:number)=>{await p.click("Advance to "+n);return await p.read();};
 for(const kind of ["original","drive","foot","mech"]){
  const p=await fresh();await p.click("Begin "+kind);if(kind!=="original")await advance(p,5);await p.click("Near");const boundary=(await advance(p,kind==="foot"?14:20)).at(-1);assert.equal(boundary.ordinary,true);assert.equal(boundary.sharedLinePath,true);assert.ok(boundary.waypointIndex>=0);if(kind!=="original")assert.ok(boundary.reservedIndices.length>0);
  await p.click("Save");const encoded=await p.save.inputValue(),near=await advance(p,100);assert.deepEqual(near.at(-1).cell,[21,22]);assert.deepEqual(near.at(-1).occupied,[[21,22]]);await p.click("Far");const far=await advance(p,190);assert.deepEqual(far.at(-1).cell,[19,22]);assert.deepEqual(far.at(-1).occupied,[[19,22]]);await p.page.close();
  for(const rest of [false,...(kind!=="original"?[true]:[])]){
   const c=await fresh();await c.save.fill(encoded);await c.click(`Restore ${kind}${rest?" rested":""}`);const check=await c.read();assert.notDeepEqual(check.displaced.position,boundary.position);if(rest)assert.equal(check.displaced.move.locomotorKind,null);assert.deepEqual(check.restored,boundary);
   assert.deepEqual(await advance(c,100),near);await c.click("Far");assert.deepEqual(await advance(c,190),far);await c.page.close();
   console.log("PASS",kind,rest?"after-rest":"in-flight",{hash:boundary.hash,position:boundary.position,reservations:boundary.reservedIndices,continuation:near.length+far.length});
  }
 }
 assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);console.log("PASS Chromium",browser.version(),"all ordinary ground movement checkpoints; no network or page errors");
}finally{await browser.close();}
