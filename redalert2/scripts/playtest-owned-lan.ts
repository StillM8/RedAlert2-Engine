/** Explicit, private, silent owned-stock RA2 two-browser source rehearsal.
 * See docs/OWNED_STOCK_LAN_REHEARSAL.md. Never runs by default or ships data.
 * Ordinary GameScreen/real lockstep only; no fixture worlds, forced ticks,
 * synthetic actors, resource/state edits, screenshots, or external services.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';
import { chromium, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { startRetailSource } from './playtest-retail-source';
import { startLanRelay } from './lan-relay';
import { buildOwnedStructure, clickCameo } from './playtest-mo-units';
import { exerciseOwnedGroundCompetition } from './playtest-owned-lan-competitive';
import { MainMenuScreenType } from '../src/gui/screen/ScreenType';
import { ObjectType } from '../src/engine/type/ObjectType';
import { OrderType } from '../src/game/order/OrderType';
import { ActionType } from '../src/game/action/ActionType';
import { UpdateType } from '../src/game/action/UpdateQueueAction';
import { QueueStatus } from '../src/game/player/production/ProductionQueue';
import { BuildStatus } from '../src/game/gameobject/BuildStatus';
import { EventType } from '../src/game/event/EventType';
import { GameStatus } from '../src/game/Game';

const START_MIB = 6144, SECOND_MIB = 3584, MATCH_MIB = 2560, ABORT_MIB = 1536;
const WAIT = { timeout:180_000, polling:125 } as const;
const BOOT = { timeout:300_000, polling:250 } as const;
const SLOW_PHASE = { timeout:420_000, polling:125 } as const;
const names = ['BlueQA','AmberQA'] as const;
function availableMiB(): number {
    // Linux cloud host MemAvailable is a conservative planning/abort signal,
    // not a promise of renderer heap capacity or protection against spikes.
    const m = /^MemAvailable:\s+(\d+) kB$/m.exec(readFileSync('/proc/meminfo','utf8'));
    if (!m) throw new Error('This memory-bounded qualification requires Linux MemAvailable.');
    return Math.floor(Number(m[1])/1024);
}
function requireMemory(phase:string, floor:number): number {
    const available=availableMiB();
    if(available<floor)throw Error(`Owned LAN memory gate stopped at ${phase}: ${available} MiB available; requires ${floor} MiB. No two-renderer result established.`);
    console.log(`Owned LAN memory ${phase}: ${available} MiB available (floor ${floor})`);
    return available;
}
function git(...args:string[]):string {return execFileSync('git',args,{cwd:resolve(import.meta.dir,'../..'),encoding:'utf8'}).trim();}
function settings() {
    if(process.env.PLAYTEST_RETAIL_LAN!== '1')throw Error('Opt in with PLAYTEST_RETAIL_LAN=1; see docs/OWNED_STOCK_LAN_REHEARSAL.md.');
    if(process.env.PLAYTEST_RETAIL_PROFILE && process.env.PLAYTEST_RETAIL_PROFILE!=='ra2') throw Error('This separate two-browser qualification is stock RA2 only.');
    const sha=git('rev-parse','HEAD');
    if(process.env.PLAYTEST_LAN_SOURCE_SHA!==sha || !/^[a-f0-9]{40}$/.test(sha))throw Error('PLAYTEST_LAN_SOURCE_SHA must equal the exact checked-out source commit.');
    try{git('diff','--quiet','HEAD','--');}catch{throw Error('Commit tracked source changes before exact-source LAN qualification.');}
    const map=process.env.PLAYTEST_LAN_MAP?.trim();
    if(!map || !/^[a-z0-9_-]+\.map$/i.test(map))throw Error('PLAYTEST_LAN_MAP must explicitly name an installed original two-slot map.');
    const path=process.env.PLAYTEST_RETAIL_DIR;
    if(!path || !isAbsolute(path))throw Error('Provide a private, owner-authorized absolute PLAYTEST_RETAIL_DIR outside the source checkout.');
    let root:string;try{root=realpathSync(path);}catch{throw Error('The private owned stock directory is unavailable.');}
    const repo=realpathSync(resolve(import.meta.dir,'../..')),rel=relative(repo,root);
    if(rel==='' || (!rel.startsWith('..'+(process.platform==='win32'?'\\':'/')) && rel!=='..' && !isAbsolute(rel)))
        throw Error('Owned game data must remain outside the source checkout.');
    const url=new URL(process.env.PLAYTEST_URL??'http://127.0.0.1:4000/');
    if(url.protocol!=='http:' || !['127.0.0.1','localhost'].includes(url.hostname) || url.pathname!=='/' || url.search || url.hash || url.username || url.password)
        throw Error('Use an ordinary loopback HTTP Vite development origin (no content override/query).');
    const expectedMapSha=process.env.PLAYTEST_LAN_EXPECTED_MAP_SHA256;
    if(expectedMapSha!==undefined && !/^[a-f0-9]{64}$/.test(expectedMapSha))throw Error('Expected map SHA-256 must be 64 lowercase hexadecimal characters.');
    const scope=process.env.PLAYTEST_LAN_SCOPE??'full';
    if(scope!=='full'&&scope!=='movement'&&scope!=='movement-plant'&&scope!=='move-deploy-surrender'&&scope!=='competitive')throw Error('PLAYTEST_LAN_SCOPE must be full, movement, movement-plant, move-deploy-surrender, or competitive.');
    const startingUnits=scope==='competitive'?Number(process.env.PLAYTEST_LAN_START_UNITS??5):0;
    if(scope==='competitive'&&(!Number.isInteger(startingUnits)||startingUnits<1||startingUnits>10))throw Error('PLAYTEST_LAN_START_UNITS must be an integer from 1 to 10 for competitive scope.');
    if(scope!=='competitive'&&process.env.PLAYTEST_LAN_START_UNITS!==undefined)throw Error('PLAYTEST_LAN_START_UNITS applies only to competitive scope.');
    const lowGfx=process.env.PLAYTEST_LAN_LOW_GFX==='1';
    return {sha,buildId:`development:${sha}`,map,root,url,expectedMapSha,scope,startingUnits,lowGfx};
}
async function bounded<T>(promise:Promise<T>,ms:number,label:string):Promise<T>{
    let timer:ReturnType<typeof setTimeout>|undefined;
    try{return await Promise.race([promise,new Promise<T>((_,reject)=>{timer=setTimeout(()=>reject(Error(label+' timed out')),ms);})]);}
    finally{clearTimeout(timer);}
}
async function waitScreen(page:Page,name:string,timeout=BOOT.timeout){
    await page.waitForFunction(name=>(window as any).__ra2debug?.mainMenuController?.getCurrentScreen?.()?.constructor?.name===name,name,{timeout,polling:200});
}
async function sidebar(page:Page,label:string){
    // The real menu buttons render into canvas. Invoke the currently visible,
    // enabled authored callback, just like the existing stock playtest router.
    await page.waitForFunction(label=>{
        const c=(window as any).__ra2debug?.mainMenuController;
        return c?.mainMenu?.sidebarButtonsRawConfigs?.some((b:any)=>b.label===label&&!b.disabled);
    },label,WAIT);
    await page.evaluate(label=>{
        const c=(window as any).__ra2debug.mainMenuController;
        const b=c.mainMenu.sidebarButtonsRawConfigs.find((b:any)=>b.label===label);
        if(!b||b.disabled)throw Error('Unavailable LAN sidebar action '+label);
        b.onClick();
    },label);
}
async function visibleLowQuality(page:Page){
    const optionsLabel=await page.evaluate(()=>(window as any).__ra2debug.mainMenuController.getCurrentScreen().strings.get('GUI:Options'));
    await sidebar(page,optionsLabel);await waitScreen(page,'OptionsScreen');
    for(const [label,value] of [['Models','Low'],['Dynamic Shadows','Off'],['Frame Limit','30 FPS (Battery Saver)']]){
        const item=page.locator('fieldset .item').filter({has:page.getByText(label,{exact:true})});
        const select=item.locator('.select');await select.locator('.select-value').click();
        await select.locator('.select-layer .option').getByText(value,{exact:true}).click();
    }
    const graphics=await page.evaluate(()=>{
        const g=(window as any).__ra2debug.generalOptions.graphics;
        return {models:g.models.value,shadows:g.shadows.value,frameLimit:g.frameLimit.value};
    });
    assert.deepEqual(graphics,{models:0,shadows:0,frameLimit:30},'Visible graphics settings did not apply');
    console.log('Owned LAN ordinary visible graphics settings',JSON.stringify(graphics));
    const back=await page.evaluate(()=>(window as any).__ra2debug.mainMenuController.getCurrentScreen().strings.get('GUI:Back'));
    await sidebar(page,back);await waitScreen(page,'HomeScreen');
}
async function establishEntry(page:Page,name:string,lowGfx:boolean){
    await waitScreen(page,'HomeScreen');
    // Only dismiss ordinary OK dialogs; never accept a data/identity failure
    // or overwrite/installation decision on behalf of the test.
    if(await page.locator('.message-box').count())throw Error('Unexpected modal at stock home screen; rehearsal stopped.');
    if(lowGfx)await visibleLowQuality(page);
    await page.evaluate(route=>(window as any).__ra2debug.mainMenuController.goToScreen(route),MainMenuScreenType.LanSetup);
    await waitScreen(page,'LanSetupScreen');
    const field=page.locator('[data-lan-input="self-name"]');
    await field.fill(name,{timeout:BOOT.timeout});await field.press('Enter');
    await page.waitForFunction(name=>(window as any).__ra2debug?.lan?.meshSnapshot?.self?.name===name,name,BOOT);
}
async function selectMap(host:Page,name:string){
    await sidebar(host,'Create Room');await waitScreen(host,'MapSelScreen');
    await host.waitForFunction(()=>{
        const s=(window as any).__ra2debug.mainMenuController.getCurrentScreen();
        return s?.constructor?.name==='MapSelScreen'&&s.form&&s.allMaps?.length;
    },undefined,BOOT);
    await host.evaluate(name=>{
        const s=(window as any).__ra2debug.mainMenuController.getCurrentScreen();
        const match=s.computeAvailableMaps().find((m:any)=>m.mapName.toLowerCase()===name.toLowerCase()&&m.maxSlots===2);
        if(!match)throw Error('Requested exact two-slot map not present in the current installed stock catalog: '+name);
        s.handleSelectMap(match.mapName,true);
    },name);
    await waitScreen(host,'LanSetupScreen');
    await host.waitForFunction(name=>{
        const r=(window as any).__ra2debug?.lan?.roomSnapshot,g=r?.roomState?.gameOpts;
        return r?.isHost&&r.localMapFileReady&&g?.mapName.toLowerCase()===name.toLowerCase()&&g.mapOfficial===true&&g.maxSlots===2&&g.mapDigest&&g.mapSizeBytes>0;
    },name,BOOT);
}
/** Print truthful partial map/relay admission evidence before the next
 * renderer/phase, so a memory abort never erases what genuinely succeeded. */
