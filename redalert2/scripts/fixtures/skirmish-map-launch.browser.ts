import "../../src/setupThreeGlobal";
import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { VirtualFile } from "@/data/vfs/VirtualFile";
import { Engine } from "@/engine/Engine";
import { MapDigest } from "@/engine/MapDigest";
import { MapList } from "@/engine/MapList";
import { TerrainType } from "@/engine/type/TerrainType";
import { GameFactory } from "@/game/GameFactory";
import { GameModes } from "@/game/ini/GameModes";
import { Rules } from "@/game/rules/Rules";
import { MapSelScreen } from "@/gui/screen/mainMenu/mapSel/MapSelScreen";
import { SkirmishScreen } from "@/gui/screen/mainMenu/lobby/SkirmishScreen";
import { HtmlReactElement } from "@/gui/HtmlReactElement";
import { BoxedVar } from "@/util/BoxedVar";
import { rules,art,solidOverlayPack } from "@/test/helpers/AuthoredRelayContent";

// Only authored content. Resource services and the surrounding menu host
// are local fixtures. Map selection, form callbacks, validation, launch
// options, map parser and the small simulated match are production code.
const noop=()=>{}, strings={get:(s:string)=>s.replace(/^NOSTR:/,"")};
const modes=new GameModes(new IniFile("[Battle]\n7=Hold,fixture,lobby.ini,hold,yes"),
    ()=>new IniFile("[MultiplayerDialogSettings]\nUnitCount=0\nMoney=1000"));
const catalog=new MapList(modes),files=new Map<string,VirtualFile>(),reads:string[]=[];
for (const [name,title,fmt] of [["alpha.map","Alpha",4],["missing.map","Missing",4],["old.map","Unsupported",3],["bravo.map","Bravo",4]] as const) {
    const source=`[Basic]
Name=${title}
GameMode=hold
NewINIFormat=${fmt}
MultiplayerOnly=yes
[Map]
Size=0,0,24,24
LocalSize=2,3,19,18
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=19019
1=26026
[Structures]
0=Spawn1,DEPOT,256,20,20,0,None,0,0,1,Guard,0,0,0,0,0
1=Spawn2,DEPOT,256,25,25,0,None,0,0,1,Guard,0,0,0,0,0`;
    const file=VirtualFile.fromBytes(new TextEncoder().encode(source),name);catalog.addFromMapFile(file);
    if(name!=="missing.map") files.set(name,file);
}
const loader={load:async(name:string)=>{
    reads.push(name);await new Promise(r=>setTimeout(r,30));
    const f=files.get(name);if(!f)throw Error("Local authored file is missing");return f.freshReader();
}};
// The ordinary rules registry includes a default payload type even though
// no such action is used here. Supply its harmless authored definition so
// MapSupport checks the genuine catalog rather than being bypassed.
const ini=rules.clone().mergeWith(new IniFile("[NukePayload]\nProjectile=FixtureMarker\nWarhead=DAMAGE\nDamage=0\n[FixtureMarker]\nInvisible=yes"));const typeRules=new Rules(ini);const theater=new IniFile("[General]\n[TileSet0000]\nTilesInSet=1");
Object.assign(Engine,{loadMapList:async()=>catalog,supportsTheater:()=>true,getTheaterIni:()=>theater,getRules:()=>ini});
const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
const w=window as any;w.gate={reads,errors:[],alerts:[],match:null};
const main=document.querySelector("main")!,nav=document.querySelector("nav") as HTMLElement;
let view:any;const renderer={render:(el:any)=>{
    view?.unrender();view=HtmlReactElement.factory(el.props.component,el.props.props);
    view.setSize("100%","auto");view.render();el.props.innerRef?.(view);
    main.replaceChildren(view.getElement());return [view];
}};
const prefs={getItem:(k:string)=>sessionStorage.getItem(k)??undefined,setItem:(k:string,v:string)=>sessionStorage.setItem(k,v),removeItem:(k:string)=>sessionStorage.removeItem(k)};
const messages={alert:async(s:string)=>{w.gate.alerts.push(s);},show:(s:string)=>{w.gate.errors.push(s);},confirm:async()=>true,destroy:noop};
const root={createGameBlocking:async(id:string,stamp:number,_g:string,playerName:string,opts:any,solo:boolean)=>{
    const f=files.get(opts.mapName)!;
    if(MapDigest.compute(f)!==opts.mapDigest||f.getSize()!==opts.mapSizeBytes)throw Error("Wrong map bytes at Start");
    const map=MapFile.fromProfileFile(f.freshReader(),"none");
    const game=GameFactory.create(map,terrain as any,ini,art,new IniFile(),new IniFile(),[],id,stamp,opts,modes,solo,{},undefined,new BoxedVar(false),new BoxedVar(-1));
    const local=game.resolveLocalPlayerForSession(playerName);game.init(local);game.start();for(let i=0;i<5;i++)game.update();
    w.gate.match={name:opts.mapName,mode:opts.gameMode,title:opts.mapTitle,crc:opts.mapDigest,expected:MapDigest.compute(f),tick:game.currentTick,
        player:local.name,ai:opts.aiPlayers.filter(Boolean).length,objects:game.world.getAllObjects().length};
}};
const err={handle:(e:any,s:string)=>w.gate.errors.push(s+": "+e)};
const lobby=new SkirmishScreen(root as any,err,messages,strings,typeRules as any,renderer,loader,catalog as any,modes,prefs);
const picker=new MapSelScreen(strings,renderer,loader,err,messages,prefs,catalog as any,modes,undefined as any,{} as any,{} as any);
const host={setMainComponent:noop,setSidebarMpContent:noop,setSidebarPreview:noop,toggleMainVideo:noop,toggleSidebarPreview:noop,
    getSidebarPreviewSize:()=>({width:120,height:80}),showSidebarButtons:()=>{nav.hidden=false;},hideSidebarButtons:async()=>{nav.hidden=true;},
    setSidebarButtons:(buttons:any[])=>{nav.replaceChildren(...buttons.map(b=>{const n=document.createElement("button");n.textContent=b.label;n.onclick=b.onClick;return n;}));},
    pushScreen:async(_target:any,params:any)=>{await lobby.onStack();await picker.onEnter(params);},
    popScreen:async(params:any)=>{await picker.onLeave();lobby.onUnstack(params);}};
lobby.setController(host);picker.setController(host);void lobby.onEnter();
