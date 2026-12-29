// Exact extracted engine-only package, actual ordinary folder-picker import,
// cold OPFS re-selection of the combined owned MO 3.3.6 root, and a named local skirmish. No dev VFS shortcut,
// owner archive/media output, modified package, state injection, or network play.
import assert from "node:assert/strict";
import {spawn,execFileSync,type ChildProcess} from "node:child_process";
import {mkdtemp,readFile,link,rm,chmod,mkdir,statfs} from "node:fs/promises";
import {freemem} from "node:os";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {chromium,type BrowserContext,type Page} from "playwright";

const required=(name:string)=>{const value=process.env[name];assert.ok(value,`Set ${name}`);return value!;};
const packageDir=resolve(required("RA2_PROTOTYPE_DIR")),ownerDir=resolve(required("RA2_OWNED_MO_DIR"));
const expectedSha=required("RA2_EXPECTED_PROTOTYPE_SHA");
const manifest=JSON.parse(await readFile(resolve(packageDir,"PROTOTYPE.json"),"utf8"));
assert.equal(manifest.engine_only,true);assert.equal(manifest.source_sha,expectedSha);
// Independent exact named original definition and version, without mounting or
// exporting unrelated source-marker data. The root importer intentionally
// does not persist the native version marker; prove it from the source only.
const source=JSON.parse(execFileSync(process.env.RA2_MAP_RUNTIME||"bun",[
    fileURLToPath(new URL("./qualify-prototype-mo-content.ts",import.meta.url)),ownerDir],{encoding:"utf8",timeout:30_000}).trim());
assert.equal(source.version,"3.3.6");const expectedFiles=source.files as {name:string;sourceName:string;bytes:number;digest?:string}[],map=source.map;
assert.equal(map.mapName,"mapsmo/standard/burningstreets.map");assert.equal(expectedFiles.length,17);
const sourceBytes=expectedFiles.reduce((n,f)=>n+f.bytes,0),storage=await statfs(dirname(ownerDir));
const availableStorage=storage.bavail*storage.bsize;
assert.ok(availableStorage>sourceBytes*3+512*1024*1024,"Not enough private disk headroom to stage and import the complete combined MO folder");
async function availableMemory(){
    if(process.platform==="linux"){
        const found=(await readFile("/proc/meminfo","utf8").catch(()=>"")).match(/^MemAvailable:\s+(\d+) kB/m);
        if(found)return Number(found[1])*1024;
    }
    return freemem();
}
assert.ok(await availableMemory()>5*1024**3,"MO operator import requires at least 5 GiB available memory before launch; no import attempted");
// Only authorized actual 11 required root MIX archives, two catalog INIs
// and four exact original maps. Normal owner-folder import, not a second
// mod archive, native configuration, soundtrack, media or executable.
const staging=await mkdtemp(resolve(dirname(ownerDir),"portable-mo-picker-"));await chmod(staging,0o700);
const profile=await mkdtemp(resolve(dirname(ownerDir),"portable-mo-browser-"));await chmod(profile,0o700);
let server:ChildProcess|undefined,context:BrowserContext|undefined;
const pageErrors:string[]=[],external:string[]=[],unexpectedDialogs:string[]=[];
const runtime=process.env.RA2_PROTOTYPE_RUNTIME||"node";
let binkDecoderBlocked=0;let memoryTimer:ReturnType<typeof setInterval>|undefined;
let pressureReadBusy=false,lowMemorySamples=0;
function redact(s:string){return s.replaceAll(ownerDir,"<private-owner-folder>").replaceAll(staging,"<private-picker-folder>").replaceAll(profile,"<private-browser-profile>").slice(0,500);}
async function bounded<T>(operation:Promise<T>,label:string,ms=30000):Promise<T>{
    let timer:ReturnType<typeof setTimeout>|undefined;
    try{return await Promise.race([operation,new Promise<T>((_,reject)=>{timer=setTimeout(()=>reject(Error(label+" timed out")),ms);})]);}
    finally{clearTimeout(timer);}
}
async function start(port:number):Promise<string>{
    server=spawn(runtime,[resolve(packageDir,"serve.mjs"),"--port",String(port),"--no-open"],{cwd:profile,stdio:["ignore","pipe","pipe"]});
    return await new Promise((done,fail)=>{
        let stdout="",stderr="";const timer=setTimeout(()=>fail(Error("Packaged launcher failed: "+redact(stderr))),10000);
        server!.stdout!.on("data",d=>{stdout+=String(d);const m=stdout.match(/PROTOTYPE_URL=(http:\/\/127\.0\.0\.1:\d+\/)/);if(m){clearTimeout(timer);done(m[1]!);}});
        server!.stderr!.on("data",d=>stderr+=String(d));server!.on("error",e=>{clearTimeout(timer);fail(e);});
        server!.on("exit",c=>{clearTimeout(timer);fail(Error("Packaged launcher exited "+c+": "+redact(stderr)));});
    });
}
async function stop(){const child=server;server=undefined;if(!child||child.exitCode!==null||child.signalCode!==null)return;
    await new Promise<void>((done,fail)=>{const force=setTimeout(()=>child.kill("SIGKILL"),2000),timeout=setTimeout(()=>fail(Error("Launcher shutdown timed out")),8000);
        child.once("exit",()=>{clearTimeout(force);clearTimeout(timeout);done();});child.kill();});}