async function resolvedMapPhase(page:Page,phase:string,name:string,expectedMapSha?:string){
    await page.waitForFunction(name=>{
        const d=(window as any).__ra2debug?.lan,r=d?.roomSnapshot,g=r?.roomState?.gameOpts;
        return r?.localMapFileReady&&g?.mapOfficial===true&&g.mapName.toLowerCase()===name.toLowerCase()&&g.maxSlots===2;
    },name,BOOT);
    const receipt=await page.evaluate(async()=>{
        const d=(window as any).__ra2debug,{meshSnapshot:mesh,roomSnapshot:r}=d.lan,s=r.roomState,g=s.gameOpts;
        const file=d.mainMenuController.getCurrentScreen().roomSession.getResolvedMapFile();
        if(!file || file.filename!==g.mapName || file.getSize()!==g.mapSizeBytes)throw Error('Locally resolved official map missing.');
        const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',file.getBytes())),b=>b.toString(16).padStart(2,'0')).join('');
        return {self:mesh.self.name,roomId:mesh.roomId,transport:mesh.transport,peers:mesh.directPeerCount,profileContent:s.contentIdentity,
            map:g.mapName,official:g.mapOfficial,maxSlots:g.maxSlots,crc:g.mapDigest,size:g.mapSizeBytes,sha};
    });
    assert(receipt.sha&&receipt.crc&&receipt.profileContent&&receipt.official&&receipt.maxSlots===2);
    if(expectedMapSha)assert.equal(receipt.sha,expectedMapSha,'Expected installed stock map differs before match load.');
    console.log('Owned LAN partial verified phase',JSON.stringify({phase,...receipt}));return receipt;
}
async function relayConnect(page:Page,code:string){
    await sidebar(page,'Local Relay');
    await page.locator('[data-lan-input="relay-code"]').fill(code);
    await page.locator('[data-lan-action="connect-relay"]').click();
    await page.waitForFunction(()=>{
        const d=(window as any).__ra2debug?.lan; if(document.querySelector('.lan-dialog [role="alert"]'))throw Error('Local relay modal refused admission. Verify dev source identity, code and origin.');
        return d?.meshSnapshot?.transport==='relay'&&d.meshSnapshot.isInRoom&&d.roomSnapshot?.isRoomActive;
    },undefined,WAIT);
}
async function chooseOption(page:Page,slot:number,selector:string,label:string){
    const row=page.locator('.player-slots > .player-slot').nth(slot+1), select=row.locator(selector+' .select');
    assert.equal(await select.count(),1,`missing stock slot ${selector}`);
    assert.equal(await select.evaluate(el=>el.classList.contains('disabled')),false,`stock slot ${selector} disabled`);
    await select.locator('.select-value').click();
    await select.locator('.select-layer .option').getByText(label,{exact:true}).click();
}
async function stockCountry(page:Page,slot:number){
    const info=await page.evaluate(slot=>{
        const s=(window as any).__ra2debug.mainMenuController.getCurrentScreen(),p=s.pregameController;
        const props=p.createLobbyFormProps({lobbyType:1,activeSlotIndex:slot});
        const name=props.availablePlayerCountries.find((v:string)=>v.toLowerCase()==='americans');
        if(!name)throw Error('Original Americans country not offered in this stock lobby.');
        return {id:p.getCountryIdByName(name),label:s.strings.get(props.countryUiNames.get(name)||name)};
    },slot);
    await chooseOption(page,slot,'.player-country-select',info.label);
    await page.waitForFunction(({slot,id})=>{
        const s=(window as any).__ra2debug.lan.roomSnapshot.roomState,a=s.humanAssignments.find((a:any)=>a.slotIndex===slot);
        return s.gameOpts.humanPlayers.some((h:any)=>h.name===a?.name&&h.countryId===id);
    },{slot,id:info.id},WAIT);
    return info.id as number;
}
async function setRange(page:Page,name:string,key:'Home'|'End'){
    const slider=page.locator(`input[type=range][name="${name}"]`);
    await slider.focus();await slider.press(key);
}
async function sessionOptions(host:Page,guest:Page,startingUnits=0){
    // Same stock country with separate teams and start positions. The actual
    // mounted LobbyForm controls submit host settings and guest requests.
    const hostTeams=host.locator('input[name="hostTeams"]');if(await hostTeams.count())await hostTeams.setChecked(false);
    await host.locator('input[name="cratesAppear"]').setChecked(false);
    await host.locator('input[name="superWeapons"]').setChecked(false);
    await setRange(host,'unitCount','Home');
    const count=host.locator('input[type=range][name="unitCount"]');
    for(let i=0;i<startingUnits;i++)await count.press('ArrowRight');
    assert.equal(Number(await count.inputValue()),startingUnits,'Normal stock starting-unit slider must support the requested value.');
    await setRange(host,'credits','End');
    const speed=host.locator('input[type=range][name="gameSpeed"]');await speed.focus();await speed.press('Home');for(let i=0;i<5;i++)await speed.press('ArrowRight');
    const country=await stockCountry(host,0);
    await stockCountry(guest,1);
    await chooseOption(host,0,'.player-start-pos-select','1');
    await chooseOption(host,0,'.player-team-select','A');
    await Promise.all([host,guest].map(page=>page.waitForFunction(()=>{
        const h=(window as any).__ra2debug.lan.roomSnapshot.roomState.gameOpts.humanPlayers[0];return h?.startPos===0&&h.teamId===0;
    },undefined,WAIT)));
    await chooseOption(guest,1,'.player-start-pos-select','2');
    await guest.waitForFunction(()=>{
        const h=(window as any).__ra2debug.lan.roomSnapshot.roomState.gameOpts.humanPlayers[1];return h?.startPos===1;
    },undefined,WAIT);
    await chooseOption(guest,1,'.player-team-select','B');
    await guest.waitForFunction(()=>{
        const h=(window as any).__ra2debug.lan.roomSnapshot.roomState.gameOpts.humanPlayers[1];return h?.teamId===1;
    },undefined,WAIT);
    // Available-color dropdowns exclude the opponent's selected color. Pick
    // through the real controls rather than editing assignment or world state.
    for(const [i,page] of [host,guest].entries()){
        const colorId=await page.evaluate(slot=>{
            const s=(window as any).__ra2debug.mainMenuController.getCurrentScreen(),p=s.pregameController;
            const props=p.createLobbyFormProps({lobbyType:slot===0?1:2,activeSlotIndex:slot});
            const color=props.availablePlayerColors.find((v:string)=>!!v);
            if(!color)throw Error('No ordinary selectable stock player color.');
            return p.getColorIdByName(color);
        },i);
        const select=page.locator('.player-slots > .player-slot').nth(i+1).locator('.player-color-select .select');
        await select.locator('.select-value').click();
        await select.locator('.select-layer .option.bg-color').first().click();
        await Promise.all([host,guest].map(p=>p.waitForFunction(({slot,colorId})=>{
            const s=(window as any).__ra2debug.lan.roomSnapshot.roomState,a=s.humanAssignments.find((a:any)=>a.slotIndex===slot);
            return s.gameOpts.humanPlayers.some((h:any)=>h.name===a?.name&&h.colorId===colorId&&colorId>=0);
        },{slot:i,colorId},WAIT)));
    }
    await sidebar(guest,'Ready');
    const observed=async (p:Page)=>p.evaluate(async()=>{
        const debug=(window as any).__ra2debug,{meshSnapshot:mesh,roomSnapshot:r}=debug.lan,s=r.roomState,g=s.gameOpts;
        const localMap=debug.mainMenuController.getCurrentScreen().roomSession.getResolvedMapFile();
        if(!g.mapOfficial||!localMap||localMap.filename!==g.mapName||localMap.getSize()!==g.mapSizeBytes)throw Error('Original map is not independently resolved on this LAN client.');
        const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',localMap.getBytes())),b=>b.toString(16).padStart(2,'0')).join('');
        return {roomId:mesh.roomId,transport:mesh.transport,transportPeers:mesh.directPeerCount,ready:r.localMapFileReady,
            content:s.contentIdentity,selection:s.mapSelectionId,map:g.mapName,official:g.mapOfficial,crc:g.mapDigest,size:g.mapSizeBytes,mapSha:sha,
            credits:g.credits,units:g.unitCount,speed:g.gameSpeed,crates:g.cratesAppear,superWeapons:g.superWeapons,shortGame:g.shortGame,
            humans:g.humanPlayers.map((h:any)=>({name:h.name,countryId:h.countryId,colorId:h.colorId,startPos:h.startPos,teamId:h.teamId})),
            ai:g.aiPlayers.filter(Boolean).length,members:r.members.map((m:any)=>({name:m.name,ready:m.ready,isHost:m.isHost,mapStatus:m.mapTransfer.status})),canStart:r.canStart};
    });
    await Promise.all([host,guest].map((p,i)=>p.waitForFunction(isHost=>{
        const r=(window as any).__ra2debug.lan.roomSnapshot,s=r.roomState;
        return (!isHost||r.canStart)&&s.humanAssignments.length===2&&r.localMapFileReady&&r.members.length===2&&r.members.every((m:any)=>(m.isHost||m.ready)&&m.mapTransfer.status==='complete');
    },i===0,WAIT)));
    const rows=await Promise.all([host,guest].map(observed));
    for(const r of rows){
        assert.equal(r.transport,'relay');assert.equal(r.transportPeers,1);assert.equal(r.ready,true);
        assert(r.official&&r.crc&&r.size>0&&r.content&&r.selection&&r.roomId);assert.equal(r.ai,0);
        assert.equal(r.units,startingUnits);assert(r.credits>=5000);assert.equal(r.speed,5);assert.equal(r.crates,false);assert.equal(r.superWeapons,false);
        assert.deepEqual(r.humans.map(h=>[h.name,h.countryId,h.startPos,h.teamId]),[[names[0],country,0,0],[names[1],country,1,1]]);
        assert(r.humans.every(h=>h.colorId>=0)&&r.humans[0].colorId!==r.humans[1].colorId);
    }
    const {canStart:_,...first}=rows[0],{canStart:__,...second}=rows[1];
    // Each peer's local ready/member projection can order members differently.
    const canon=(r:typeof first)=>({...r,members:r.members.slice().sort((a,b)=>a.name.localeCompare(b.name))});
    assert.deepEqual(canon(first),canon(second),'LAN admission differs before launch');
    return first;
}
async function waitLive(page:Page,name:string,startingUnits=0){
    await page.waitForFunction(({name,started})=>{
        const d=(window as any).__ra2debug,g=d?.game,l=d?.lanMatch;
        return g?.status===started&&g.currentTick>0&&d.localPlayer?.name===name&&l?.allPeersLoaded&&l.activePeerIds.length===2;
    },{name,started:GameStatus.Started},BOOT);
    return page.evaluate(async({name,building,vehicle,startingUnits})=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer;
        if(d.matchContent?.profile!=='ra2'||d.matchContent?.mod!==null||g.campaignMode||p.isAi||p.isObserver||g.getCombatants().length!==2||g.getCombatants().some((x:any)=>x.isAi||x.defeated))throw Error('Expected clean two-human stock RA2 game.');
        const mcv=p.getOwnedObjects().find((o:any)=>o.isSpawned&&o.type===vehicle&&o.rules.deploysInto?.toUpperCase()==='GACNST');
        if(!mcv||p.getOwnedObjects().some((o:any)=>o.type===building)||p.name!==name||g.gameOpts.unitCount!==startingUnits)throw Error('Expected clean Allied stock starting force and exact lobby unit count.');
        const initialForce=p.getOwnedObjects().filter((o:any)=>o.isSpawned&&!o.isDestroyed).map((o:any)=>({id:o.id,name:o.name,type:o.type,zone:o.zone,owner:g.getPlayerNumber(o.owner),cell:[o.tile.rx,o.tile.ry],hp:o.healthTrait?.getHitPoints(),maxHP:o.healthTrait?.getMaxHitPoints(),primary:o.primaryWeapon?.rules?.name}));
        if(startingUnits===0&&initialForce.length!==1)throw Error('Expected clean MCV-only stock start.');
        if(startingUnits>0&&!initialForce.some((o:any)=>o.name==='MTNK'&&o.primary==='105mm'&&o.hp===o.maxHP&&o.hp>0))throw Error('Expected actual stock Grizzly starting force from the normal unit slider.');
        const enginePath='/src/engine/Engine.ts';const {Engine}=await import(enginePath);
        const evidencePath='/src/test/helpers/OwnedMapEvidence.ts';const {verifyOwnedMapEvidence}=await import(evidencePath);
        const opts=g.gameOpts,mapEvidence=await verifyOwnedMapEvidence(opts.mapName,opts.mapDigest,opts.mapSizeBytes,d.gameScreen.debugMapFile,(filename:string)=>Engine.vfs.openFileWithRfs(filename));
        if(!opts.mapOfficial)throw Error('Custom map transfer is not permitted in this owned stock test.');
        return {profile:d.matchContent.profile,mod:d.matchContent.mod,map:opts.mapName,mapEvidence,gameId:d.lanMatch.gameId,local:name,
            playerId:g.getPlayerNumber(p),mcvId:mcv.id,...(startingUnits>0?{initialForce,shortGame:g.gameOpts.shortGame}:{}),engineVersion:d.gameScreen.replay.engineVersion,modHash:d.gameScreen.replay.modHash};
    },{name,building:ObjectType.Building,vehicle:ObjectType.Vehicle,startingUnits});
}
async function deploy(page:Page,mcvId:number){
    const before=await page.evaluate(({id,order})=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,u=g.getObjectById(id),worker=g.getConstructionWorker(p);
        if(!u?.isSpawned||u.isDestroyed||u.owner!==p||!u.unitOrderTrait?.isIdle()||u.rules.deploysInto?.toUpperCase()!=='GACNST')throw Error('Expected ordinary idle owned MCV before deploy.');
        const waypoint=u.moveTrait.currentWaypoint,tile=waypoint?.tile??u.tile;
        if(waypoint?.onBridge||!worker.canPlaceAt(u.rules.deploysInto,tile,{ignoreObjects:[u],ignoreAdjacent:true}))throw Error('Returned MCV cannot legally deploy at this location.');
        const before={playerId:g.getPlayerNumber(p),tick:g.currentTick,actions:d.gameScreen.replay.actionRecords.length,ids:p.getOwnedObjects().map((o:any)=>o.id),mcvId:id,from:[u.tile.rx,u.tile.ry]};
        d.actionsApi.orderUnits([id],order);return before;
    },{id:mcvId,order:OrderType.DeploySelected});
    const yard=await page.waitForFunction(({before,selection,order,deploy,ready})=>{
        const d=(window as any).__ra2debug,g=d?.game,p=d?.localPlayer;
        if(!g||p.defeated)throw Error('Owned MCV lost before yard.');
        const o=p.getOwnedObjects().find((v:any)=>v.name==='GACNST'&&v.isSpawned&&!v.isDestroyed&&!before.ids.includes(v.id));
        if(!o||o.buildStatus!==ready)return false;
        if(p.getOwnedObjects().some((v:any)=>v.id===before.mcvId&&v.isSpawned&&!v.isDestroyed))throw Error('Deploy left the original MCV live beside the yard.');
        const rows=d.gameScreen.replay.actionRecords.slice(before.actions).filter((r:any)=>r.playerId===before.playerId);
        const selected=rows.find((r:any)=>r.actionType===selection&&r.data.byteLength===4&&new DataView(r.data.buffer,r.data.byteOffset,r.data.byteLength).getUint32(0,true)===before.mcvId);
        const command=rows.find((r:any)=>r.actionType===order&&r.tick===selected?.tick&&r.data.byteLength===2&&r.data[0]===deploy&&r.data[1]===0);
        if(!selected||!command)throw Error('Spawned yard lacks its exact ordinary MCV selection/deploy wire.');
        const wire=(r:any)=>({tick:r.tick,playerId:r.playerId,actionType:r.actionType,data:[...r.data]});
        return {id:o.id,tick:g.currentTick,playerId:before.playerId,mcvId:before.mcvId,from:before.from,yardAt:[o.tile.rx,o.tile.ry],wire:[wire(selected),wire(command)]};
    },{before,selection:ActionType.SelectUnits,order:ActionType.OrderUnits,deploy:OrderType.DeploySelected,ready:BuildStatus.Ready},SLOW_PHASE);
    const receipt=await yard.jsonValue();console.log('Owned LAN genuine MCV deploy and ready yard',JSON.stringify(receipt));return receipt;
}
async function paidInfantry(page:Page){
    const name='E1',type=ObjectType.Infantry;
    const offered=await page.waitForFunction(({name,type})=>{
        const d=(window as any).__ra2debug,g=d?.game,p=d?.localPlayer;if(!g||p.defeated)throw Error('Stock participant lost before infantry purchase.');
        const r=g.rules.getObject(name,type);
        if(!p.production.isAvailableForProduction(r)||!d.gameScreen.playerUi.sidebarModel.tabs.flatMap((t:any)=>t.items).some((i:any)=>!i.disabled&&i.target?.rules?.name===name))return false;
        return {tick:g.currentTick,previous:p.getOwnedObjects(true).map((o:any)=>o.id),cost:r.cost,built:p.getUnitsBuilt(type),playerId:g.getPlayerNumber(p),actions:d.gameScreen.replay.actionRecords.length};
    },{name,type},WAIT);
    const before=await offered.jsonValue();
    const observation=await page.evaluateHandle(({name,type,event})=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,r=g.rules.getObject(name,type),box={rows:[] as any[],stop:()=>{}};
        box.stop=g.events.subscribe(event,(e:any)=>{
            if(e.target?.owner!==p||e.target.name!==name)return;
            const i=p.production.getQueueForObject(r).getFirst();
            if(i?.rules?.name===name)box.rows.push({id:e.target.id,tick:g.currentTick,price:i.creditsEach,paid:i.creditsSpent,progress:i.progress,paidDelivery:e.paid});
        });return box;
    },{name,type,event:EventType.FactoryProduceUnit});
    try{
        await clickCameo(page,name);
        const made=await page.waitForFunction(({box,before,name,type,action})=>{
            const d=(window as any).__ra2debug,g=d?.game,p=d?.localPlayer;if(!g||p.defeated)throw Error('Stock participant lost before infantry delivery.');
            const e=box.rows.find((v:any)=>!before.previous.includes(v.id));if(!e)return false;
            const u=g.getObjectById(e.id);
            if(!u?.isSpawned||u.isDestroyed||u.owner!==p||u.name!==name||e.progress!==1||!e.paidDelivery||e.price!==e.paid||e.price!==before.cost||e.price<=0||p.getUnitsBuilt(type)<=before.built||
               !d.gameScreen.replay.actionRecords.slice(before.actions).some((r:any)=>r.actionType===action&&r.playerId===before.playerId))throw Error('Unproven owned paid infantry delivery.');
            return {...e,name,playerId:before.playerId,creditBalance:p.credits};
        },{box:observation,before,name,type,action:ActionType.UpdateQueue},WAIT);
        return await made.jsonValue();
    }finally{await observation.evaluate(box=>box.stop()).catch(()=>{});await observation.dispose();}
}
async function moveOwnedGroundUnit(page:Page,id:number,returnTo?:number[]){
    await page.waitForFunction(id=>{
        const d=(window as any).__ra2debug,u=d.game.getObjectById(id);return u?.isSpawned&&!u.isDestroyed&&u.unitOrderTrait?.isIdle()&&!d.localPlayer.getOwnedObjects().some((b:any)=>b.factoryTrait?.deliveringUnit===u);
    },id,SLOW_PHASE);
    const order=await page.evaluate(({id,move,returnTo})=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,u=g.getObjectById(id);
        if(!u?.isSpawned||u.isDestroyed||u.owner!==p)throw Error('Expected ordinary owned ground unit.');
        const from=u.tile,shroud=g.mapShroudTrait.getPlayerShroud(p);
        const eligible=(t:any)=>t&&g.map.mapBounds.isWithinBounds(t)&&t.z===from.z&&!shroud.isShrouded(t,0)&&!g.map.tileOccupation.getObjectsOnTile(t).length&&
            g.map.terrain.getPassableSpeed(t,u.rules.speedType,!!u.isInfantry?.(),!!u.onBridge)>0;
        let t:any;
        if(returnTo)t=g.map.tiles.getByMapCoords(returnTo[0],returnTo[1]);
        else for(let ring=2;ring<=5&&!t;ring++)for(let dy=-ring;dy<=ring&&!t;dy++)for(let dx=-ring;dx<=ring&&!t;dx++){
            if(Math.max(Math.abs(dx),Math.abs(dy))!==ring)continue;
            const candidate=g.map.tiles.getByMapCoords(from.rx+dx,from.ry+dy);if(eligible(candidate))t=candidate;
        }
        if(!eligible(t))throw Error('No nearby visible passable ordinary ground destination.');
        const start={from:[from.rx,from.ry],to:[t.rx,t.ry],tick:g.currentTick,actions:d.gameScreen.replay.actionRecords.length,playerId:g.getPlayerNumber(p)};
        d.actionsApi.orderUnits([id],move,t.rx,t.ry);return start;
    },{id,move:OrderType.Move,returnTo});
    const moved=await page.waitForFunction(({id,order,action,selection,move})=>{
        const d=(window as any).__ra2debug,g=d.game,u=g.getObjectById(id);
        if(!u?.isSpawned||u.isDestroyed||u.owner!==d.localPlayer)throw Error('Owned ground unit lost during ordinary movement.');
        if(u.tile.rx!==order.to[0]||u.tile.ry!==order.to[1]||!u.unitOrderTrait.isIdle())return false;
        const rows=d.gameScreen.replay.actionRecords.slice(order.actions).filter((r:any)=>r.playerId===order.playerId);
        const selected=rows.find((r:any)=>r.actionType===selection&&r.data.byteLength===4&&new DataView(r.data.buffer,r.data.byteOffset,r.data.byteLength).getUint32(0,true)===id);
        const command=rows.find((r:any)=>{
            if(r.actionType!==action||r.data.byteLength<6||r.data[0]!==move||r.data[1]<2||r.tick!==selected?.tick)return false;
            const v=new DataView(r.data.buffer,r.data.byteOffset,r.data.byteLength);return v.getUint16(2,true)===order.to[0]&&v.getUint16(4,true)===order.to[1];
        });
        if(!selected||!command)throw Error('Arrival lacks its exact ordinary player selection + destination wire command.');
        const wire=(r:any)=>({tick:r.tick,playerId:r.playerId,actionType:r.actionType,data:[...r.data]});
        return {id,name:u.name,arrived:g.currentTick,...order,wire:[wire(selected),wire(command)]};
    },{id,order,action:ActionType.OrderUnits,selection:ActionType.SelectUnits,move:OrderType.Move},SLOW_PHASE);
    return await moved.jsonValue();
}
/** Optional one-plant phase only after genuine movement/checkpoint evidence.
 * Longer wall-clock wait for slow software renderers; no forced turns. */
