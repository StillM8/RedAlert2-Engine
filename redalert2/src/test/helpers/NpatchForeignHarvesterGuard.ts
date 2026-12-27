import {EventDispatcher} from "@/util/event";
import {IsoCoords} from "@/engine/IsoCoords";
import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {ActionsApi} from "@/game/api/ActionsApi";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionType} from "@/game/action/ActionType";
import {OrderType} from "@/game/order/OrderType";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {HarvesterStatus} from "@/game/gameobject/trait/HarvesterTrait";
import {TiberiumTrait} from "@/game/gameobject/trait/TiberiumTrait";
import {CombatantUi} from "@/gui/screen/game/CombatantUi";
import {WorldInteraction} from "@/gui/screen/game/worldInteraction/WorldInteraction";
import {UnitSelectionHandler} from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import {DefaultActionHandler} from "@/gui/screen/game/worldInteraction/DefaultActionHandler";
import {KeyboardHandler} from "@/gui/screen/game/worldInteraction/keyboard/KeyboardHandler";
import {KeyBinds} from "@/gui/screen/game/worldInteraction/keyboard/KeyBinds";
import {BoxedVar} from "@/util/BoxedVar";
import {uint8ArrayToBase64String} from "@/util/string";
import {rules,art} from "./AuthoredRelayContent";
const orePos=[31,25] as const;
function oneOverlayPack(base:number,value:number){
    const index=orePos[0]+512*orePos[1],bytes:number[]=[];
    for(let i=0;i<32;i++){
        const packet:number[]=[];
        const fill=(count:number)=>{if(count)packet.push(0xfe,count&255,count>>8,base);};
        const local=index-i*8192;
        if(local>=0&&local<8192){fill(local);packet.push(0x81,value);fill(8191-local);}
        else fill(8192);
        packet.push(0x80);bytes.push(packet.length&255,packet.length>>8,0,32,...packet);
    }
    return uint8ArrayToBase64String(Uint8Array.from(bytes));
}
export type GuardPhase="gather"|"return";
export type GuardRoute="key"|"wire"|"idle";
export function runForeignHarvesterGuard(stock=false,own=false,phase:GuardPhase="gather",route:GuardRoute="key"){
    const overlays=Array.from({length:26},(_,i)=>"TileOverlay"+(102+i));
    const gemNames=Array.from({length:12},(_,i)=>"TileOverlay"+(27+i));
    const cfg=rules.clone().mergeWith(new IniFile(`[General]
HarvesterUnit=COLLECTOR
HarvesterTooFarDistance=20
[DEPOT]
Sight=20
Power=100
[BuildingTypes]
1=REF
[REF]
Strength=1000
Owner=Indigo,Ochre
Refinery=yes
NumberOfDocks=1
NumberImpassableRows=3
Sight=16
Image=REFIMAGE
[VehicleTypes]
1=COLLECTOR
[COLLECTOR]
TechLevel=1
Strength=300
Owner=Indigo,Ochre
Sight=12
Speed=6
ROT=12
SpeedType=Track
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Harvester=yes
Storage=2
Dock=REF
Selectable=yes
CanPassiveAquire=no
CanRetaliate=no
[AI]
TiberiumNearScan=5
TiberiumFarScan=18
[Tiberiums]
0=AuthoredOre
1=AuthoredGems
[AuthoredOre]
Value=25
[AuthoredGems]
Value=50
[Clear]
Track=100%
Wheel=100%
[Tiberium]
Track=100%
Wheel=100%
Foot=100%
[OverlayTypes]
${overlays.map((name,i)=>`${102+i}=${name}`).join("\n")}
${gemNames.map((name,i)=>`${27+i}=${name}`).join("\n")}
${[...overlays,...gemNames].map(name=>`[${name}]\nTiberium=yes\nLand=Tiberium`).join("\n")}`));
    const graphics=art.clone().mergeWith(new IniFile(`[REFIMAGE]
Foundation=4x3
DockingOffset0=256,0,0
[COLLECTOR]
Voxel=yes
${[...overlays,...gemNames].map(name=>`[${name}]`).join("\n")}`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored opposing ore collector Guard
MultiplayerOnly=yes
[Map]
Size=0,0,32,32
LocalSize=2,3,27,26
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${oneOverlayPack(255,102)}
[OverlayDataPack]
1=${oneOverlayPack(0,8)}
[Waypoints]
0=25025
1=37037
[Structures]
0=Amber,REF,256,25,28,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,36,35,0,None,0,0,1,Guard,0,0,0,0,0
2=Blue,DEPOT,256,30,20,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Amber,COLLECTOR,256,31,26,0,Guard,None,0,0,0,0,0,0
`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Collector guard,fixture.ini,standard,yes"),()=>cfg);
    const game=GameFactory.create(map as any,terrain,cfg,graphics,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,superWeapons:false,
            humanPlayers:["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i})),aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",stock?"none":"extended-169");
    const blue=game.getPlayerByName("Blue"),amber=game.getPlayerByName("Amber"),local=own?amber:blue;
    game.init(local);game.start();
    const actor=amber.getOwnedObjects().find(o=>o.name==="COLLECTOR")!,ref=amber.getOwnedObjects().find(o=>o.name==="REF")!,
        ore=game.world.getAllObjects().find(o=>o.isOverlay()&&o.isTiberium())!;
    if(!ore)throw Error("No ore: "+JSON.stringify(game.world.getAllObjects().map(o=>[o.name,o.type,o.tile?.rx,o.tile?.ry])));
    const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,local.name);
    const records:{tick:number;type:number;who:string;print:string;bytes:number[]}[]=[];
    const turns=new SoloPlayTurnManager(game,local,queue,undefined,{recordActions(tick,actions){
        records.push(...actions.map(a=>({tick,type:(a as any).actionType,who:a.player.name,print:a.print(),bytes:Array.from(a.serialize())})));
    }});turns.init();
    const api=new ActionsApi(game as any,factory,queue,local);
    // Inspect the actual shared action factory's canonical order selection,
    // never inject an object into a foreign player's selection.
    const canonical=()=>(factory.create(ActionType.OrderUnits) as any).orderActionContext
        .getOrCreateSelection(local).getSelectedUnits().map((o:any)=>o.id);
    const read=()=>({tick:game.currentTick,cargo:actor.harvesterTrait.getStoredTiberium(),
        harvest:actor.harvesterTrait.captureState(),ore:game.world.hasObjectId(ore.id)?ore.traits.get(TiberiumTrait).getBailCount():0,
        amber:amber.credits,blue:blue.credits,at:[actor.tile.rx,actor.tile.ry],hp:actor.healthTrait.getHitPoints(),
        task:actor.unitOrderTrait.getCurrentTask()?.constructor.name??null,
        tasks:actor.unitOrderTrait.captureState(),dock:ref.dockTrait.isDocked(actor),reserved:ref.dockTrait.hasReservedDockForUnit(actor),
        hash:game.getHash()});
    const step=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
    const trace:ReturnType<typeof read>[]=[];
    const start=read();
    const desired=phase==="gather"?HarvesterStatus.Harvesting:HarvesterStatus.MovingToRefinery;
    const until=(p:()=>boolean,limit=1000)=>{for(let i=0;i<limit&&!p();i++)step();if(!p())throw Error("Collector phase timeout: "+JSON.stringify(read()));};
    const nop=()=>undefined;
    const selector=new UnitSelectionHandler(undefined,undefined,local,game.getUnitSelection(),undefined,2,game.rules.npatchEdition,game);
    const handler=DefaultActionHandler.factory({createTransientAnim:nop},game.getUnitSelection(),selector,local,game.map,game,game.rules.audioVisual);
    const hoverOrders:number[]=[];handler.onOrder.subscribe(e=>hoverOrders.push(e.orderType));
    let keyboard:KeyboardHandler|undefined,ui:CombatantUi|undefined;
    const browser=typeof document!=="undefined";
    try{
        until(()=>actor.harvesterTrait.status===desired&&game.currentTick>=35);
        const hover={tile:actor.tile,gameObject:actor},shroud=game.mapShroudTrait.getPlayerShroud(local);
        const visible=!shroud.isShrouded(actor.tile,actor.tileElevation);
        handler.update(hover,selector.getSelectedUnits(),false,{},false);
        const pointer=handler.getPointerType(false);
        const clicker=Object.assign(Object.create(WorldInteraction.prototype),{defaultActionHandler:handler,unitSelectionHandler:selector});
        clicker.handleDefaultClickAction(false,true,false,false,{},hover);
        const selected=selector.getSelectedUnits().map(o=>o.id);
        const before=read(),meta={visible,pointer,selected,hoverOrders,canonicalBefore:canonical(),
            owner:actor.owner.name,refOwner:ref.owner.name,local:local.name,ordinary:actor.isVehicle()&&actor.rules.harvester,
            zone:actor.zone,actor:actor.id,ref:ref.id,ore:ore.id,oreAt:[ore.tile.rx,ore.tile.ry],owns:actor.owner===local,friendly:game.areFriendly(actor,local.getOwnedObjects()[0])};
        if(route==="key"){
            IsoCoords.init({x:0,y:0});
            keyboard=new KeyboardHandler(new KeyBinds(undefined,"",new IniFile("[Hotkey]")).loadHotKeys(new IniFile("[Hotkey]\nGuardObject=71")),false);
            const interaction={unitSelectionHandler:selector,targetLines:{forceShow:nop},pausePanning:nop,unpausePanning:nop,
                registerKeyCommand(type:string,command:any){keyboard!.registerCommand(type,command);return this;},
                unregisterKeyCommand(type:string){keyboard!.unregisterCommand(type);return this;}};
            const world={onBeforeCameraUpdate:new EventDispatcher<any,any>(),cameraPan:{getPan:()=>({x:0,y:0}),setPan:nop}};
            ui=new CombatantUi(game,local,true,queue,factory,{}, {},world, {handleOrderPushed:nop},{},{play:nop},{play:nop},
                {},{},{},{cheatsEnabled:new BoxedVar(false),fps:new BoxedVar(false)},new BoxedVar(false),{},{},{},{},{},{});
            (ui as any).worldInteraction=interaction;(ui as any).initKeyboardCommands(interaction);
        }
        const press=()=>{
            if(route==="wire")api.orderUnits([actor.id],OrderType.Guard);
            if(route==="key"){
                const key={key:"g",keyCode:71,altKey:false,ctrlKey:false,shiftKey:false,metaKey:false};
                if(browser){
                    const down=(e:KeyboardEvent)=>keyboard!.handleKeyDown(e),up=(e:KeyboardEvent)=>keyboard!.handleKeyUp(e);
                    document.addEventListener("keydown",down);document.addEventListener("keyup",up);
                    try{document.dispatchEvent(new KeyboardEvent("keydown",{...key,bubbles:true,cancelable:true}));
                        document.dispatchEvent(new KeyboardEvent("keyup",{...key,bubbles:true,cancelable:true}));}
                    finally{document.removeEventListener("keydown",down);document.removeEventListener("keyup",up);}
                }else{keyboard!.handleKeyDown({...key,preventDefault:nop,stopPropagation:nop} as any);keyboard!.handleKeyUp(key as any);}
            }
            const pending=queue.dequeueAll(),wire=pending.map(a=>({type:(a as any).actionType,print:a.print(),bytes:Array.from(a.serialize())}));
            // Wire route always round trips; UI path uses the identical
            // production turn queue and is tested against that serialized route.
            if(route==="wire")for(const a of pending){const input=factory.create((a as any).actionType);input.unserialize(a.serialize());queue.push(input);}
            else for(const a of pending)queue.push(a);
            return wire;
        };
        const commands:any[]=[];
        // Repeated actual G presses at three distinct committed turn boundaries.
        // In idle control the matching sampled UI selection is retained.
        for(let i=0;i<700;i++){
            const command=i===0||i===3||i===6;
            const pre=command?read():undefined,pending=command?press():undefined;
            step();const sample=read();trace.push(sample);
            if(command)commands.push({pre,pending,post:sample,canonical:canonical()});
        }
        const payments=trace.filter((r,i)=>r.amber>(i?trace[i-1].amber:before.amber))
            .map(r=>({tick:r.tick,amber:r.amber,blue:r.blue,cargo:r.cargo,dock:r.dock,reserved:r.reserved,ore:r.ore}));
        return {stock,own,phase,route,browser,start,before,meta,commands,records,payments,trace,after:trace.at(-1)!};
    }finally{ui?.dispose();keyboard?.dispose();turns.dispose();game.dispose();}
}
