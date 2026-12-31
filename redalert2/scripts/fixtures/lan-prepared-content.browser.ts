// Real lazy Engine mount, actual LAN setup and rooms, GameScreen admission,
// genuine GameFactory and LanLockstepTurnManager. Asset-free view/terrain seam.
import { deferredMount, deferredCommon, closeLive } from "./campaign-replay-admission.browser";
import { Engine } from "@/engine/Engine";
import { MapSupport } from "@/engine/MapSupport";
import { LanSetupScreen } from "@/gui/screen/mainMenu/lan/LanSetupScreen";
import { GameScreen } from "@/gui/screen/game/GameScreen";
import { ReplayScreen } from "@/gui/screen/replay/ReplayScreen";
import { ReplaySelScreen } from "@/gui/screen/replay/ReplaySelScreen";
import { Replay } from "@/network/gamestate/Replay";
import { ReplayManager } from "@/gui/ReplayManager";
import { ReplayStorageFileSystem } from "@/gui/replay/ReplayStorageFileSystem";
import { RealFileSystemDir } from "@/data/vfs/RealFileSystemDir";
import { HudFactory } from "@/gui/screen/game/HudFactory";
import { WorldView } from "@/gui/screen/game/WorldView";
import { UnitSelectionHandler } from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import { ActionsApi } from "@/game/api/ActionsApi";
import { ActionType } from "@/game/action/ActionType";
import { OrderType } from "@/game/order/OrderType";
import { GameStatus } from "@/game/Game";
import { Rules } from "@/game/rules/Rules";
import { GameModes } from "@/game/ini/GameModes";
import { GameFactory } from "@/game/GameFactory";
import { TerrainType } from "@/engine/type/TerrainType";
import { IniFile } from "@/data/IniFile";
import { BoxedVar } from "@/util/BoxedVar";
import { LanMatchSession } from "@/network/lan/LanMatchSession";
import { authoredLanFile,createLanMapFixture } from "@/test/helpers/LanMapRoom";
import { uint8ArrayToBase64String } from "@/util/string";
import { mountIniFiles } from "@/test/helpers/PhobosIncludeScenario";
import { ResourceLayer } from "@/data/vfs/ResourceLayer";
const w=window as any,noop=()=>{},strings={get:(s:string)=>s},pause=()=>new Promise(r=>setTimeout(r,5));
const source=()=>authoredLanFile("beacon.map","prepared content");
const setupMount=(strength:number)=>deferredMount(strength,source().readAsString());
w.prepareLanPeer=async(strength:number)=>{
    const m=await setupMount(strength),errors:string[]=[];
    const screen:any=new LanSetupScreen({goToScreen:noop},strings,{},new Rules(Engine.getRules()),
        m.loader,Engine.getMapList()!,Engine.getMpModes(),{getItem:()=>undefined,setItem:noop,removeItem:noop},
        {show:(s:string)=>errors.push(s)});
    const before=screen.roomSession.contentIdentity;
    // Real onEnter; only view rendering is a seam. A deferred map archive
    // provides a distinct effective simulation INI on first LAN entry.
    screen.controller={toggleMainVideo:noop,showSidebarButtons:noop,hideSidebarButtons:noop,popScreen:noop};
    screen.initView=noop;screen.refreshSidebarButtons=noop;screen.refreshSidebarMpText=noop;screen.refreshSidebarPreview=noop;
    await screen.onEnter();
    const baseEffective=await Engine.prepareCampaignReplayContentIdentity();
    const effective=await Engine.prepareLanMatchContentIdentity();
    const after=screen.roomSession.contentIdentity;
    await screen.onLeave();screen.roomSession.dispose();
    return {shell:m.shell,before,after,effective,baseEffective,errors};
};
w.launchPreparedRoom=async(identities:[string,string])=>{
    const f=createLanMapFixture(identities),file=source();
    try{
        f.cache[1].set(file.filename,file);f.initial(file,true);f.connect();await f.flush();
        const launches:any[]=[];f.host.onLaunch.subscribe(d=>launches[0]=d);f.guest.onLaunch.subscribe(d=>launches[1]=d);
        const host=f.host.getSnapshot(),guest=f.guest.getSnapshot();
        if(host.canStart){f.host.startGame({screenType:0});await f.flush();}
        return {host:host.roomState?.contentIdentity??null,guest:guest.roomState?.contentIdentity??null,
            canStart:host.canStart,launches:launches.map(d=>({identity:d?.contentIdentity,gameId:d?.gameId,local:d?.localPlayerName,policy:d?.gameOpts?.lanCanonicalOrderHash,seed:d?.gameOpts?.lanSeedMillis,timestamp:d?.timestamp}))};
    }finally{f.dispose();}
};
function buildScreen(m:Awaited<ReturnType<typeof setupMount>>,match:LanMatchSession,errors:string[],options:{lateDrift?:boolean;storage?:ReplayManager}={}){
    const screen:any=Object.create(GameScreen.prototype);let created=0,disposed=0;
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const common=deferredCommon(m);
    const notices:string[]=[],routes:any[]=[];
    Object.assign(screen,common,{replayManager:options.storage??{},toastApi:{push:(s:string)=>notices.push(s)},loadUi:()=>({}),
        controller:{goToScreen:(_type:any,p:any)=>routes.push(p)},gameAnimationLoop:{stop:noop},
        loadingScreenApiFactory:{create:()=>({dispose:noop,onLoadProgress:(percent:number)=>match.reportLoadProgress(percent)})},
        onGameStart:(local:any,g:any,_ui:any,input:any,factory:any,replay:Replay)=>{
            screen.actualInput={input,factory,local};
            const handler=new UnitSelectionHandler(undefined,undefined,local,g.getUnitSelection(),undefined,2);
            handler.onUserSelectionChange.subscribe(()=>{const action=factory.create(ActionType.SelectUnits);action.player=local;
                action.unitIds=g.getUnitSelection().getSelectedUnits().map((o:any)=>o.id);input.push(action);});
            screen.actualSelector=handler;
            if(options.storage){const end=()=>screen.onGameEnd(g,local,undefined,replay);g.onEnd.subscribe(end);screen.disposables.add(()=>g.onEnd.unsubscribe(end));}
            g.start();
        },
        handleMapLoadError:(e:any)=>errors.push(String(e)),
        handleGameLoadError:(e:any)=>errors.push(String(e)),
        messageBoxApi:{show:(s:string)=>errors.push(s)},
        gameLoader:{clearStaticCaches:noop,load:async(gameId:string,timestamp:number,opts:any,map:any,playerName:string,solo:boolean)=>{
            created++;
            const cfg=Engine.getRules().clone().mergeWith(new IniFile("[Clear]\nTrack=100%\nWheel=100%\nFoot=100%\n"));
            const modes=new GameModes(new IniFile("[Battle]\n1=Battle,Fixture,local.ini,standard,yes"),()=>cfg);
            const game=GameFactory.create(map,terrain as any,cfg,Engine.getArt(),Engine.getAi(),new IniFile(),[],gameId,timestamp,opts,
                modes,solo,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,Engine.getMultiEngineerPolicy(),Engine.getNpatchEdition(),Engine.getPhobosEdition(),undefined,Engine.getYrAreaArmorProfile());
            const orig=game.dispose.bind(game);game.dispose=()=>{disposed++;orig();};
            game.init(playerName===undefined?undefined:game.resolveLocalPlayerForSession(playerName));
            if(options.lateDrift)mountIniFiles(Engine.vfs,"late-authored-rules",
                {[Engine.customRulesFileName]:"[MECHANIC]\nStrength=99\n"},ResourceLayer.MapOverride);
            return {game,theater:{type:map.theaterType},hudSide:0,cameoFilenames:[]};
        }}});
    return {screen,notices,routes,counts:()=>({created,disposed})};
}
w.runPreparedLanGame=async(variant:"same"|"wrong-map"|"wrong-content"|"late-content"|"missing-identity"|"unknown-policy"|"wrong-seed")=>{
    (Engine as any).unloadTheater=noop;(MapSupport as any).check=()=>undefined;
    const m=await setupMount(67);
    const finalIdentity=await Engine.prepareLanMatchContentIdentity();
    const file=source(),f=createLanMapFixture([finalIdentity,finalIdentity]),errors:string[]=[];
    const clients:any[]=[],matches:LanMatchSession[]=[];
    try{
        f.cache[1].set(file.filename,file);f.initial(file,true);f.connect();await f.flush();
        const seat=f.guest.getSnapshot().roomState!.humanAssignments.find(h=>h.peerId==="guest")!;
        await f.guest.requestSlotConfig(seat.slotIndex,{countryId:1,colorId:3,startPos:1,teamId:0});await f.flush();
        const launches:any[]=[];f.host.onLaunch.subscribe(d=>launches[0]=d);f.guest.onLaunch.subscribe(d=>launches[1]=d);
        f.host.startGame({screenType:0});await f.flush();
        if(launches.length!==2||!launches[0]||!launches[1])throw Error("Both players must receive actual room launch");
        const selected=variant==="same"?launches:[launches[0]];
        for(const [i,d] of selected.entries()){
            const launch=structuredClone(d);
            if(variant==="wrong-content")launch.contentIdentity=m.shell;
            if(variant==="missing-identity")delete launch.contentIdentity;
            if(variant==="unknown-policy")launch.gameOpts.lanCanonicalOrderHash="future";
            if(variant==="wrong-seed")launch.gameOpts.lanSeedMillis++;
            const match=new LanMatchSession(f.mesh[i] as any,launch);matches.push(match);
            const storage=variant==="same"?new ReplayManager(new ReplayStorageFileSystem(new RealFileSystemDir(
                await(await navigator.storage.getDirectory()).getDirectoryHandle("canonical-lan-"+i,{create:true})) as any)):undefined;
            const client=buildScreen(m,match,errors,{lateDrift:variant==="late-content",storage});Object.assign(client,{storage});clients.push(client);
            const mapData=variant==="wrong-map"?authoredLanFile("beacon.map","different room bytes"):file;
            client.entered=client.screen.onEnter({create:true,lanLaunch:launch,lanMatchSession:match,
                ...(variant==="wrong-map"?{lanMapDataBase64:uint8ArrayToBase64String(mapData.getBytes())}:{})});
        }
        // The actual GameScreen waits for both actual LanMatchSession load
        // reports. Pump the in-memory peer transport, not a test-only start.
        let complete=false,failed:any;
        const entered=Promise.all(clients.map(c=>c.entered)).then(()=>complete=true,e=>{failed=e;complete=true;});
        for(let i=0;i<400&&!complete;i++){await f.flush();await pause();}
        if(complete)await entered;if(failed)throw failed;
        const admissions=clients.map(c=>({admitted:!!c.screen.game,counts:c.counts(),
            local:c.screen.game?.localPlayer?.name??null,hash:c.screen.game?.getHash()??null,replayIdentity:c.screen.replay?.modHash??null,
            policy:c.screen.replay?.gameOpts?.lanCanonicalOrderHash??null,seed:c.screen.game?.startTimestamp??null,
            savedSeed:c.screen.replay?.gameOpts?.lanSeedMillis??null,replaySeconds:c.screen.replay?.gameTimestamp??null}));
        if(!complete)return {variant,shell:m.shell,finalIdentity,admissions,errors:[...errors,"LAN admission did not resolve"],hashes:[]};
        const hashes:any[]=[],localHud:any[]=[],canonicalHashes:any[]=[];let playback:any=null,terminal:any=null;
        if(variant==="same"){
            const initial=clients.map(c=>({hash:c.screen.game.getHash(),rng:c.screen.game.prng.getHash(),seed:c.screen.game.startTimestamp,
                positions:c.screen.game.world.getAllObjects().map((o:any)=>[o.id,o.name,o.tile.rx,o.tile.ry])}));
            const step=async(tick:number)=>{
                for(let i=0;i<50&&clients.some(c=>c.screen.game.currentTick===tick);i++){
                    for(const c of clients)if(c.screen.game.currentTick===tick)c.screen.gameTurnMgr.doGameTurn(0);
                    await f.flush();
                }
                hashes.push(clients.map(c=>[c.screen.game.currentTick,c.screen.game.getHash()]));
                canonicalHashes.push(clients.map(c=>c.screen.game.getLanOrderSelectionHash()));
                localHud.push(clients.map(c=>({hash:c.screen.game.getUnitSelection().getHash(),ids:c.screen.game.getUnitSelection().getSelectedUnits().map((o:any)=>o.id)})));
            };
            for(let tick=0;tick<301;tick++){
                if(tick===2)for(const c of clients){const player=c.screen.actualInput.local;
                    const unit=player.getOwnedObjects().find((o:any)=>o.name==="MECHANIC");c.screen.actualSelector.selectSingleUnit(unit);}
                if(tick===6)for(const c of clients){const {local,input,factory}=c.screen.actualInput,unit=local.getOwnedObjects().find((o:any)=>o.name==="MECHANIC");
                    new ActionsApi(c.screen.game,factory,input,local).orderUnits([unit.id],OrderType.Move,unit.tile.rx+1,unit.tile.ry);}
                await step(tick);
            }
            const guest=clients[1].screen.actualInput,a=guest.factory.create(ActionType.ObserveGame);a.player=guest.local;guest.input.push(a);
            for(let i=0;i<30&&clients.some(c=>c.screen.game.status!==GameStatus.Ended);i++)await step(clients[0].screen.game.currentTick);
            let entries:any[]=[];
            for(let i=0;i<400;i++){
                await f.flush();await pause();
                entries=await Promise.all(clients.map(c=>c.storage.loadList(true)));
                if(entries.every(rows=>rows.length>0))break;
            }
            const records=await Promise.all(clients.map((c,i)=>c.storage.loadReplay(entries[i][0])));
            terminal={tick:clients[0].screen.game.currentTick,hash:clients[0].screen.game.getHash(),
                statuses:clients.map(c=>c.screen.game.status),ends:records.map(r=>r.finishedTick),checkpoints:records.map(r=>r.hashCheckpoints),
                policies:records.map(r=>r.gameOpts.lanCanonicalOrderHash),seed:records.map(r=>r.gameOpts.lanSeedMillis),seconds:records.map(r=>r.gameTimestamp),
                records:records.map(r=>r.actionRecords.map(a=>[a.tick,a.playerId,a.actionType,[...a.data]]))};
            (HudFactory.prototype as any).create=()=>({sidebarWidth:0,actionBarHeight:0,getTextColor:()=>0,setMinimap:noop,destroy:noop});
            (WorldView.prototype as any).init=()=>({worldScene:{create3DObject:noop},worldSound:{},renderableManager:{}});
            const open=async(kind:string,record:Replay,entry:any,lateDrift=false)=>{
                const admissionErrors:any[]=[],storage=clients[0].storage;
                let routed:any=kind==="direct"?record:undefined;
                if(kind!=="direct"){
                    const sel:any=Object.create(ReplaySelScreen.prototype);
                    Object.assign(sel,{engineVersion:records[0].engineVersion,engineModHash:m.shell,selectedReplay:entry,replayManager:storage,
                        strings,errorHandler:{handle:(e:any,m:string)=>admissionErrors.push([String(e),m])},messageBoxApi:{show:(s:string)=>admissionErrors.push([s])},
                        rootController:{goToScreen:(_:any,p:any)=>routed=p.replay}});
                    await sel.loadSelectedReplay();
                }
                let viewer:any,rows:any[]=[],admitted=false,viewerInitial:any=null,finished=false;
                const before=clients[0].counts();
                if(routed){
                    viewer=Object.create(ReplayScreen.prototype);
                    const loader=clients[0].screen.gameLoader;
                    const gameLoader=lateDrift?{...loader,load:async(...args:any[])=>{
                        const result=await loader.load(...args);
                        mountIniFiles(Engine.vfs,"late-replay-authored-rules",{[Engine.customRulesFileName]:"[MECHANIC]\nStrength=93\n"},ResourceLayer.MapOverride);
                        return result;
                    }}:loader;
                    Object.assign(viewer,deferredCommon(m),{gameLoader,onGameStart:(g:any)=>g.start(),leaveAction:noop,
                        errorHandler:{handle:(e:any,m:string)=>admissionErrors.push([String(e),m])},messageBoxApi:{show:(s:string)=>admissionErrors.push([s])}});
                    try{await viewer.onEnter({replay:routed});if(viewer.game){admitted=true;const g=viewer.game;
                        viewerInitial={hash:g.getHash(),rng:g.prng.getHash(),seed:g.startTimestamp,positions:g.world.getAllObjects().map((o:any)=>[o.id,o.name,o.tile.rx,o.tile.ry])};
                        for(let i=0;i<record.finishedTick;i++){if(i===4){const unit=g.getPlayerByName("Amber").getOwnedObjects().find((o:any)=>o.name==="DEPOT");
                            new UnitSelectionHandler(undefined,undefined,undefined,g.getUnitSelection(),undefined,2).selectSingleUnit(unit);}
                            viewer.gameTurnMgr.doGameTurn(0);rows.push([g.currentTick,g.getHash()]);}
                        viewer.gameTurnMgr.doGameTurn(0);finished=viewer.gameTurnMgr.isFinished();
                    }}finally{await viewer.onLeave();}
                }
                const after=clients[0].counts();return {routed:!!routed,admitted,rows,finished,initial:viewerInitial,errors:admissionErrors,
                    counts:{created:after.created-before.created,disposed:after.disposed-before.disposed}};
            };
            const good=await open("selector",records[0],entries[0][0]);
            const rejects:any[]=[];
            for(const arm of ["unknown","wrong-seed","snapshot","wrong-size","missing-terminal","duplicate-checkpoint","past-terminal-action"]){
                const bad=new Replay();bad.unserialize(records[0].serialize());
                if(arm==="unknown")bad.gameOpts.lanCanonicalOrderHash="future";
                if(arm==="wrong-seed")bad.gameOpts.lanSeedMillis+=1000;
                if(arm==="snapshot")bad.worldState={};
                if(arm==="wrong-size")bad.gameOpts.mapSizeBytes++;
                if(arm==="missing-terminal")bad.hashCheckpoints.pop();
                if(arm==="duplicate-checkpoint")bad.hashCheckpoints.push({...bad.hashCheckpoints.at(-1)!});
                if(arm==="past-terminal-action")bad.actionRecords.push({...bad.actionRecords.at(-1)!,tick:bad.finishedTick});
                bad.name="Authored invalid LAN "+arm;const id=await clients[0].storage.saveReplay(bad,true);
                const entry=(await clients[0].storage.loadList(true)).find((r:any)=>r.id===id)!;
                rejects.push({arm,selector:await open("selector",bad,entry),direct:await open("direct",bad,entry)});
            }
            const late=await open("direct",records[0],entries[0][0],true);
            playback={initial,good,rejects,late};
        }
        return {variant,shell:m.shell,finalIdentity,admissions,errors,hashes,localHud,canonicalHashes,playback,terminal};
    }finally{for(const c of clients)closeLive(c.screen);for(const match of matches)match.dispose();f.dispose();}
};