async function paidOnePlant(page:Page,yardId:number){
    const name='GAPOWR',beforeHandle=await page.waitForFunction(({name,building})=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,r=g.rules.getObject(name,building),q=p.production.getQueueForObject(r);
        if(p.defeated)throw Error('Player lost before plant offer');
        if(!p.production.isAvailableForProduction(r)||!d.gameScreen.playerUi.sidebarModel.tabs.flatMap((t:any)=>t.items).some((i:any)=>!i.disabled&&i.target?.rules?.name===name))return false;
        return {tick:g.currentTick,cost:r.cost,credits:p.credits,actions:d.gameScreen.replay.actionRecords.length,playerId:g.getPlayerNumber(p),queueType:q.type,technoIndex:r.index,objectType:r.type,ids:p.getOwnedObjects().map((o:any)=>o.id),built:p.getUnitsBuilt(building),power:d.gameScreen.playerUi.sidebarModel.powerGenerated};
    },{name,building:ObjectType.Building},WAIT),before=await beforeHandle.jsonValue();
    await clickCameo(page,name);
    await page.waitForFunction(({name,building,before,action})=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,q=p.production.getQueueForObject(g.rules.getObject(name,building)),i=q.getFirst();
        return i?.rules?.name===name&&d.gameScreen.replay.actionRecords.slice(before.actions).some((a:any)=>a.playerId===before.playerId&&a.actionType===action);
    },{name,building:ObjectType.Building,before,action:ActionType.UpdateQueue},WAIT);
    const admitted=await page.evaluate(async({name,before,building,action,add})=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,q=p.production.getQueueForObject(g.rules.getObject(name,building));
        const file='/src/test/helpers/OwnedQueueAdmissionEvidence.ts',{findOwnedQueueAdmissionTick}=await import(file);
        const tick=findOwnedQueueAdmissionTick(d.gameScreen.replay.actionRecords.slice(before.actions),{playerId:before.playerId,minimumTick:before.tick,actionType:action,queueType:before.queueType,updateType:add,technoIndex:before.technoIndex,objectType:before.objectType,quantity:1});
        if(tick===undefined||q.getFirst()?.rules?.name!==name)throw Error('Missing exact owned stock plant queue command.');
        const record=d.gameScreen.replay.actionRecords.slice(before.actions).find((r:any)=>findOwnedQueueAdmissionTick([r],{playerId:before.playerId,minimumTick:before.tick,actionType:action,queueType:before.queueType,updateType:add,technoIndex:before.technoIndex,objectType:before.objectType,quantity:1})===tick);
        if(!record)throw Error('Missing exact paid queue replay bytes.');
        return {tick,playerId:before.playerId,price:q.getFirst().creditsEach,wire:{tick:record.tick,playerId:record.playerId,actionType:record.actionType,data:[...record.data]}};
    },{name,before,building:ObjectType.Building,action:ActionType.UpdateQueue,add:UpdateType.Add});
    console.log('Owned LAN exact optional plant queue admitted',JSON.stringify(admitted));
    let ready;
    try{const value=await page.waitForFunction(({name,before,building,ready})=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,q=p.production.getQueueForObject(g.rules.getObject(name,building)),i=q.getFirst();
        if(p.defeated)throw Error('Player lost while plant under production.');
        if(q.status!==ready||i?.rules?.name!==name)return false;
        if(i.progress!==1||i.creditsSpent!==before.cost||i.creditsEach!==before.cost||before.cost<=0||before.credits-p.credits!==before.cost)throw Error('Plant did not complete with exact ordinary payment.');
        return {tick:g.currentTick,paid:i.creditsSpent,credits:p.credits,playerId:before.playerId};
    },{name,before,building:ObjectType.Building,ready:QueueStatus.Ready},SLOW_PHASE);ready=await value.jsonValue();}
    catch(error){
        const observed=await page.evaluate(({name,building})=>{const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,q=p.production.getQueueForObject(g.rules.getObject(name,building)),i=q.getFirst();return {tick:g.currentTick,playerId:g.getPlayerNumber(p),credits:p.credits,queueStatus:q.status,name:i?.rules?.name,progress:i?.progress,paid:i?.creditsSpent,cost:i?.creditsEach};},{name,building:ObjectType.Building}).catch(()=>null);
        console.log('Owned LAN optional plant incomplete; actual queue observation',JSON.stringify(observed));throw error;
    }
    console.log('Owned LAN optional paid plant fully paid',JSON.stringify(ready));
    const placement=await page.evaluate(({name,yardId})=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,y=g.getObjectById(yardId),worker=g.getConstructionWorker(p);
        for(let ring=2;ring<=12;ring++)for(let dy=-ring;dy<=ring;dy++)for(let dx=-ring;dx<=ring;dx++){
            if(Math.max(Math.abs(dx),Math.abs(dy))!==ring)continue;const t=g.map.tiles.getByMapCoords(y.tile.rx+dx,y.tile.ry+dy);
            if(t&&worker.canPlaceAt(name,t,{normalizedTile:true,paidPlacement:true})){d.actionsApi.placeBuilding(name,t.rx,t.ry);return {rx:t.rx,ry:t.ry,tick:g.currentTick};}
        }throw Error('No normal legal adjacent plant footprint.');
    },{name,yardId});
    const placed=await page.waitForFunction(({name,before,placement,action,building,readyStatus})=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,b=p.getOwnedObjects().find((o:any)=>o.name===name&&o.isSpawned&&!o.isDestroyed&&!before.ids.includes(o.id));
        if(!b||b.buildStatus!==readyStatus)return false;
        const wire=d.gameScreen.replay.actionRecords.find((a:any)=>{
            if(a.tick<placement.tick||a.playerId!==before.playerId||a.actionType!==action||a.data.byteLength!==8)return false;
            const v=new DataView(a.data.buffer,a.data.byteOffset,a.data.byteLength);
            return v.getUint32(0,true)===before.technoIndex&&v.getUint16(4,true)===placement.rx&&v.getUint16(6,true)===placement.ry;
        });
        const q=p.production.getQueueForObject(g.rules.getObject(name,building)),power=d.gameScreen.playerUi.sidebarModel.powerGenerated;
        if(!wire||b.owner!==p||b.tile.rx!==placement.rx||b.tile.ry!==placement.ry||b.purchaseValue!==before.cost||before.credits-p.credits!==before.cost||q.currentSize!==0||p.getUnitsBuilt(building)<=before.built)throw Error('Placed plant lacks exact ordinary paid placement object/queue/ledger provenance.');
        if(!(power>before.power))return false;
        return {id:b.id,tick:g.currentTick,rx:b.tile.rx,ry:b.tile.ry,playerId:before.playerId,purchaseValue:b.purchaseValue,buildStatus:b.buildStatus,queueSize:q.currentSize,credits:p.credits,powerBefore:before.power,powerAfter:power,wire:{tick:wire.tick,playerId:wire.playerId,actionType:wire.actionType,data:[...wire.data]}};
    },{name,before,placement,action:ActionType.PlaceBuilding,building:ObjectType.Building,readyStatus:BuildStatus.Ready},SLOW_PHASE);
    const receipt={admitted,ready,placement,placed:await placed.jsonValue()};console.log('Owned LAN optional paid plant placed',JSON.stringify(receipt));return receipt;
}
async function compareCommittedHistory(pages:Page[],minimumTick:number,players:number[],scope:'full'|'movement'|'plant'|'deployed'='full'){
    const target=Math.max(scope==='full'?600:300,300*Math.ceil((minimumTick+1)/300));
    await Promise.all(pages.map(page=>page.waitForFunction(target=>{
        const d=(window as any).__ra2debug;return d?.game?.currentTick>target&&d.gameScreen.replay.hashCheckpoints.some((r:any)=>r.tick===target);
    },target,scope==='full'?WAIT:SLOW_PHASE)));
    const rows=await Promise.all(pages.map(page=>page.evaluate(target=>{
        const d=(window as any).__ra2debug,r=d.gameScreen.replay,l=d.lanMatch;
        if(!l?.allPeersLoaded||l.activePeerIds.length!==2||l.suspectedDropPeerIds.length)throw Error('Lockstep no longer has both live peers.');
        return {checkpoints:r.hashCheckpoints.filter((c:any)=>c.tick<=target),
            actions:r.actionRecords.filter((a:any)=>a.tick<target).map((a:any)=>({tick:a.tick,playerId:a.playerId,actionType:a.actionType,data:[...a.data]}))};
    },target)));
    assert.deepEqual(rows[0],rows[1],'Independent real game replay checkpoints/committed input diverged.');
    assert(rows[0].checkpoints.length>=(scope==='full'?2:1)&&rows[0].checkpoints.at(-1).tick===target);
    const counts=players.map(playerId=>({playerId,orders:rows[0].actions.filter(a=>a.playerId===playerId&&a.actionType===ActionType.OrderUnits).length,
        purchases:rows[0].actions.filter(a=>a.playerId===playerId&&a.actionType===ActionType.UpdateQueue).length,
        placements:rows[0].actions.filter(a=>a.playerId===playerId&&a.actionType===ActionType.PlaceBuilding).length}));
    if(scope==='full')assert(counts.every(c=>c.orders>=2&&c.purchases>=3&&c.placements>=2),'Each real player must have committed deploy, move, paid queues and placements.');
    else if(scope==='plant')assert(counts.every(c=>c.orders===3&&c.purchases===1&&c.placements===1),'Each real player must commit exactly outbound move, return, deployment, one paid queue and one placement.');
    else if(scope==='deployed')assert(counts.every(c=>c.orders===3&&c.purchases===0&&c.placements===0)&&rows[0].actions.length===12,'Each real player must commit exactly outbound move, return and deployment before the voluntary surrender.');
    else assert(counts.every(c=>c.orders>=1),'Each real player must have committed its own movement order.');
    return {matchedCheckpoints:rows[0].checkpoints,committedInputRecords:rows[0].actions.length,counts};
}

