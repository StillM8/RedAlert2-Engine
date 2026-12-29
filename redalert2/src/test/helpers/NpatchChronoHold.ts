import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {QueueType,QueueStatus} from "@/game/player/production/ProductionQueue";
import {SuperWeaponStatus} from "@/game/SuperWeapon";
import {EventType} from "@/game/event/EventType";
import {CombatantUi} from "@/gui/screen/game/CombatantUi";
import {SidebarItemTargetType} from "@/gui/screen/game/component/hud/viewmodel/SidebarModel";
import {PointerType} from "@/engine/type/PointerType";
import {EventDispatcher} from "@/util/event";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import type {NpatchEdition} from "@/extensions/npatch/Edition";

export type ChronoInterruption="none"|"power"|"power-restored"|"charge"|"charge-restored"|"unrelated";
export function runChronoHold(edition:NpatchEdition,interrupt:ChronoInterruption="power-restored",frame=true,retry=false){
    const cfg=rules.clone(),graphics=art.clone();
    cfg.mergeWith(new IniFile(`[General]
BuildSpeed=0.01
RefundPercent=50%
ChronoDelay=5
[BuildingTypes]
1=SOURCETOWER
2=POWERBOX
3=SMALLBOX
[DEPOT]
ConstructionYard=yes
Factory=BuildingType
BaseNormal=yes
Sight=20
Power=0
TechLevel=-1
[SOURCETOWER]
SuperWeapon=SELECTSOURCE
Strength=200
Owner=Indigo,Ochre
Power=-100
Sight=15
Cost=250
[POWERBOX]
Strength=200
Owner=Indigo,Ochre
Power=150
Cost=100
TechLevel=1
Adjacent=8
BuildCat=Power
BaseNormal=yes
[SMALLBOX]
Strength=100
Owner=Indigo,Ochre
Power=20
Cost=80
TechLevel=1
[SuperWeaponTypes]
0=SELECTSOURCE
1=PLACEDEST
[SELECTSOURCE]
Type=ChronoSphere
PreClick=yes
IsPowered=yes
RechargeTime=0.02
SW.InitialReady=yes
[PLACEDEST]
Type=ChronoWarp
PostClick=yes
PreDependent=ChronoSphere
IsPowered=no
[VAN]
Strength=100
ROT=8
TechLevel=1
Sight=5
SpeedType=Track
[Clear]
Track=100%
Wheel=100%`));
    graphics.mergeWith(new IniFile("[SOURCETOWER]\nFoundation=1x1\n[POWERBOX]\nFoundation=1x1\n[SMALLBOX]\nFoundation=1x1"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored interrupted two-click warp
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
0=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Blue,SOURCETOWER,256,20,21,0,None,0,0,1,Guard,0,0,0,0,0
2=Blue,POWERBOX,256,18,20,0,None,0,0,1,Guard,0,0,0,0,0
3=Blue,SMALLBOX,256,19,20,0,None,0,0,1,Guard,0,0,0,0,0
4=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,VAN,256,23,22,0,Guard,None,0,0,0,0,0,0
`);
    const {game,local,actions,turns,factory,queue}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
    const sw=()=>local.superWeaponsTrait.get("SELECTSOURCE");
    let destroyedPreviews=0,preview=false,mode:any,created=0;
    const pointerCalls:PointerType[]=[], pointer={setPointerType:(p:PointerType)=>{pointerCalls.push(p);}};
    const renderer={onFrame:new EventDispatcher<any,any>()};
    const worldInteraction={
        getMode:()=>mode, isEnabled:()=>true,
        setMode(next:any){if(mode!==next){mode?.cancel();pointer.setPointerType(PointerType.Default);}
            mode=next;next?.enter();},
    };
    const ui=new CombatantUi(game,local,true,queue,factory,{updateAvailableObjects(){},updateSuperWeapons(){},updateFromQueue(){}},renderer,
        {},{}, {},{play(){}},{play(){}},{},{},pointer,{},{},{},{},{},
        {createChronoSphereAnim(){created++;preview=true;},disposeChronoSphereAnim(){destroyedPreviews++;preview=false;}}, {},{});
    // Only the graphics/interaction adapter is synthetic. The sidebar input
    // handler, mode factory, frame listener, pushed actions, and game are real.
    (ui as any).worldInteraction=worldInteraction;
    (ui as any).initGameEventListeners();
    const activations:any[]=[];
    game.events.subscribe(EventType.SuperWeaponActivate,(e:any)=>{
        if(e.owner===local)activations.push({tick:game.currentTick,from:[e.atTile?.rx,e.atTile?.ry],to:[e.atTile2?.rx,e.atTile2?.ry]});
    });
    const tick=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
    const step=(n:number)=>{while(n-->0)tick();};
    const wait=(pred:()=>boolean,max=500)=>{for(let i=0;i<max&&!pred();i++)tick();if(!pred())throw Error("Wait condition did not occur");};
    const object=(name:string)=>local.getOwnedObjects().find(o=>o.name===name);
    const tile=(rx:number,ry:number)=>game.map.tiles.getByMapCoords(rx,ry);
    const van=object("VAN")!,position=()=>[van.tile.rx,van.tile.ry],from=tile(23,22),to=tile(26,23);
    const click=(cell:any)=>{if(!mode)return false;if(mode.execute({tile:cell})!==false)mode=undefined;return true;};
    const open=()=>{(ui as any).handleSidebarSlotClick({button:0,target:{type:SidebarItemTargetType.Special,rules:sw().rules}});if(!mode)throw Error("Chronosphere did not arm via sidebar");};
    const render=()=>renderer.onFrame.dispatch(renderer);
    try {
        wait(()=>sw()?.status===SuperWeaponStatus.Ready);step(30);
        open();click(from);const initialPreview=preview,firstMode=!!mode,firstNoOrder=!queue.getLast(),before=position();
        if(interrupt==="power"||interrupt==="power-restored"||interrupt==="unrelated"){
            const source=object(interrupt==="unrelated"?"SMALLBOX":"POWERBOX")!;
            actions.sellBuilding(source.id);wait(()=>!game.world.hasObjectId(source.id));
        }
        if(interrupt==="charge"||interrupt==="charge-restored"){
            actions.activateSuperWeapon("SELECTSOURCE",tile(29,29),tile(31,29));tick();
        }
        const heldStatus=sw().status,lowPower=local.powerTrait.isLowPower();
        if(frame)render();
        const afterFrameMode=!!mode,afterFramePreview=preview;
        if(interrupt==="power-restored"){
            actions.queueForProduction(QueueType.Structures,ObjectType.Building,"POWERBOX",1);
            const production=local.production.getQueue(QueueType.Structures);
            wait(()=>production.status===QueueStatus.Ready,800);
            actions.placeBuilding("POWERBOX",18,20);wait(()=>!local.powerTrait.isLowPower());
            wait(()=>sw().status===SuperWeaponStatus.Ready);
        }
        if(interrupt==="charge-restored")wait(()=>sw().status===SuperWeaponStatus.Ready);
        const readyAtSecond=sw().status,preCount=activations.length;
        const secondModeBefore=!!mode;
        click(to);const sent=!!queue.getLast(),previewAfterClick=preview,pointerReset=pointerCalls.at(-1)===PointerType.Default;
        step(80);const after=position(),newLaunches=activations.slice(preCount);
        let retryResult;
        if(retry){
            wait(()=>sw().status===SuperWeaponStatus.Ready);
            open();click(from);click(to);step(80);retryResult=position();
        }
        return {initialPreview,firstMode,firstNoOrder,before,heldStatus,lowPower,afterFrameMode,afterFramePreview,
            readyAtSecond,secondModeBefore,sent,previewAfterClick,pointerReset,after,newLaunches,retryResult,created,destroyedPreviews,activations};
    } finally {ui.dispose();turns.dispose();game.dispose();}
}
