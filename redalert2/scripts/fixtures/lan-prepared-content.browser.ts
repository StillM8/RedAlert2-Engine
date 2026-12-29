// Real lazy Engine mount, actual LAN setup and rooms, GameScreen admission,
// genuine GameFactory and LanLockstepTurnManager. Asset-free view/terrain seam.
import { deferredMount, deferredCommon, closeLive } from "./campaign-replay-admission.browser";
import { Engine } from "@/engine/Engine";
import { MapSupport } from "@/engine/MapSupport";
import { LanSetupScreen } from "@/gui/screen/mainMenu/lan/LanSetupScreen";
import { GameScreen } from "@/gui/screen/game/GameScreen";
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
    const effective=await Engine.prepareCampaignReplayContentIdentity();
    const after=screen.roomSession.contentIdentity;
    await screen.onLeave();screen.roomSession.dispose();
    return {shell:m.shell,before,after,effective,errors};
};
w.launchPreparedRoom=async(identities:[string,string])=>{
    const f=createLanMapFixture(identities),file=source();
    try{
        f.cache[1].set(file.filename,file);f.initial(file,true);f.connect();await f.flush();
        const launches:any[]=[];f.host.onLaunch.subscribe(d=>launches[0]=d);f.guest.onLaunch.subscribe(d=>launches[1]=d);
        const host=f.host.getSnapshot(),guest=f.guest.getSnapshot();
        if(host.canStart){f.host.startGame({screenType:0});await f.flush();}
        return {host:host.roomState?.contentIdentity??null,guest:guest.roomState?.contentIdentity??null,
            canStart:host.canStart,launches:launches.map(d=>({identity:d?.contentIdentity,gameId:d?.gameId,local:d?.localPlayerName}))};
    }finally{f.dispose();}
};
function buildScreen(m:Awaited<ReturnType<typeof setupMount>>,match:LanMatchSession,errors:string[],options:{lateDrift?:boolean}={}){
    const screen:any=Object.create(GameScreen.prototype);let created=0,disposed=0;
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const common=deferredCommon(m);
    Object.assign(screen,common,{replayManager:{},toastApi:{push:noop},loadUi:()=>({}),
        loadingScreenApiFactory:{create:()=>({dispose:noop,onLoadProgress:(percent:number)=>match.reportLoadProgress(percent)})},
        onGameStart:(_local:any,g:any)=>g.start(),
        handleMapLoadError:(e:any)=>errors.push(String(e)),
        handleGameLoadError:(e:any)=>errors.push(String(e)),
        messageBoxApi:{show:(s:string)=>errors.push(s)},
        gameLoader:{clearStaticCaches:noop,load:async(gameId:string,timestamp:number,opts:any,map:any,playerName:string,solo:boolean)=>{
            created++;
            const cfg=Engine.getRules().clone().mergeWith(new IniFile("[Clear]\nTrack=100%\nWheel=100%\nFoot=100%\n"));
            const modes=new GameModes(new IniFile("[Battle]\n1=Battle,Fixture,local.ini,standard,yes"),()=>cfg);
            const game=GameFactory.create(map,terrain as any,cfg,Engine.getArt(),Engine.getAi(),new IniFile(),[],gameId,timestamp,opts,
                modes,solo,{},undefined,new BoxedVar(false),new BoxedVar(-1));
            const orig=game.dispose.bind(game);game.dispose=()=>{disposed++;orig();};
            game.init(game.resolveLocalPlayerForSession(playerName));
            if(options.lateDrift)mountIniFiles(Engine.vfs,"late-authored-rules",
                {[Engine.customRulesFileName]:"[MECHANIC]\nStrength=99\n"},ResourceLayer.MapOverride);
            return {game,theater:{type:map.theaterType},hudSide:0,cameoFilenames:[]};
        }}});
    return {screen,counts:()=>({created,disposed})};
}
w.runPreparedLanGame=async(variant:"same"|"wrong-map"|"wrong-content"|"late-content"|"missing-identity")=>{
    (Engine as any).unloadTheater=noop;(MapSupport as any).check=()=>undefined;
    const m=await setupMount(67);
    const finalIdentity=await Engine.prepareCampaignReplayContentIdentity();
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
            const match=new LanMatchSession(f.mesh[i] as any,launch);matches.push(match);
            const client=buildScreen(m,match,errors,{lateDrift:variant==="late-content"});clients.push(client);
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
            local:c.screen.game?.localPlayer?.name??null,hash:c.screen.game?.getHash()??null,replayIdentity:c.screen.replay?.modHash??null}));
        if(!complete)return {variant,shell:m.shell,finalIdentity,admissions,errors:[...errors,"LAN admission did not resolve"],hashes:[]};
        const hashes:any[]=[];
        if(variant==="same"){
            for(let tick=0;tick<10;tick++){
                for(let i=0;i<50&&clients.some(c=>c.screen.game.currentTick===tick);i++){
                    for(const c of clients)if(c.screen.game.currentTick===tick)c.screen.gameTurnMgr.doGameTurn(0);
                    await f.flush();
                }
                hashes.push(clients.map(c=>[c.screen.game.currentTick,c.screen.game.getHash()]));
            }
        }
        return {variant,shell:m.shell,finalIdentity,admissions,errors,hashes};
    }finally{for(const c of clients)closeLive(c.screen);for(const match of matches)match.dispose();f.dispose();}
};
