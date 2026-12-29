import * as THREE from "three";
import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {EventDispatcher} from "@/util/event";
import {BoxedVar} from "@/util/BoxedVar";
import {SuperWeaponStatus} from "@/game/SuperWeapon";
import {EventType} from "@/game/event/EventType";
import {OrderType} from "@/game/order/OrderType";
import {CombatantUi} from "@/gui/screen/game/CombatantUi";
import {SidebarItemTargetType} from "@/gui/screen/game/component/hud/viewmodel/SidebarModel";
import {WorldInteraction} from "@/gui/screen/game/worldInteraction/WorldInteraction";
import {UnitSelectionHandler} from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import {DefaultActionHandler} from "@/gui/screen/game/worldInteraction/DefaultActionHandler";
import {RepairMode} from "@/gui/screen/game/worldInteraction/RepairMode";
import {SellMode} from "@/gui/screen/game/worldInteraction/SellMode";
import {BeaconMode} from "@/gui/screen/game/worldInteraction/BeaconMode";
import {SpecialActionMode} from "@/gui/screen/game/worldInteraction/SpecialActionMode";
import {KeyBinds} from "@/gui/screen/game/worldInteraction/keyboard/KeyBinds";
import {KeyCommandType} from "@/gui/screen/game/worldInteraction/keyboard/KeyCommandType";
import {KeyboardHandler} from "@/gui/screen/game/worldInteraction/keyboard/KeyboardHandler";
import {SuperWeaponFxHandler} from "@/engine/renderable/fx/handler/SuperWeaponFxHandler";
import {RenderableContainer} from "@/engine/gfx/RenderableContainer";
import {PointerType} from "@/engine/type/PointerType";
import {IsoCoords} from "@/engine/IsoCoords";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";