async function closeProfile(){const c=context;context=undefined;if(!c)return;
    try{for(const page of c.pages())if(!page.isClosed())await bounded(page.close({runBeforeUnload:false}),"Close page",15000);}
    finally{await bounded(c.close(),"Close persistent Chromium",30000);}}
async function open(url:string,label:string){
    context=await chromium.launchPersistentContext(profile,{executablePath:process.env.RA2_CHROMIUM||undefined,
        headless:true,viewport:{width:1366,height:768},serviceWorkers:"block",args:["--no-sandbox","--mute-audio","--disable-blink-features=FileSystemAccessLocal",
            "--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader",
            "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1"]});
    // Production bundle stays byte-identical. Install the same silent browser
    // presentation seam before any app code. The shipping Gui assigns its
    // AudioSystem and Music instances to __ra2debug synchronously before
    // menu play. Never ask a theme source for music bytes or play sound.
    await context.addInitScript(()=>{
        const w=window as any,state={audioSystemAssignments:0,musicAssignments:0,musicInstances:0,musicPlayCallsBlocked:0,musicFileCallsBlocked:0,
            musicLookupCallsBlocked:0,mediaPlayCallsBlocked:0,bufferStartsBlocked:0,binkFileReadsBlocked:0,seamFailure:null as string|null};
        w.__portableOwnedSilence=state;
        const debug=w.__ra2debug??(w.__ra2debug={});let audio:any,music:any;
        Object.defineProperty(debug,"audioSystem",{configurable:true,enumerable:true,get:()=>audio,set(value:any){
            state.audioSystemAssignments++;audio=value;if(value){if(typeof value.playMusicFile!=="function")state.seamFailure="Missing AudioSystem.playMusicFile";
                value.playMusicFile=async()=>{state.musicFileCallsBlocked++;};}
        }});
        Object.defineProperty(debug,"music",{configurable:true,enumerable:true,get:()=>music,set(value:any){
            state.musicAssignments++;music=value;if(value){state.musicInstances++;
                if(typeof value.play!=="function")state.seamFailure="Missing Music.play";
                value.play=async()=>{state.musicPlayCallsBlocked++;};
                if(!value.audioFiles||typeof value.audioFiles.get!=="function")state.seamFailure="Missing original Music source seam";
                else value.audioFiles.get=async()=>{state.musicLookupCallsBlocked++;return undefined;};
            }
        }});
        HTMLMediaElement.prototype.play=async()=>{state.mediaPlayCallsBlocked++;};
        AudioBufferSourceNode.prototype.start=()=>{state.bufferStartsBlocked++;};AudioBufferSourceNode.prototype.stop=()=>{};
        OscillatorNode.prototype.start=()=>{state.bufferStartsBlocked++;};OscillatorNode.prototype.stop=()=>{};
        // Required original language.mix may contain the shipping Bink menu
        // file, which the unaltered importer keeps privately in OPFS. Prevent
        // the subsequent menu player from reading/decoding its File bytes.
        const original=File.prototype.arrayBuffer;
        File.prototype.arrayBuffer=function(){if(/\.bik$/i.test(this.name)){state.binkFileReadsBlocked++;return Promise.reject(new DOMException("Silent qualification: Bink playback suppressed","AbortError"));}
            return original.call(this);};
    });
    const origin=new URL(url).origin;
    await context.route("**/*",route=>{
        const u=new URL(route.request().url());
        if((u.protocol==="http:"||u.protocol==="https:")&&u.origin!==origin){external.push(u.origin);return route.abort();}
        if(u.origin===origin&&u.pathname==="/bink/bink_decoder.wasm"){binkDecoderBlocked++;return route.abort();}
        return route.continue();
    });
    await context.routeWebSocket("**/*",ws=>{external.push("unexpected websocket:"+new URL(ws.url()).origin);ws.close();});
    const page=context.pages()[0]??await context.newPage();page.setDefaultTimeout(30000);
    page.on("pageerror",e=>pageErrors.push(redact(e.message)));
    page.on("dialog",d=>{unexpectedDialogs.push(redact(d.message()));void d.dismiss();});
    page.on("console",m=>{
        // Intentionally exclude paths, source objects, private names/inputs,
        // raw media, music spec names and arbitrary console arguments.
        const text=m.text();
        if(/^(?:\[GameResImporter\] Starting import process|Checking integrity of mix files|Mixes are valid\.|\[GameRes\] UI resource initialization completed|\[Gui\] Audio system initialization completed|\[GameRes\] Map-list)/.test(text))console.log(label,text.slice(0,200));
        if(m.type()==="error"&&!/Silent qualification: Bink playback suppressed|Bink playback failed|Failed to load resource: the server responded with a status of 404/.test(text))console.log(label,"console error",redact(text));
    });
    const r=await page.goto(url,{waitUntil:"domcontentloaded",timeout:60000});assert.ok(r?.ok());
    assert.equal(r!.headers()["cross-origin-opener-policy"],"same-origin");assert.equal(r!.headers()["cross-origin-embedder-policy"],"require-corp");
    assert.deepEqual(await page.evaluate(()=>({secure:isSecureContext,isolated:crossOriginIsolated,opfs:typeof navigator.storage?.getDirectory==="function"})),{secure:true,isolated:true,opfs:true});
    return page;
}
async function waitHome(page:Page,label:string){
    const receipt=await page.waitForFunction(()=>{
        const box=document.querySelector(".basic-error-box");if(box&&box.getBoundingClientRect().width)return {failure:(box.textContent??"").slice(0,400)};
        const d=(window as any).__ra2debug,c=d?.mainMenuController;
        if(c?.getCurrentScreenType?.()===0&&c.mainMenu?.sidebarButtonsRawConfigs?.length)return {home:true};return false;
    },undefined,{timeout:900_000,polling:500});
    const state:any=await receipt.jsonValue();await receipt.dispose();if(state.failure)throw Error(label+" setup/import: "+redact(state.failure));
    assert.ok(state.home);assert.equal(await page.getByRole("button",{name:"Select folder...",exact:true}).count(),0);
    const active=await page.evaluate(()=>{const d=(window as any).__ra2debug;return {selection:d?.contentSelection?.id,profile:d?.contentSelection?.profileId,profileDescriptor:d?.profile?.id};});
    console.log(label,"actual production home reached",JSON.stringify(active));return active;
}
async function silenceReceipt(page:Page,label:string){
    const state=await page.evaluate(()=>(window as any).__portableOwnedSilence);
    assert.ok(state);assert.ok(state.audioSystemAssignments&&state.musicAssignments,`${label} silent production instance seam was not installed`);
    assert.equal(state.seamFailure,null);assert.equal(state.musicFileCallsBlocked,0,"Unexpected music file reached audio player");
    assert.equal(state.musicLookupCallsBlocked,0,"Unexpected theme lookup despite silent music play seam");
    console.log(label,"actual silent presentation seam",JSON.stringify(state));
}
async function storageReceipt(page:Page,label:string){
    const state=await page.evaluate(async({expectedFiles,map})=>{
        const root=await navigator.storage.getDirectory(),files=[];
        for(const expected of expectedFiles){
            const segments=expected.name.split("/"),leaf=segments.pop()!,directory=await (async()=>{
                let d=root;for(const segment of segments)d=await d.getDirectoryHandle(segment);return d;})();
            const entries=new Map<string,FileSystemHandle>();for await(const [name,h] of (directory as any).entries())entries.set(name.toLowerCase(),h);
            const normal=entries.get(leaf);
            if(normal?.kind==="file"){
                const f=await (normal as FileSystemFileHandle).getFile();let digest:string|undefined;
                if(expected.digest){const bytes=await f.arrayBuffer();digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");}
                files.push({name:expected.name,bytes:f.size,parts:1,digest});continue;
            }
            const parts=[...entries].filter(([name,h])=>h.kind==="file"&&new RegExp("^"+leaf.replace(/\./g,"\\.")+"\\.part[0-9]+$").test(name)).sort(([a],[b])=>a.localeCompare(b));
            let bytes=0;for(let i=0;i<parts.length;i++){
                if(parts[i][0]!==leaf+".part"+String(i).padStart(3,"0"))throw Error("Unexpected imported split sequence");
                bytes+=(await (parts[i][1] as FileSystemFileHandle).getFile()).size;
            }
            files.push({name:expected.name,bytes,parts:parts.length});
        }
        const named=files.find(f=>f.name===map.mapName);if(!named?.digest)throw Error("Imported exact original MO loose map missing from OPFS");
        let nestedMenuPersisted=false;try{await root.getFileHandle("ra2ts_l.bik");nestedMenuPersisted=true;}catch{}
        return {files,mapBytes:named.bytes,mapDigest:named.digest,nestedMenuPersisted};
    },{expectedFiles,map});
    assert.deepEqual(state.files.map(({name,bytes,digest})=>({name,bytes,digest})),expectedFiles.map(({name,bytes,digest})=>({name,bytes,digest})));
    assert.equal(state.mapBytes,map.bytes);assert.equal(state.mapDigest,map.digest);
    console.log(label,"OPFS exact imported MO archives and catalog/map content",JSON.stringify({files:state.files.map(f=>({name:f.name,bytes:f.bytes,parts:f.parts})),
        verifiedLooseHashes:state.files.filter(f=>f.digest).length,mapBytes:state.mapBytes,nestedMenuPersisted:state.nestedMenuPersisted}));return state;
}
async function selectBuiltinMoIfNeeded(page:Page,active:{selection?:string;profile?:string}){
    if(active.profile==="mental-omega"&&active.selection==="builtin:mental-omega")return "cold-autodetected";
    console.log("Cold combined root did not auto-select MO, inspecting ordinary Mods library row",JSON.stringify(active));
    await page.evaluate(()=> (window as any).__ra2debug.mainMenuController.goToScreen(11));
    await page.waitForFunction(()=>{const c=(window as any).__ra2debug?.mainMenuController,s=c?.getCurrentScreen();return c?.getCurrentScreenType?.()===11&&s.availableMods?.some((m:any)=>m.id==="builtin:mental-omega");},undefined,{timeout:120000,polling:250});
    const row=await page.evaluate(async()=>{
        const c=(window as any).__ra2debug.mainMenuController,s=c.getCurrentScreen(),m=s.availableMods.find((v:any)=>v.id==="builtin:mental-omega");
        if(!m?.supported||!m.isInstalled())throw Error("Actual built-in Mental Omega row is not installed and ready");
        const result={id:m.id,name:m.name,supported:m.supported,installed:m.isInstalled()};await s.handleSelectMod(m,false);return result;
    });console.log("Actual normal Mods installed row",JSON.stringify(row));
    await page.evaluate(()=>{const c=(window as any).__ra2debug.mainMenuController,s=c.getCurrentScreen(),b=c.mainMenu.sidebarButtonsRawConfigs.find((v:any)=>v.label===s.strings.get("GUI:LoadMod"));
        if(!b||b.disabled)throw Error("Actual normal built-in MO Load control unavailable");void b.onClick();});
    await page.waitForFunction(()=>{const d=(window as any).__ra2debug;return d?.mainMenuController?.getCurrentScreenType?.()===0&&d.contentSelection?.id==="builtin:mental-omega"&&d.contentSelection?.profileId==="mental-omega";},undefined,{timeout:600000,polling:500});
    return "normal-mods-ready-row-load";
}
async function configureMatch(page:Page){
    // Normal production menu router and lobby controls, not constructor names
    // (minification may rename classes), no map/file injection.
    await page.evaluate(()=> (window as any).__ra2debug.mainMenuController.goToScreen(1));
    await page.waitForFunction(()=>{const d=(window as any).__ra2debug,c=d?.mainMenuController,s=c?.getCurrentScreen();return c?.getCurrentScreenType?.()===1&&typeof s?.buildFormProps==="function"&&typeof d.skirmishLobby?.startGame==="function";},undefined,{timeout:180_000,polling:250});
    await page.evaluate(()=>{const c=(window as any).__ra2debug.mainMenuController,s=c.getCurrentScreen();const b=c.mainMenu.sidebarButtonsRawConfigs.find((v:any)=>v.label===s.strings.get("GUI:ChooseMap"));if(!b||b.disabled)throw Error("Actual Choose Map control missing");return b.onClick();});
    await page.waitForFunction(()=>{const c=(window as any).__ra2debug.mainMenuController,s=c.getCurrentScreen();return c.getCurrentScreenType()===7&&s.form&&typeof s.computeAvailableMaps==="function"&&s.allMaps?.length;},undefined,{timeout:180000,polling:250});
    const catalog=await page.evaluate(name=>{const s=(window as any).__ra2debug.mainMenuController.getCurrentScreen(),found=s.computeAvailableMaps().find((m:any)=>m.mapName.toLowerCase()===name&&m.maxSlots>=2);if(!found)throw Error("Actual installed MO map not in selected mode catalog");s.handleSelectMap(found.mapName,true);return {map:found.mapName,slots:found.maxSlots};},map.mapName);
    await page.waitForFunction(name=>{const d=(window as any).__ra2debug;const opts=d.skirmishLobby?.gameOpts;return d.mainMenuController.getCurrentScreenType()===1&&opts?.mapName.toLowerCase()===name.mapName&&opts.mapDigest?.toLowerCase()===name.crc&&opts.mapSizeBytes===name.bytes;},{mapName:map.mapName,crc:map.crc,bytes:map.bytes},{timeout:180000,polling:250});
    const lobby=await page.evaluate(({expectedCrc,expectedBytes})=>{
        const d=(window as any).__ra2debug,s=d.mainMenuController.getCurrentScreen(),props=()=>s.buildFormProps();
        const human=props().availablePlayerCountries.find((v:string)=>v.toLowerCase()==="guild2"),ai=props().availablePlayerCountries.find((v:string)=>v.toLowerCase()==="pacific");
        if(!human||!ai)throw Error("Actual Foehn and Pacific Front country roster not available");
        props().playerSlots.forEach((slot:any,i:number)=>{if(slot&&i>1)props().onSlotChange(2,i);});props().onSlotChange(3,1,2);
        props().onCountrySelect(human,0);props().onCountrySelect(ai,1);props().onStartPosSelect(0,0);props().onStartPosSelect(1,1);
        props().onChangeCredits(10000);props().onChangeUnitCount(0);props().onChangeGameSpeed(5);props().onToggleShortGame(true);props().onToggleCratesAppear(false);props().onToggleSuperWeapons(false);
        const opts=s.pregameController.getGameOpts(),form=props();
        if(opts.unitCount!==0||opts.credits!==10000||opts.mapDigest?.toLowerCase()!==expectedCrc||opts.mapSizeBytes!==expectedBytes||
            opts.humanPlayers.filter(Boolean).length!==1||opts.aiPlayers.filter(Boolean).length!==1||opts.humanPlayers[0].startPos!==0||opts.aiPlayers[1]?.startPos!==1||
            form.playerSlots[0].country!==human||form.playerSlots[1].country!==ai)throw Error("Actual MO lobby did not bind exact installed map and requested local players");
        return {map:opts.mapName,crc:opts.mapDigest,mapBytes:opts.mapSizeBytes,mode:opts.gameMode,human,ai,credits:opts.credits,start:[0,1]};
    },{expectedCrc:map.crc,expectedBytes:map.bytes});console.log("Actual production installed named MO lobby",JSON.stringify({catalog,lobby}));
    await page.evaluate(()=>{(window as any).__ra2debug.skirmishLobby.startGame();});
    await page.waitForFunction(()=>{const d=(window as any).__ra2debug;return d?.game?.currentTick>5&&d.localPlayer&&d.gameScreen?.replay&&d.actionsApi;},undefined,{timeout:300000,polling:250});
}
async function gameplay(page:Page){
    const start=await page.evaluate(({name,crc,bytes,expected})=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,opts=g.gameOpts;
        if(d.matchContent?.profile!=="mental-omega"||d.matchContent?.engine!==4||d.matchContent?.mod!==null||g.campaignMode||p.isAi||p.country.id.toLowerCase()!=="guild2"||
            opts.mapName.toLowerCase()!==name||opts.mapDigest.toLowerCase()!==crc||opts.mapSizeBytes!==bytes)throw Error("Wrong live production MO installation/map identity");
        const mcv=p.getOwnedObjects().find((v:any)=>v.isSpawned&&g.rules.general.baseUnit.includes(v.name)&&v.rules.deploysInto==="FACNST"),ai=g.getCombatants().find((v:any)=>v.isAi&&v.country.id.toLowerCase()==="pacific");
        if(!mcv||!ai||p.getOwnedObjects().some((o:any)=>o.isBuilding())||mcv.isDestroyed)throw Error("No clean actual MO MCV-only world against Pacific AI");
        const r=g.rules.getObject("KNIGHT",3),winner=d.vfs?.explain("rulesmo.ini")?.winner;
        if(!winner||!([winner.archive,...winner.provenance].some((v:string)=>/expandmo99\.mix/i.test(v)))||r.cost!==expected.cost||r.strength!==expected.hp||r.primary!==expected.primary||
            r.occupyWeapon!==expected.garrison||r.prerequisite.length!==1||r.prerequisite[0]!=="FABARR"||p.production.isAvailableForProduction(r))
            throw Error("Named actual MO rules/original installed provenance/initial prerequisite do not match the owner source");
        return {tick:g.currentTick,profile:d.matchContent.profile,engine:d.matchContent.engine,map:opts.mapName,crc:opts.mapDigest,bytes:opts.mapSizeBytes,
            worldObjects:g.world.getAllObjects().length,mcv:{id:mcv.id,name:mcv.name,tile:[mcv.tile.rx,mcv.tile.ry],hp:mcv.healthTrait.getHitPoints()},player:g.getPlayerNumber(p),country:p.country.id,
            ai:{slot:ai.playerListIndex,country:ai.country.id},named:{name:r.name,cost:r.cost,hp:r.strength,primary:r.primary,garrison:r.occupyWeapon,prerequisite:r.prerequisite,locked:true,archive:winner.archive}};
    },{name:map.mapName,crc:map.crc,bytes:map.bytes,expected:source.named});console.log("Actual production imported named MO world",JSON.stringify(start));
    const move=await page.evaluate(id=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,u=g.getObjectById(id),from=u.tile,worker=g.getConstructionWorker(p);
        for(let ring=2;ring<=7;ring++)for(let dy=-ring;dy<=ring;dy++)for(let dx=-ring;dx<=ring;dx++){
            if(Math.max(Math.abs(dx),Math.abs(dy))!==ring)continue;
            const t=g.map.tiles.getByMapCoords(from.rx+dx,from.ry+dy);
            if(t&&g.map.mapBounds.isWithinBounds(t)&&t.z===from.z&&!g.map.tileOccupation.getObjectsOnTile(t).length&&
                g.map.terrain.getPassableSpeed(t,u.rules.speedType,!!u.onBridge,false)>0&&worker.canPlaceAt(u.rules.deploysInto,t,{ignoreObjects:[u],ignoreAdjacent:true})){
                const result={from:[from.rx,from.ry],to:[t.rx,t.ry],tick:g.currentTick,count:d.gameScreen.replay.actionRecords.length};
                d.actionsApi.orderUnits([id],0,t.rx,t.ry);return result;
            }
        }
        throw Error("No actual nearby passable/deployable Foehn MCV destination");
    },start.mcv.id);
    const moved=await page.waitForFunction(({start,move})=>{
        const d=(window as any).__ra2debug,g=d?.game,p=d?.localPlayer,u=g?.getObjectById(start.mcv.id);
        if(!g||p?.defeated||g.status===2||!u?.isSpawned||u.isDestroyed)throw Error("MCV/match lost during actual ordinary movement");
        if(u.tile.rx!==move.to[0]||u.tile.ry!==move.to[1]||!u.unitOrderTrait?.isIdle())return false;
        let selectionTick:number|undefined,orderTick:number|undefined;
        for(const record of d.gameScreen.replay.actionRecords.slice(move.count)){
            if(record.playerId!==start.player||record.tick<move.tick||!(record.data instanceof Uint8Array))continue;
            const b=new DataView(record.data.buffer,record.data.byteOffset,record.data.byteLength);
            if(record.actionType===8&&record.data.byteLength===4&&b.getUint32(0,true)===start.mcv.id)selectionTick=record.tick;
            if(record.actionType===9&&record.tick===selectionTick&&record.data.byteLength===6&&record.data[0]===0&&record.data[1]===2&&
                b.getUint16(2,true)===move.to[0]&&b.getUint16(4,true)===move.to[1])orderTick=record.tick;
        }
        if(orderTick===undefined||g.currentTick<=orderTick)return false;
        return {tick:g.currentTick,orderTick,tile:[u.tile.rx,u.tile.ry],hp:u.healthTrait.getHitPoints()};
    },{start,move},{timeout:90000,polling:100});console.log("Actual MO ordinary exact FMCV move",JSON.stringify({command:move,arrived:await moved.jsonValue()}));
    const observation=await page.evaluateHandle(id=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,u=g.getObjectById(id),receipt={from:u,recordCount:d.gameScreen.replay.actionRecords.length,tick:g.currentTick,event:null as any,stop:()=>{}};
        const stop=g.events.subscribe(6,(e:any)=>{if(e.from===u&&e.to?.name==="FACNST"&&e.to.owner===p)receipt.event={from:e.from.id,to:e.to.id,tick:g.currentTick};});receipt.stop=stop;
        d.actionsApi.orderUnits([id],10);return receipt;
    },start.mcv.id);
    try{
        const result=await page.waitForFunction(({o,start})=>{
            const d=(window as any).__ra2debug,g=d?.game,p=d?.localPlayer;if(!g||p?.defeated||g.status===2)throw Error("Match ended during actual Foehn MCV deployment");
            if(!o.event)return false;const yard=g.getObjectById(o.event.to);
            if(!yard?.isSpawned||yard.isDestroyed||yard.owner!==p||yard.name!=="FACNST"||yard.factoryTrait?.type!==1||o.from.replacedBy!==yard||o.from.isSpawned)return false;
            let selectionTick:number|undefined,orderTick:number|undefined;
            for(const r of d.gameScreen.replay.actionRecords.slice(o.recordCount)){
                if(r.playerId!==start.player||r.tick<o.tick||!(r.data instanceof Uint8Array))continue;
                const b=new DataView(r.data.buffer,r.data.byteOffset,r.data.byteLength);
                if(r.actionType===8&&r.data.byteLength===4&&b.getUint32(0,true)===start.mcv.id)selectionTick=r.tick;
                if(r.actionType===9&&r.tick===selectionTick&&r.data.byteLength===2&&r.data[0]===10&&r.data[1]===0)orderTick=r.tick;
            }
            if(orderTick===undefined||orderTick>o.event.tick)return false;
            return {tick:g.currentTick,orderTick,morphTick:o.event.tick,from:o.event.from,yard:yard.id,name:yard.name,position:[yard.tile.rx,yard.tile.ry],hp:yard.healthTrait.getHitPoints(),factoryType:yard.factoryTrait.type};
        },{o:observation,start},{timeout:90000,polling:100});console.log("PASS actual production ordinary MO FMCV→FACNST construction yard",JSON.stringify(await result.jsonValue()));
    }finally{await observation.evaluate(o=>o.stop()).catch(()=>{});await observation.dispose();}
    // Actual installed named rules and ordinary production eligibility. This
    // operator check does not pretend to have bought or fired the Knightframe;
    // the separate previously completed named gameplay qualification did that.
    const offered=await page.waitForFunction(()=>{
        const d=(window as any).__ra2debug,g=d?.game,p=d?.localPlayer;if(!g||p?.defeated||g.status===2)throw Error("Actual MO match lost after deployment");
        const objects=p.getOwnedObjects(),yard=objects.find((o:any)=>o.name==="FACNST"&&o.isSpawned&&!o.isDestroyed);
        if(!yard||yard.healthTrait.getHitPoints()!==2500)return false;
        const production=p.production,items=d.gameScreen.playerUi.sidebarModel.tabs.flatMap((t:any)=>t.items);
        const names=["FATRAP","FABARR"];
        if(!names.every(name=>production.isAvailableForProduction(g.rules.getObject(name,2))&&items.some((v:any)=>v.target?.rules?.name===name&&!v.disabled)))return false;
        const knight=g.rules.getObject("KNIGHT",3);if(production.isAvailableForProduction(knight))throw Error("Knightframe unexpectedly available before actual barracks");
        return {tick:g.currentTick,yard:yard.id,hp:yard.healthTrait.getHitPoints(),offered:names,knightLocked:true};
    },undefined,{timeout:45000,polling:100});console.log("Actual installed MO ordinary Foehn base offers and locked named infantry",JSON.stringify(await offered.jsonValue()));
}
async function run(){
    for(const f of expectedFiles){const target=resolve(staging,f.sourceName);await mkdir(dirname(target),{recursive:true});await link(resolve(ownerDir,f.sourceName),target);}
    console.log("Exact engine-only portable source",manifest.source_sha,"private combined MO source version",source.version,"allowlisted data members",expectedFiles.length,"total bytes",sourceBytes);
    const url=await start(0),port=Number(new URL(url).port),page=await open(url,"initial");
    assert.equal((await fetch(new URL("/gameres/manifest.json",url))).status,404);
    const [picker]=await Promise.all([page.waitForEvent("filechooser"),page.getByRole("button",{name:"Select folder...",exact:true}).click()]);
    assert.ok(await picker.element().evaluate(el=>el instanceof HTMLInputElement&&el.webkitdirectory));
    console.log("Actual production Select folder picker accepted normal directory control");
    await picker.setFiles(staging);console.log("Selected private folder through actual webkitdirectory file chooser");
    const initial=await waitHome(page,"initial");assert.ok(["ra2","yr","mental-omega"].includes(initial.profile));await silenceReceipt(page,"initial");const first=await storageReceipt(page,"initial");
    await closeProfile();await stop();console.log("Initial real imported browser profile and launcher cleanly closed");
    const reopened=await start(port);assert.equal(reopened,url,"Storage origin changed on restart");
    const cold=await open(reopened,"cold");const active=await waitHome(cold,"cold");
    const selectionRoute=await selectBuiltinMoIfNeeded(cold,active);await silenceReceipt(cold,"cold");const second=await storageReceipt(cold,"cold");assert.deepEqual(second,first);console.log("Actual cold builtin MO selection route",selectionRoute);
    console.log("PASS actual combined MO OPFS persistence and normal builtin selection without another import chooser");
    await configureMatch(cold);await gameplay(cold);await silenceReceipt(cold,"after-match");
    assert.deepEqual(pageErrors,[]);assert.deepEqual(external,[]);assert.deepEqual(unexpectedDialogs,[]);
    console.log("PASS exact delivered portable named MO import/restart/operator gameplay",manifest.source_sha,"no external requests/websockets/pageerrors; Bink decoder fallback blocks",binkDecoderBlocked);
}
// The full combined installation is large. Retain strict bounded phase
// timeouts and abort/clean up the real private browser if sustained memory
// pressure threatens the computer rather than forcing an OOM or partial pass.
try{
    const pressure=new Promise<never>((_,reject)=>{
        memoryTimer=setInterval(()=>{
            if(pressureReadBusy)return;pressureReadBusy=true;
            void availableMemory().then(bytes=>{lowMemorySamples=bytes<1024*1024*1024?lowMemorySamples+1:0;
                if(lowMemorySamples>=3)reject(Error("SAFE ABORT: sustained available memory below 1,024 MiB during actual MO import/gameplay; no full pass"));
            }).catch(()=>{}).finally(()=>{pressureReadBusy=false;});
        },1000);
    });
    await Promise.race([run(),pressure]);
}finally{if(memoryTimer)clearInterval(memoryTimer);try{await stop();}finally{try{await closeProfile();}finally{await rm(staging,{recursive:true,force:true});await rm(profile,{recursive:true,force:true});}}}