/** A real multiplayer player's visible Abort Mission -> Observe option is
 * the ordinary surrender that keeps both worlds participating until end.
 * Quit/ResignGame deliberately leaves one client before its local terminal
 * simulation, so that option would not prove paired terminal outcomes. */
async function observeSurrenderOutcome(pages:Page[],players:number[],yardIds:number[],preHistory:{matchedCheckpoints:any[],committedInputRecords:number}){
    const before=await Promise.all(pages.map(page=>page.evaluate(({players,yardIds,started,ready})=>{
        const w=window as any,d=w.__ra2debug,g=d.game,replay=d.gameScreen.replay,l=d.lanMatch;
        if(g.status!==started||!l?.allPeersLoaded||l.activePeerIds.length!==2||l.suspectedDropPeerIds.length)throw Error('Voluntary stock surrender requires both actual worlds still active.');
        const own=()=>g.getNonNeutralPlayers().map((p:any)=>({playerId:g.getPlayerNumber(p),defeated:p.defeated,resigned:p.resigned,observer:p.isObserver,
            assets:p.getOwnedObjects(true).filter((o:any)=>o.isSpawned&&!o.isDestroyed&&!o.isDisposed).map((o:any)=>({id:o.id,name:o.name,buildStatus:o.buildStatus})).sort((a:any,b:any)=>a.id-b.id)})).sort((a:any,b:any)=>a.playerId-b.playerId);
        const actions=()=>replay.actionRecords.map((a:any)=>({tick:a.tick,playerId:a.playerId,actionType:a.actionType,data:[...a.data]}));
        const initial=own();
        if(initial.length!==2||!initial.every((p:any,i:number)=>p.playerId===players[i]&&!p.defeated&&!p.resigned&&!p.observer&&p.assets.length===1&&p.assets[0].id===yardIds[i]&&p.assets[0].name==='GACNST'&&p.assets[0].buildStatus===ready))
            throw Error('Both real players must still own exactly their ordinary ready construction yard before surrender.');
        // Read-only end-event receipt; do not keep gameplay objects alive after
        // teardown or invoke any game/turn method to manufacture an outcome.
        delete w.__ra2OwnedLanTerminalReceipt;
        g.onEnd.subscribeOnce(()=>{
            try{
                w.__ra2OwnedLanTerminalReceipt={eventTick:g.currentTick,status:g.status,terminalHash:g.getHash(),replayEndTick:replay.endTick,
                    localPlayerId:g.getPlayerNumber(d.localPlayer),players:own(),checkpoints:replay.hashCheckpoints.map((c:any)=>({tick:c.tick,hash:c.hash})),actions:actions()};
            }catch(error){w.__ra2OwnedLanTerminalReceipt={error:String(error)};}
        });
        return {localPlayerId:g.getPlayerNumber(d.localPlayer),players:initial,actions:actions(),tick:g.currentTick};
    },{players,yardIds,started:GameStatus.Started,ready:BuildStatus.Ready})));
    assert.deepEqual(before[0].players,before[1].players);assert.deepEqual(before[0].actions,before[1].actions);
    assert.equal(before[0].actions.length,preHistory.committedInputRecords);
    assert.deepEqual(before.map(r=>r.localPlayerId),players);
    console.log('Owned LAN genuine ready yards and paired pre-surrender history',JSON.stringify({players:before[0].players,history:preHistory}));
    const guest=pages[1];
    // Actual exposed game menu controller / canvas sidebar callbacks, not
    // a direct ObserveGame action or debug call to remove assets/end game.
    await guest.evaluate(()=>{
        const d=(window as any).__ra2debug,menu=d.gameScreen.menu;
        if(menu.getCurrentScreen())throw Error('Unexpected existing in-game menu before surrender.');
        menu.open();
    });
    const labels=await guest.evaluate(()=>{
        const strings=(window as any).__ra2debug.gameScreen.strings;
        return {abort:strings.get('GUI:AbortMission'),observe:strings.get('GUI:Observe')};
    });
    const clickGameMenu=async(screen:string,label:string)=>{
        await guest.waitForFunction(({screen,label})=>{
            const m=(window as any).__ra2debug?.gameScreen?.menu;
            return m?.getCurrentScreen()?.constructor?.name===screen&&m.controller?.sidebarButtons?.some((b:any)=>b.label===label&&!b.disabled);
        },{screen,label},WAIT);
        await guest.evaluate(({screen,label})=>{
            const m=(window as any).__ra2debug.gameScreen.menu;
            if(m.getCurrentScreen()?.constructor?.name!==screen)throw Error('Wrong actual game menu screen.');
            const b=m.controller.sidebarButtons?.find((x:any)=>x.label===label);
            if(!b||b.disabled)throw Error('Normal visible surrender option is unavailable.');
            b.onClick();
        },{screen,label});
    };
    await clickGameMenu('GameMenuHomeScreen',labels.abort);
    await clickGameMenu('QuitConfirmScreen',labels.observe);
    // Both engines independently reach their own onEnd. The ordinary LAN
    // teardown may close the socket after one peer ends; DropPlayer must
    // never be what causes the other peer's terminal result.
    await Promise.all(pages.map(page=>page.waitForFunction(()=>!!(window as any).__ra2OwnedLanTerminalReceipt,undefined,SLOW_PHASE)));
    const rows=await Promise.all(pages.map(page=>page.evaluate(()=>{
        const w=window as any,r=w.__ra2OwnedLanTerminalReceipt;delete w.__ra2OwnedLanTerminalReceipt;
        if(r?.error)throw Error(r.error);return r;
    })));
    const {localPlayerId:_,...host}=rows[0],{localPlayerId:__,...away}=rows[1];
    assert.deepEqual(rows.map(r=>r.localPlayerId),players);
    console.log('Owned LAN independently observed actual terminal state',JSON.stringify(rows));
    assert.deepEqual(host,away,'Both real terminal worlds must agree on event tick, final snapshot, replay history and checkpoint records.');
    assert.equal(host.status,GameStatus.Ended);assert.equal(host.replayEndTick,host.eventTick);
    const [winner,loser]=host.players;
    assert(winner.playerId===players[0]&&!winner.defeated&&!winner.resigned&&!winner.observer&&winner.assets.length===1&&winner.assets[0].id===yardIds[0]&&winner.assets[0].buildStatus===BuildStatus.Ready);
    assert(loser.playerId===players[1]&&loser.defeated&&loser.resigned&&loser.observer&&loser.assets.length===0,'Guest voluntarily surrendered its actual yard and became a defeated observer.');
    assert.deepEqual(host.checkpoints.slice(0,preHistory.matchedCheckpoints.length),preHistory.matchedCheckpoints);
    assert.deepEqual(host.actions.slice(0,before[0].actions.length),before[0].actions);
    const final=host.actions.slice(before[0].actions.length);
    assert.equal(final.length,1,'Only the guest ObserveGame command may follow the deployed paired history.');
    assert.equal(final[0].playerId,players[1]);assert.equal(final[0].actionType,ActionType.ObserveGame);assert.deepEqual(final[0].data,[]);
    assert(final[0].tick>=Math.min(before[0].tick,before[1].tick)&&final[0].tick<=host.eventTick);
    assert(!host.actions.some((a:any)=>a.actionType===ActionType.DropPlayer||a.actionType===ActionType.ResignGame||a.actionType===ActionType.DebugCommand),'Disconnect/resign-quit/debug must not be the terminal cause.');
    // Check the ordinary actual multiplayer ScoreScreen, including visible
    // per-player result/defeated/local row semantics, after its normal route.
    const scores=await Promise.all(pages.map(async(page,i)=>{
        await waitScreen(page,'ScoreScreen');
        const expected=await page.evaluate(victory=>{
            const s=(window as any).__ra2debug.mainMenuController.getCurrentScreen();
            return {result:s.strings.get(victory?'gui:gameresultvictory':'gui:gameresultdefeat'),title:s.strings.get('GUI:MultiplayerScore')};
        },i===0);
        await page.waitForFunction(({result,title})=>{
            const c=(window as any).__ra2debug?.mainMenuController;
            return c?.getCurrentScreen()?.constructor?.name==='ScoreScreen'&&c.getCurrentScreen().title===title&&document.querySelector('.score-title .game-result')?.textContent?.trim()===result.trim()&&document.querySelectorAll('.score-table tbody tr').length===2;
        },expected,WAIT);
        const score=await page.evaluate(()=>{
            const c=(window as any).__ra2debug.mainMenuController;
            return {screen:c.getCurrentScreen().constructor.name,title:c.getCurrentScreen().title,result:document.querySelector('.score-title .game-result')?.textContent?.trim(),
                rows:Array.from(document.querySelectorAll('.score-table tbody tr'),r=>({name:r.querySelector('.player-col')?.textContent?.trim(),defeated:r.classList.contains('defeated'),local:r.classList.contains('local-player')}))};
        });
        assert.deepEqual(score.rows.slice().sort((a,b)=>String(a.name).localeCompare(String(b.name))),names.map((name,n)=>({name,defeated:n===1,local:n===i})).sort((a,b)=>a.name.localeCompare(b.name)));
        return score;
    }));
    console.log('Owned LAN actual normal surrender ScoreScreens',JSON.stringify(scores));
    const returned=await Promise.all(pages.map(async page=>{
        const label=await page.evaluate(()=>(window as any).__ra2debug.mainMenuController.getCurrentScreen().strings.get('GUI:Continue'));
        await sidebar(page,label);await waitScreen(page,'LanSetupScreen');
        await page.waitForFunction(()=>{
            const d=(window as any).__ra2debug,c=d?.mainMenuController,s=c?.getCurrentScreen();
            if(s?.constructor?.name!=='LanSetupScreen'||d.game||d.gameScreen)return false;
            const room=s.roomSession.getSnapshot(),mesh=s.meshSession.getSnapshot();
            return !room.isRoomActive&&!mesh.isInRoom&&mesh.directPeerCount===0&&c.mainMenu?.sidebarButtonsRawConfigs?.some((b:any)=>b.label==='Create Room'&&!b.disabled);
        },undefined,WAIT);
        return {screen:'LanSetupScreen',roomActive:false,meshInRoom:false,directPeerCount:0,oldGameCleared:true};
    }));
    return {kind:'voluntary-observe-surrender-not-competitive-combat',preHistory,surrenderWire:final[0],terminal:host,scores,returned};
}

