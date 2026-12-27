import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {EventDispatcher} from "@/util/event";
import {BoxedVar} from "@/util/BoxedVar";
import {IsoCoords} from "@/engine/IsoCoords";
import {CombatantUi} from "@/gui/screen/game/CombatantUi";
import {CommandBarButtonType} from "@/gui/screen/game/component/hud/commandBar/CommandBarButtonType";
import {WorldInteraction} from "@/gui/screen/game/worldInteraction/WorldInteraction";
import {UnitSelectionHandler} from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import {DefaultActionHandler} from "@/gui/screen/game/worldInteraction/DefaultActionHandler";
import {KeyBinds} from "@/gui/screen/game/worldInteraction/keyboard/KeyBinds";
import {KeyboardHandler} from "@/gui/screen/game/worldInteraction/keyboard/KeyboardHandler";
import {FactoryType} from "@/game/rules/TechnoRules";
import {EventType} from "@/game/event/EventType";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";

export function runBaseTypeSelect(stock=false,hudRoute=false){
    const buildings=[
        ["YARD","ConstructionYard=yes\nFactory=BuildingType\nUndeploysInto=MOBILE"],
        ["OTHERYARD","ConstructionYard=yes\nFactory=BuildingType\nUndeploysInto=OTHERMOBILE"],
        ["SPECIALYARD","ConstructionYard=yes\nFactory=BuildingType\nUndeploysInto=SPECIALMCV"],
        ["OUTPOST","UndeploysInto=PORTABLE"],["FACTA","Factory=UnitType"],["FACTB","Factory=UnitType"]
    ];
    const vehicles=[["MOBILE","DeploysInto=YARD"],["OTHERMOBILE","DeploysInto=OTHERYARD"],
        ["SPECIALMCV","DeploysInto=SPECIALYARD\nGroupAs=AuthoredGroup"],["GROUPPEER","GroupAs=AuthoredGroup"],
        ["PORTABLE","DeploysInto=OUTPOST"],["ORDINARY",""]];
    const cfg=rules.clone().mergeWith(new IniFile(`[General]
BaseUnit=MOBILE,OTHERMOBILE,SPECIALMCV
[BuildingTypes]
${buildings.map(([n],i)=>`${i+1}=${n}`).join("\n")}
[VehicleTypes]
${vehicles.map(([n],i)=>`${i+1}=${n}`).join("\n")}
${buildings.map(([n,fields])=>`[${n}]\n${fields}\nStrength=500\nOwner=Indigo,Ochre\nSight=10\nSelectable=yes\nTechLevel=-1`).join("\n")}
${vehicles.map(([n,fields])=>`[${n}]\n${fields}\nStrength=100\nOwner=Indigo,Ochre\nSpeed=6\nSight=10\nROT=12\nMovementZone=Normal\nSpeedType=Track\nSelectable=yes\nCanPassiveAquire=no\nCanRetaliate=no\nLocomotor={4A582741-9839-11d1-B709-00A024DDAFD1}\nTechLevel=-1`).join("\n")}
[Clear]
Track=100%
Wheel=100%
Foot=100%`));
    const graphics=art.clone().mergeWith(new IniFile(buildings.map(([n])=>`[${n}]\nFoundation=1x1`).concat(vehicles.map(([n])=>`[${n}]\nVoxel=yes`)).join("\n")));
    // The first two instances of each ordinary family are on-screen; third
    // instances are deliberately outside the actual viewport-hit adapter.
    const structures=[
        ["Blue","YARD",20,20],["Blue","YARD",22,20],["Blue","YARD",29,24],
        ["Amber","YARD",30,25],["Blue","OTHERYARD",23,20],["Blue","SPECIALYARD",24,20],
        ["Blue","FACTA",25,21],["Blue","FACTB",26,21],["Amber","FACTA",30,24],
        ["Blue","OUTPOST",23,21]
    ];
    const units=[
        ["Blue","MOBILE",20,22],["Blue","MOBILE",22,22],["Blue","MOBILE",29,25],["Amber","MOBILE",30,26],
        ["Blue","OTHERMOBILE",23,22],["Blue","SPECIALMCV",24,22],["Blue","GROUPPEER",25,22],
        ["Blue","PORTABLE",24,23],["Blue","PORTABLE",25,23],
        ["Blue","ORDINARY",20,23],["Blue","ORDINARY",22,23],["Blue","ORDINARY",29,26],["Amber","ORDINARY",31,26]
    ];
    const map=new MapFile().fromString(`[Basic]
Name=Authored base type selection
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
1=26030
[Structures]
${structures.map(([h,n,x,y],i)=>`${i}=${h},${n},256,${x},${y},0,None,0,0,1,Guard,0,0,0,0,0`).join("\n")}
[Units]
${units.map(([h,n,x,y],i)=>`${i}=${h},${n},256,${x},${y},0,Guard,None,0,0,0,0,0,0`).join("\n")}
`);
    const {game,local,turns,factory,queue}=startAuthoredNpatchSkirmish(cfg,map,stock?"none":"extended-169",graphics);
    const objects=game.world.getAllObjects() as any[],own=(name:string)=>objects.filter(o=>o.owner===local&&o.name===name).sort((a,b)=>a.tile.rx-b.tile.rx);
    const mcv=own("MOBILE").sort((a,b)=>Number(b.tile.rx===20)-Number(a.tile.rx===20)||a.tile.rx-b.tile.rx),yards=own("YARD"),ordinary=own("ORDINARY"),portable=own("PORTABLE"),factories=[own("FACTA")[0],own("FACTB")[0]],
        authored=[own("SPECIALMCV")[0],own("GROUPPEER")[0]],others=[own("OTHERMOBILE")[0],own("OTHERYARD")[0]],foreign=objects.filter(o=>o.owner?.name==="Amber");
    const nop=()=>undefined,renderer={onFrame:new EventDispatcher<any,any>()};
    const worldScene={viewport:{x:0,y:0,width:100,height:100},add:nop,remove:nop,
        cameraPan:{getPan:()=>({x:0,y:0}),setPan:nop},onBeforeCameraUpdate:new EventDispatcher<any,any>()};
    let hover:any={tile:mcv[0].tile,gameObject:mcv[0]};
    const hit={getEntitiesAtScreenBox:()=>objects.filter(o=>o.tile.rx<28).map(gameObject=>({gameObject}))};
    const selector=new UnitSelectionHandler(worldScene,{},local,game.getUnitSelection(),hit,2,game.rules.npatchEdition,game);
    const renderableManager={};
    const defaultActions=DefaultActionHandler.factory(renderableManager,game.getUnitSelection(),selector,local,game.map,game,game.rules.audioVisual);
    const handlers=new Map<string,(e:any)=>void>(),pointerEvents={intersectionsEnabled:true,
        addEventListener:(_scope:string,event:string,fn:any)=>handlers.set(event,fn),removeEventListener:(_scope:string,event:string)=>handlers.delete(event)};
    const pointer={getPosition:()=>({x:50,y:50}),setPointerType:nop};
    const docHandlers=new Map<string,(e:any)=>void>();
    const browser=typeof document!=="undefined";
    const doc=browser?document:{addEventListener:(e:string,fn:any)=>docHandlers.set(e,fn),removeEventListener:(e:string)=>docHandlers.delete(e)};
    const panning={setPaused:nop,dispose:nop},scrolling={cancel:nop,setPaused:nop,isScrolling:()=>false,resetInput:nop,dispose:nop},
        mapHover={onHoverChange:new EventDispatcher<any,any>(),update:nop,getCurrentHover:()=>hover,dispose:nop},
        tooltip={init:nop,dispose:nop,reset:nop},arrows={handleKeyDown:nop,handleKeyUp:nop,cancel:nop};
    const binds=new KeyBinds(undefined,"",new IniFile("[Hotkey]")).loadHotKeys(new IniFile("[Hotkey]\nTypeSelect=84"));
    const keyboard=new KeyboardHandler(binds,false),minimap={minimap:Object.fromEntries(["onClick","onRightClick","onMouseOver","onMouseMove","onMouseOut"].map(k=>[k,new EventDispatcher<any,any>()]))};
    const targetLines={forceShow:nop,dispose:nop};
    IsoCoords.init({x:0,y:0});
    const interaction=new WorldInteraction(worldScene,pointer,pointerEvents,panning,scrolling,mapHover,tooltip,hit,selector,defaultActions,keyboard,arrows,
        {cancel:nop},minimap,{},doc as Document,renderer,targetLines,{value:false},{value:false},undefined);
    interaction.init();
    const hud:any={};for(const k of ["onSidebarSlotClick","onSidebarTabClick","onRepairButtonClick","onSellButtonClick","onCreditsTick","onMessagesTick","onScrollButtonClick","onCommandBarButtonClick"])hud[k]=new EventDispatcher<any,any>();
    const ui=new CombatantUi(game,local,true,queue,factory,{},renderer,worldScene,{},{},{play:nop},{play:nop},{},{},pointer,
        {cheatsEnabled:new BoxedVar(false),fps:new BoxedVar(false)},new BoxedVar(false),{},{},renderableManager,{},{},{});
    (ui as any).worldInteraction=interaction;
    (ui as any).initHudEventListeners(hud,{},{},{},interaction);
    (ui as any).initKeyboardCommands(interaction);
    const selected=()=>selector.getSelectedUnits().map(o=>o.id);
    const ids=(a:any[])=>a.map(o=>o.id);
    const click=(o:any,shiftKey=false)=>{
        hover={tile:o.tile,gameObject:o};
        const event={button:0,pointer:{x:50,y:50},shiftKey};
        handlers.get("mousedown")!(event);handlers.get("mouseup")!(event);
    };
    const press=()=>{
        if(hudRoute)hud.onCommandBarButtonClick.dispatch(hud,CommandBarButtonType.TypeSelect);
        else for(const type of ["keydown","keyup"]){
            const fields={key:"t",keyCode:84,altKey:false,ctrlKey:false,shiftKey:false,metaKey:false};
            if(browser)document.dispatchEvent(new KeyboardEvent(type,{...fields,bubbles:true,cancelable:true}));
            else docHandlers.get(type)!({...fields,type,preventDefault:nop,stopPropagation:nop});
        }
        return selected();
    };
    const orders:any[]=[],updates:any[]=[],changes:any[]=[],selectedEvents:number[]=[];
    game.events.subscribe(EventType.ObjectSelected,e=>{if(e.player===local)selectedEvents.push(e.target.id);});
    const badges=()=>objects.filter(o=>o.isTechno()&&game.getUnitSelection().getOrCreateSelectionModel(o).isSelected()).map(o=>o.id);
    defaultActions.onOrder.subscribe(x=>orders.push(x.orderType));
    selector.onUserSelectionUpdate.subscribe(e=>updates.push({query:e.queryType,selection:ids(e.selection)}));
    selector.onUserSelectionChange.subscribe(e=>changes.push(ids(e.selection)));
    const projection=()=>JSON.stringify({tick:game.currentTick,prng:game.prng.getHash(),objects:objects.map(o=>[o.id,o.getHash()]),players:game.playerList.getAll().map(p=>p.getHash())});
    const scenario=(seeds:any[])=>{
        selector.deselectAll();
        for(const [i,o] of seeds.entries())click(o,i>0);
        const initial=selected(),oldHash=game.getHash(),oldSelectionHash=game.getUnitSelection().getHash(),before=projection();
        const changesStart=changes.length,updatesStart=updates.length,eventsStart=selectedEvents.length;
        const first=press(),firstBadges=badges(),second=press(),secondBadges=badges(),after=projection(),expandedHash=game.getHash();
        const result={initial,first,second,firstBadges,secondBadges,selectedEvents:selectedEvents.slice(eventsStart),uiChanges:changes.slice(changesStart),updates:updates.slice(updatesStart),
            sameProjection:before===after,sameHash:oldHash===expandedHash};
        selector.selectMultipleUnits(seeds);
        return {...result,restoredSelectionHash:game.getUnitSelection().getHash()===oldSelectionHash};
    };
    try{
        for(let i=0;i<5;i++)turns.doGameTurn(game.currentTick*turns.getTurnMillis());
        const report={stock,hudRoute,browser,ids:{mcv:ids(mcv),yards:ids(yards),ordinary:ids(ordinary),portable:ids(portable),
            factories:ids(factories),authored:ids(authored),others:ids(others),foreign:ids(foreign)},
            genuine:{mcvDeploy:mcv[0].rules.deploysInto,yardUndeploy:yards[0].rules.undeploysInto,yardFactory:yards[0].factoryTrait.type===FactoryType.BuildingType,
                mcvBase:game.rules.general.baseUnit.includes(mcv[0].name),otherDeploy:portable[0].rules.deploysInto,owned:[...mcv,...yards].every(o=>o.owner===local&&o.isSpawned),
                visible:[...mcv,...yards].filter(o=>hit.getEntitiesAtScreenBox().some(x=>x.gameObject===o)).map(o=>o.id)},
            mcv:scenario([mcv[0]]),yard:scenario([yards[0]]),mixed:scenario([mcv[0],ordinary[0]]),
            ordinary:scenario([ordinary[0]]),portable:scenario([portable[0]]),factories:scenario([factories[0]]),authored:scenario([authored[0]]),
            bothSeeds:scenario([mcv[0],mcv[2]]),orders,queued:!!queue.getLast()};
        return report;
    }finally{(ui as any).hudDisposables.dispose();ui.dispose();interaction.dispose();turns.dispose();game.dispose();}
}