export type SpecialCleanupRoute="repair"|"sell"|"group"|"empty-group"|"ordinary";
export function runSpecialTargetCleanup(stock=false,route:SpecialCleanupRoute="repair",activateAfter=false){
    const defs=rules.clone().mergeWith(new IniFile(`[General]
ChronoDelay=6
RefundPercent=50%
[AudioVisual]
ChronoPlacement=BenchPreview
[BuildingTypes]
1=SOURCETOWER
2=WORKS
[DEPOT]
Strength=500
Power=200
Sight=15
[SOURCETOWER]
SuperWeapon=SELECTSOURCE
Strength=200
Owner=Indigo,Ochre
Power=-20
Sight=15
[WORKS]
Strength=1000
Cost=100
Owner=Indigo,Ochre
Sight=8
Repairable=yes
ClickRepairable=yes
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
Speed=6
Sight=10
SpeedType=Track
CanPassiveAquire=no
[Clear]
Track=100%
Wheel=100%`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored special target cleanup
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
1=30026
[Structures]
0=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Blue,SOURCETOWER,256,20,21,0,None,0,0,1,Guard,0,0,0,0,0
2=Blue,WORKS,128,24,25,0,None,0,0,1,Guard,0,0,0,0,0
3=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,VAN,256,23,22,0,Guard,None,0,0,0,0,0,0
`);
    const {game,local,actions,turns,factory,queue}=startAuthoredNpatchSkirmish(defs,map,stock?"none":"extended-169",
        art.clone().mergeWith(new IniFile("[SOURCETOWER]\nFoundation=1x1\n[WORKS]\nFoundation=1x1")));
    const objects=game.world.getAllObjects() as any[],van=objects.find(o=>o.name==="VAN"&&o.owner===local&&o.tile.rx===23),
        works=objects.find(o=>o.name==="WORKS"),destination=game.map.tiles.getByMapCoords(26,23);
    const activeSw=()=>local.superWeaponsTrait.get("SELECTSOURCE");
    const step=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
    const wait=(p:()=>boolean,max=350)=>{for(let i=0;i<max&&!p();i++)step();if(!p())throw Error("condition timed out "+game.currentTick);};
    const nop=()=>undefined;
    const renderer={onFrame:new EventDispatcher<any,number>()};
    const scene=new THREE.Group(),container=new RenderableContainer(scene),created:any[]=[];
    // The production FX handler receives a minimal renderable adapter with
    // genuinely attached authored geometry and real material disposal events.
    const renderableManager={
        createAnim(name:string,configure:any){
            const geometry=new THREE.RingGeometry(.4,.6,12),material=new THREE.MeshBasicMaterial({color:0x46b3ff});
            const mesh=new THREE.Mesh(geometry,material),record={name,geometryDisposals:0,materialDisposals:0,mesh};
            geometry.addEventListener("dispose",()=>record.geometryDisposals++);
            material.addEventListener("dispose",()=>record.materialDisposals++);
            const anim={create3DObject:nop,get3DObject:()=>mesh,update:nop,setPosition:(p:any)=>mesh.position.copy(p),
                dispose(){geometry.dispose();material.dispose();}};
            configure(anim);container.add(anim);created.push(record);return anim;
        },
        createTransientAnim:nop,getRenderableContainer:()=>container
    };
    const fx=new SuperWeaponFxHandler(game,renderableManager as any,{} as any);
    fx.init();
    let pointerId=PointerType.Default,hover:any={tile:van.tile,gameObject:van},groupLineCalls=0;
    const pointer={getPosition:()=>({x:50,y:50}),setPointerType:(p:PointerType)=>{pointerId=p;}};
    const worldScene={viewport:{x:0,y:0,width:100,height:100},add:nop,remove:nop,
        cameraPan:{getPan:()=>({x:0,y:0}),setPan:nop},onBeforeCameraUpdate:new EventDispatcher<any,any>()};
    IsoCoords.init({x:0,y:0});
    const selector=new UnitSelectionHandler(worldScene,{},local,game.getUnitSelection(),{},2,game.rules.npatchEdition,game);
    const defaultActions=DefaultActionHandler.factory(renderableManager,game.getUnitSelection(),selector,local,game.map,game,game.rules.audioVisual);
    const handlers=new Map<string,(event:any)=>void>(),pointerEvents={
        intersectionsEnabled:true,addEventListener:(_scope:string,event:string,fn:any)=>handlers.set(event,fn),
        removeEventListener:(_scope:string,event:string)=>handlers.delete(event)};
    const docHandlers=new Map<string,(event:any)=>void>();
    const doc={addEventListener:(event:string,fn:any)=>docHandlers.set(event,fn),removeEventListener:(event:string)=>docHandlers.delete(event)};
    const panning={setPaused:nop,dispose:nop},scrolling={cancel:nop,setPaused:nop,isScrolling:()=>false,resetInput:nop,dispose:nop};
    const mapHover={onHoverChange:new EventDispatcher<any,any>(),update:nop,getCurrentHover:()=>hover,dispose:nop};
    const tooltip={init:nop,dispose:nop,reset:nop};
    const binds=new KeyBinds(undefined,"",new IniFile("[Hotkey]")).loadHotKeys(new IniFile("[Hotkey]\nTeamSelect_1=49\nTeamSelect_2=50"));
    const keyboard=new KeyboardHandler(binds,false),arrows={handleKeyDown:nop,handleKeyUp:nop,cancel:nop};
    const minimap={minimap:Object.fromEntries(["onClick","onRightClick","onMouseOver","onMouseMove","onMouseOut"].map(key=>[key,new EventDispatcher<any,any>()]))};
    const targetLines={forceShow:()=>groupLineCalls++,dispose:nop};
    const interaction=new WorldInteraction(worldScene,pointer,pointerEvents,panning,scrolling,mapHover,tooltip,{},selector,
        defaultActions,keyboard,arrows,{cancel:nop},minimap,{},doc as any,renderer,targetLines,{value:false},{value:false},undefined);
    interaction.init();
    const sidebar={repairMode:false,sellMode:false,updateAvailableObjects:nop,updateSuperWeapons:nop,updateFromQueue:nop};
    const repair=RepairMode.factory(game,local,sidebar,pointer,renderer),sell=SellMode.factory(game,local,sidebar,pointer,renderer),beacon=BeaconMode.factory(pointer,renderer);
    const hud:any={};
    for(const key of ["onSidebarSlotClick","onSidebarTabClick","onRepairButtonClick","onSellButtonClick","onCreditsTick","onMessagesTick","onScrollButtonClick","onCommandBarButtonClick"])
        hud[key]=new EventDispatcher<any,any>();
    const ui=new CombatantUi(game,local,true,queue,factory,sidebar,renderer,worldScene,{},{},{play:nop},{play:nop},{},{},pointer,
        {cheatsEnabled:new BoxedVar(false),fps:new BoxedVar(false)},new BoxedVar(false),{},{},renderableManager,fx,{},{});
    (ui as any).worldInteraction=interaction;
    (ui as any).initHudEventListeners(hud,sell,repair,beacon,interaction);
    (ui as any).initKeyboardCommands(interaction);
    const commands:number[]=[],repairs:number[]=[],sells:number[]=[],activations:number[]=[];
    defaultActions.onOrder.subscribe(({orderType,target})=>{commands.push(orderType);const ids=selector.getSelectedUnits().map(o=>o.id);
        if(target.obj)actions.orderUnits(ids,orderType,target.obj.id);else actions.orderUnits(ids,orderType,target.tile.rx,target.tile.ry);});
    repair.onExecute.subscribe(o=>repairs.push(o.id));sell.onExecute.subscribe(o=>sells.push(o.id));
    game.events.subscribe(EventType.SuperWeaponActivate,()=>activations.push(game.currentTick));
    const click=(at:any)=>{hover=at;const event={button:0,pointer:{x:50,y:50}};
        handlers.get("mousedown")!(event);handlers.get("mouseup")!(event);};
    const key=(n:number)=>docHandlers.get("keydown")!({key:String(n),keyCode:48+n,altKey:false,ctrlKey:false,shiftKey:false,metaKey:false,preventDefault:nop,stopPropagation:nop});
    const fireFrame=(ms:number)=>renderer.onFrame.dispatch(renderer,ms);
    const selected=()=>selector.getSelectedUnits().map(o=>o.id);
    const sample=()=>({tick:game.currentTick,position:[van.tile.rx,van.tile.ry],hp:works.healthTrait.getHitPoints(),preview:scene.children.length,children:container.getChildren().length,mode:interaction.getMode()?.constructor.name??null,
        pointer:pointerId,repair:sidebar.repairMode,sell:sidebar.sellMode,selection:selected(),hash:game.getHash(),
        disposal:created.map(c=>[c.geometryDisposals,c.materialDisposals]),armed:activeSw().status===SuperWeaponStatus.Ready});
    try{
        wait(()=>activeSw().status===SuperWeaponStatus.Ready);for(let i=0;i<15;i++)step();
        selector.selectSingleUnit(van);selector.createGroup(1);
        if(route==="ordinary"){
            key(1);const selectedBeforeMove=sample();click({tile:destination});step();
            return {route,commands,after:sample(),selectedBeforeMove,van:van.id,works:works.id,groupLineCalls,activations};
        }
        hud.onSidebarSlotClick.dispatch(hud,{button:0,target:{type:SidebarItemTargetType.Special,rules:activeSw().rules}});
        if(!(interaction.getMode() instanceof SpecialActionMode))throw Error("Special targeting did not arm");
        click({tile:van.tile,gameObject:van});container.processRenderQueue();
        const before=sample();
        hover={tile:works.tile,gameObject:works};
        if(route==="repair")hud.onRepairButtonClick.dispatch(hud);
        else if(route==="sell")hud.onSellButtonClick.dispatch(hud);
        else key(route==="group"?1:2);
        fireFrame(100);
        const switched=sample(),noQueuedAction=!queue.getLast();
        // For the repair/sell paths prove the new mode accepts its actual
        // structure click; for group recall prove ordinary move dispatch.
        if(route==="repair"||route==="sell")click(hover);
        else if(route==="group")click({tile:destination});
        const afterClick=sample();
        if(route==="empty-group")interaction.setMode(undefined);
        let afterLaunch:ReturnType<typeof sample>|undefined;
        if(activateAfter){
            // A later genuine activation can originate elsewhere (e.g. the
            // direct command API), with no newly created targeting preview.
            actions.activateSuperWeapon("SELECTSOURCE",{rx:23,ry:22},{rx:26,ry:23});
            wait(()=>activations.length===1);wait(()=>van.tile.rx===26&&van.tile.ry===23);
            afterLaunch=sample();
        }
        // Host teardown is the normal second release site. Previously it
        // reached the same stale preview reference despite removal from scene.
        fx.dispose();
        const afterTeardown=sample();
        return {route,before,switched,afterClick,afterLaunch,afterTeardown,noQueuedAction,van:van.id,works:works.id,groupLineCalls,
            commands,repairs,sells,activations};
    }finally{
        (ui as any).hudDisposables.dispose();ui.dispose();interaction.dispose();
        turns.dispose();game.dispose();
    }
}