async function main(){
    const s=settings();const startMemory=requireMemory('before browser launch',START_MIB);
    let browser:Browser|undefined,retail:Awaited<ReturnType<typeof startRetailSource>>|undefined,relay:ReturnType<typeof startLanRelay>|undefined;
    let monitor:ReturnType<typeof setInterval>|undefined;let lowest=startMemory;
    let abort!: (reason:Error)=>void;
    const memoryAbort=new Promise<never>((_,reject)=>{abort=reject;});
    const errors:string[]=[],external:string[]=[],actualSockets:string[][]=[[],[]],silentHits=[0,0];
    const run=async()=>{
        const runDeadline=Date.now()+900_000;
        const origin=s.url.origin;
        const relayUrl=`ws://127.0.0.1:${relay!.server.port}/lan`,contentOrigin=new URL(retail!.url).origin;
        async function context(i:number):Promise<BrowserContext>{
            const ctx=await browser!.newContext({serviceWorkers:'block',viewport:{width:960,height:540}});
            await ctx.addInitScript(()=>{
                HTMLMediaElement.prototype.play=()=>Promise.resolve();AudioBufferSourceNode.prototype.start=()=>{};AudioBufferSourceNode.prototype.stop=()=>{};
                OscillatorNode.prototype.start=()=>{};OscillatorNode.prototype.stop=()=>{};
            });
            await ctx.route('**/*',async route=>{
                const u=new URL(route.request().url());
                if(u.origin!==origin&&u.origin!==contentOrigin){external.push(u.origin);return route.abort();}
                if(u.origin===origin&&u.pathname==='/src/engine/sound/GameMusic.ts'){
                    silentHits[i]++;return route.fulfill({contentType:'text/javascript',body:'export function createGameMusic(){return undefined;}'});
                }
                if(u.origin===origin&&u.pathname==='/config.ini'){
                    const reply=await route.fetch({maxRedirects:0});if(!reply.ok())return route.abort();
                    const ini=await reply.text();if(!/^gameResHttpBaseUrl=.*$/m.test(ini))throw Error('Missing ordinary dev content source config.');
                    return route.fulfill({status:reply.status(),contentType:'text/plain; charset=utf-8',body:ini.replace(/^gameResHttpBaseUrl=.*$/m,`gameResHttpBaseUrl=${retail!.url}`)});
                }
                return route.continue();
            });
            await ctx.routeWebSocket('**/*',socket=>{
                const u=new URL(socket.url()),http=(u.protocol==='wss:'?'https:':'http:')+'//'+u.host;
                if(socket.url()===relayUrl){actualSockets[i].push(relayUrl);socket.connectToServer();}
                else if(http===origin)socket.connectToServer();
                else{external.push(http);socket.close();}
            });
            return ctx;
        }
        async function open(i:number){
            const p=await (await context(i)).newPage();p.on('pageerror',e=>errors.push(e.message));
            await p.goto(s.url.href,{waitUntil:'domcontentloaded',timeout:60_000});
            await establishEntry(p,names[i],s.lowGfx);
            if(!silentHits[i])throw Error('Silent stock source rehearsal requires the dev GameMusic module seam on each browser.');
            return p;
        }
        // Boot sequentially before creating a 2nd renderer, then reserve
        // capacity again before either live full-world renderer is started.
        const host=await open(0);await selectMap(host,s.map);
        const selected=await resolvedMapPhase(host,'host actual catalog/map selected',s.map,s.expectedMapSha);
        await relayConnect(host,relay!.hostCode);
        const hosted=await resolvedMapPhase(host,'host actual relay admitted',s.map,s.expectedMapSha);
        assert.equal(selected.sha,hosted.sha);assert.equal(hosted.transport,'relay');
        requireMemory('host prepared before guest renderer',SECOND_MIB);
        const guest=await open(1);await relayConnect(guest,relay!.guestCode);
        const joined=await resolvedMapPhase(guest,'guest actual relay and local official map verified',s.map,s.expectedMapSha);
        assert.equal(joined.transport,'relay');assert.equal(joined.roomId,hosted.roomId);assert.equal(joined.sha,hosted.sha);assert.equal(joined.profileContent,hosted.profileContent);
        const pages=[host,guest],admission=await sessionOptions(host,guest,s.startingUnits);
        if(s.expectedMapSha)assert.equal(admission.mapSha,s.expectedMapSha,'Installed stock map differs from expected owned map SHA-256 before match load.');
        console.log('Owned LAN real room',JSON.stringify(admission));
        requireMemory('both prepared lobbies before match renderers',MATCH_MIB);
        await sidebar(host,'Start Game');
        const live=await Promise.all(pages.map((p,i)=>waitLive(p,names[i],s.startingUnits)));
        assert(live.every(r=>r.map.toLowerCase()===s.map.toLowerCase()));
        assert.equal(live[0].gameId,live[1].gameId);assert.equal(live[0].engineVersion,live[1].engineVersion);assert.equal(live[0].modHash,live[1].modHash);assert.equal(live[0].modHash,admission.content);
        assert.equal(live[0].mapEvidence.digest,admission.mapSha);assert.equal(live[0].mapEvidence.digest,live[1].mapEvidence.digest);assert.equal(live[0].mapEvidence.crc,admission.crc);assert.equal(live[1].mapEvidence.bytes,admission.size);
        if(s.expectedMapSha)assert.equal(live[0].mapEvidence.digest,s.expectedMapSha,'Owned installed map does not match the explicitly expected map bytes.');
        assert.notEqual(live[0].playerId,live[1].playerId);
        console.log('Owned LAN actual independently loaded stock worlds',JSON.stringify(live));
        const players=live.map(r=>r.playerId);
        let gameplay:any;
        if(s.scope==='competitive'){
            gameplay=await exerciseOwnedGroundCompetition(pages,live,runDeadline-35_000);
        }else if(s.scope!=='full'){
            // Short real order gate first: both original, independently
            // initialized stock MCVs reach personally chosen legal cells.
            const movement=await Promise.all(pages.map(async(p,i)=>{
                const row=await moveOwnedGroundUnit(p,live[i].mcvId);console.log('Owned LAN actual starting MCV ordinary movement',JSON.stringify(row));return row;
            }));
            const history=await compareCommittedHistory(pages,Math.max(...movement.map(m=>m.arrived)),players,'movement');
            console.log('Owned LAN genuine movement + normal common checkpoint',JSON.stringify(history));
            gameplay={movement,history,completedPaidPlant:false};
            if(s.scope==='movement-plant'||s.scope==='move-deploy-surrender'){
                const returned=await Promise.all(pages.map(async(p,i)=>{const row=await moveOwnedGroundUnit(p,live[i].mcvId,movement[i].from);console.log('Owned LAN genuine original MCV return',JSON.stringify(row));return row;}));
                const yards=await Promise.all(pages.map((p,i)=>deploy(p,live[i].mcvId)));
                if(s.scope==='movement-plant'){
                    const plants=await Promise.all(pages.map((p,i)=>paidOnePlant(p,yards[i].id)));
                    const paidHistory=await compareCommittedHistory(pages,Math.max(...plants.map(m=>m.placed.tick)),players,'plant');
                    gameplay={...gameplay,returned,yards,plants,paidHistory,completedPaidPlant:true};
                }else{
                    const deployedHistory=await compareCommittedHistory(pages,Math.max(...yards.map(y=>y.tick)),players,'deployed');
                    const outcome=await observeSurrenderOutcome(pages,players,yards.map(y=>y.id),deployedHistory);
                    gameplay={...gameplay,returned,yards,outcome};
                }
            }
        }else{
            const yards=await Promise.all(pages.map((p,i)=>deploy(p,live[i].mcvId)));
            const structures=await Promise.all(pages.map(async(p,i)=>{
                const power=await buildOwnedStructure(p,'GAPOWR',yards[i].id);
                const barracks=await buildOwnedStructure(p,'GAPILE',yards[i].id);return {power,barracks};
            }));
            const infantry=await Promise.all(pages.map(paidInfantry));
            const movement=await Promise.all(pages.map((p,i)=>moveOwnedGroundUnit(p,infantry[i].id)));
            const history=await compareCommittedHistory(pages,Math.max(...movement.map(m=>m.arrived)),players);
            gameplay={structures,infantry,movement,history};
        }
        assert.deepEqual(actualSockets.map(s=>s.length),[1,1]);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
        return {sourceSha:s.sha,buildIdentity:s.buildId,qualification:'private owner-source dev renderer (not packaged folder chooser or physical LAN)',lowestAvailableMiB:lowest,
            browser:browser.version(),scope:s.scope,visibleLowGraphics:s.lowGfx,admission,live,...gameplay,externalRequests:external.length,pageErrors:errors.length,silentMusicSourceDisabled:true};
    };
    try{
        // Set up bounded, local-only resources before racing the live renderer
        // against its memory watchdog, so an abort never leaves a late browser
        // creation outside the finally block.
        try{retail=await startRetailSource(s.root,s.url.origin,'ra2',{noAudio:true});}
        catch(error){throw Error(`Private stock source could not start: ${String((error as Error).message).replaceAll(s.root,'<owned directory>')}`);}
        relay=startLanRelay({listen:'127.0.0.1',port:0,buildId:s.buildId,origins:[s.url.origin]});
        requireMemory('before opening Chromium',START_MIB);
        browser=await chromium.launch({headless:true,executablePath:process.env.PLAYTEST_CHROME??'/usr/bin/chromium',timeout:30_000,
            args:['--no-sandbox','--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
        monitor=setInterval(()=>{
            try{const now=availableMiB();lowest=Math.min(lowest,now);if(now<ABORT_MIB)abort(Error(`Memory guard aborted owned LAN rehearsal at ${now} MiB available (abort floor ${ABORT_MIB}); no completed two-renderer qualification.`));}
            catch(error){abort(error as Error);}
        },500);
        const receipt=await bounded(Promise.race([run(),memoryAbort]),900_000,'Owned LAN scoped rehearsal');
        console.log(JSON.stringify(receipt,null,2));
        // PASS is emitted after the bounded final cleanup below.
    }finally{
        clearInterval(monitor);
        try{if(browser)await bounded(browser.close(),15_000,'Closing owned LAN Chromium');}
        finally{try{relay?.close();}finally{if(retail)await bounded(retail.close(),5_000,'Closing private stock source');}}
    }
    console.log(s.scope==='competitive'?'PASS actual stock two-human ground combat named scope; terminal military victory only if explicitly reported in the receipt; no physical-LAN/packaged import/full-compatibility claim.':`PASS two independent real owned stock RA2 GameScreens, official identical map and real movement with paired normal replay checkpoints (${s.scope} scope); no physical-LAN/packaged import/full-match claim.`);
}
await main();
