import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {TerrainType} from "@/engine/type/TerrainType";
import {BoxedVar} from "@/util/BoxedVar";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {OrderType} from "@/game/order/OrderType";
import {DockOrder} from "@/game/order/DockOrder";
import {DockableTrait} from "@/game/gameobject/trait/DockableTrait";
import {EventType} from "@/game/event/EventType";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
export type NavalRepairOptions={edition?:NpatchEdition;organic?:boolean;land?:boolean;explicit?:boolean;repair?:boolean;sub?:boolean};
export function startNavalRepair({edition="extended-169",organic=true,land=false,explicit=false,repair=true,sub=false}:NavalRepairOptions={}){
    const defs=rules.clone().mergeWith(new IniFile(`[General]
RepairStep=10
RepairPercent=20%
URepairRate=0.02
${sub?"CloakDelay=0.001":""}
[BuildingTypes]
1=YARD
[YARD]
Strength=400
Owner=Indigo,Ochre
Sight=12
UnitRepair=${repair?"yes":"no"}
NumberOfDocks=1
Naval=${land?"no":"yes"}
[VehicleTypes]
1=SWIMMER
[SWIMMER]
Strength=100
Cost=200
Owner=Indigo,Ochre
Speed=8
ROT=12
Sight=10
Armor=steel
Organic=${organic?"yes":"no"}
Naval=${land?"no":"yes"}
MovementZone=${land?"Normal":"Water"}
SpeedType=${land?"Track":"Float"}
Locomotor=${land?"{4A582741-9839-11d1-B709-00A024DDAFD1}":"{2BEA74E1-7CCA-11d3-BE14-00104B62A16C}"}
${explicit?"Dock=YARD":""}
${sub?"Underwater=yes":""}
CanPassiveAquire=no
CanRetaliate=no
[Clear]
Float=0%
Track=100%
[Water]
Float=100%
Track=0%`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored naval repair admission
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
0=Blue,DEPOT,256,18,18,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
2=Blue,YARD,256,24,22,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,SWIMMER,128,19,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0
`);
    if(!land)for(const t of map.tiles)if(t&&t.rx>=18&&t.rx<=27&&t.ry>=21&&t.ry<=25)t.tileNum=1;
    const terrain={getTileImage:(n:number)=>({terrainType:n===1?TerrainType.Water:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Naval repair,fixture.ini,standard,yes"),()=>defs);
    const humans=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const game=GameFactory.create(map as any,terrain,defs,art.clone().mergeWith(new IniFile("[SWIMMER]\nVoxel=yes\n[YARD]\nFoundation=1x1\nDockingOffset0=-256,0,0")),new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,superWeapons:false,humanPlayers:humans,aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",edition);
    const blue=game.getPlayerByName("Blue");game.init(blue);game.start();
    const vessel=blue.getOwnedObjects().find(x=>x.name==="SWIMMER")!,yard=blue.getOwnedObjects().find(x=>x.name==="YARD")!;
    const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,blue.name);
    const turns=new SoloPlayTurnManager(game,blue,queue,undefined,{recordActions(){}});turns.init();
    const actions=new ActionsApi(game as any,factory,queue,blue),dockable=vessel.traits.get(DockableTrait);
    const berth=yard.dockTrait.getDockTile(0);
    const events:{tick:number;kind:string}[]=[];
    game.events.subscribe(EventType.UnitRepairStart,(e:any)=>{if(e.target===vessel||e.gameObject===vessel||e.unit===vessel)events.push({tick:game.currentTick,kind:"start"});});
    game.events.subscribe(EventType.UnitRepairFinish,(e:any)=>{if(e.target===vessel||e.gameObject===vessel||e.unit===vessel)events.push({tick:game.currentTick,kind:"finish"});});
    const read=()=>({tick:game.currentTick,hash:game.getHash(),hp:vessel.healthTrait.getHitPoints(),credits:blue.credits,
        zone:vessel.zone,submerged:vessel.submergibleTrait?.isSubmerged()??null,tile:[vessel.tile.rx,vessel.tile.ry],position:vessel.position.worldPosition.toArray(),
        berth:[berth.rx,berth.ry],dock:dockable.dock?.id??null,reserved:dockable.reservedDock?.id??null,
        docked:yard.dockTrait.isDocked(vessel),available:yard.dockTrait.getAvailableDockCount(),occupied:yard.dockTrait.occupiesDockTile(vessel),
        tasks:vessel.unitOrderTrait.getTasks().map((t:any)=>t.constructor.name)});
    const legal=()=>{const order=new DockOrder(game).set(vessel,game.createTarget(yard,yard.tile));
        return {valid:order.isValid(),allowed:order.isAllowed()};};
    const step=(n=1)=>{while(n-->0)turns.doGameTurn(game.currentTick*turns.getTurnMillis());};
    return {game,blue,vessel,yard,dockable,events,read,legal,step,actions,issue(){actions.orderUnits([vessel.id],OrderType.Dock,yard.id);},
        dispose(){turns.dispose();game.dispose();}};
}
export function runNavalRepair(cfg:NavalRepairOptions={}){
    const a=startNavalRepair(cfg);
    try{
        a.step(8);const before=a.read(),legal=a.legal();a.issue();
        const phases:ReturnType<typeof a.read>[]=[],hashes:number[]=[];let prev=before;
        for(let i=0;i<220;i++){a.step();const s=a.read();hashes.push(s.hash);
            if(s.hp!==prev.hp||s.dock!==prev.dock||s.reserved!==prev.reserved)phases.push(s);prev=s;}
        return {before,legal,phases,after:a.read(),yard:a.yard.id,events:a.events,hashes};
    }finally{a.dispose();}
}
