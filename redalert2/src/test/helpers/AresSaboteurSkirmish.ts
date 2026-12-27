import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { TerrainType } from "@/engine/type/TerrainType";
import { GameFactory } from "@/game/GameFactory";
import { GameModes } from "@/game/ini/GameModes";
import { BoxedVar } from "@/util/BoxedVar";
import { ActionsApi } from "@/game/api/ActionsApi";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { OrderType } from "@/game/order/OrderType";
import { OrderFactory } from "@/game/order/OrderFactory";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { EventType } from "@/game/event/EventType";
import { rules, art, solidOverlayPack } from "./AuthoredRelayContent";
import { DefaultActionHandler, ActionFilter } from "@/gui/screen/game/worldInteraction/DefaultActionHandler";
import { UnitSelectionHandler } from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import { captureWorldState, restoreWorldState } from "@/game/state/WorldStateSnapshot";

function scenario(tags="",targetTags="",targetOwner="Amber",targetHealth=256) {
    const cfg=rules.clone(), ar=art.clone();
    cfg.mergeWith(new IniFile(`[CombatDamage]
C4Delay=0.02
[DEPOT]
Spyable=yes
[BuildingTypes]
1=WORKS
[WORKS]
Strength=400
Cost=200
TechLevel=1
Owner=Indigo,Ochre
Spyable=no
CanC4=yes
${targetTags}
[InfantryTypes]
1=INFILTRATOR
[INFILTRATOR]
Strength=100
Cost=80
Speed=8
Sight=7
TechLevel=1
Owner=Indigo,Ochre
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Infiltrate=yes
Saboteur=yes
Agent=no
${tags}`));
    ar.mergeWith(new IniFile("[WORKS]\nFoundation=1x1\n[INFILTRATOR]"));
    const map=new MapFile().fromString(`[Basic]
Name=Infiltration
MultiplayerOnly=yes
[Map]
Size=0,0,24,24
LocalSize=2,3,19,18
Theater=SNOW
[IsoMapPack5]
1=
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=19019
1=26026
[Structures]
0=${targetOwner},WORKS,${targetHealth},23,22,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,27,22,0,None,0,0,1,Guard,0,0,0,0,0
[Infantry]
0=Blue,INFILTRATOR,256,20,22,1,Guard,0,None,0,0,0,0
1=Blue,INFILTRATOR,256,20,23,1,Guard,0,None,0,0,0,0`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Infiltration,fixture.ini,standard,yes"),()=>cfg);
    const humanPlayers=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const game=GameFactory.create(map as any,terrain,cfg,ar,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,cratesAppear:false,superWeapons:false,humanPlayers,aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1));
    const blue=game.getPlayerByName("Blue");game.init(blue);game.start();
    const source=blue.getOwnedObjects().filter(o=>o.name==="INFILTRATOR") as any[];
    const target=game.world.getAllObjects().find(o=>o.name==="WORKS") as any;
    const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,blue.name);
    const turns=new SoloPlayTurnManager(game,blue,queue,undefined,{recordActions(){}});turns.init();
    const api=new ActionsApi(game as any,factory,queue,blue);const tick=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
    const events={entered:0,spied:0,destroyed:0,killer:""};
    game.events.subscribe(EventType.EnterObject,(e:any)=>{if(e.target===target)events.entered++;});
    game.events.subscribe(EventType.BuildingInfiltration,(e:any)=>{if(e.target===target)events.spied++;});
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target===target){events.destroyed++;events.killer=e.attackerInfo?.player?.name??"";}});
    for(let i=0;i<40;i++)tick();
    const order=(unit:any)=>new OrderFactory(game,game.map).create(OrderType.Occupy).set(unit,game.createTarget(target,target.tile));
    return {game,blue,source,target,api,tick,order,events,dispose(){turns.dispose();game.dispose();}};
}
export function saboteurSkirmish(tags="",targetTags="",targetOwner="Amber",double=false,protectDuringApproach=false) {
    const s=scenario(tags,targetTags,targetOwner);
    try {
        const [unit,backup]=s.source;
        const order=s.order(unit);
        const valid=order.isValid(),allowed=valid&&order.isAllowed();
        let pointer=order.getPointerType(false),clickedOrder:number|null=null;
        if(allowed) {
            const selection=s.game.getUnitSelection();
            const selector=new UnitSelectionHandler(undefined,undefined,s.blue,selection,undefined,2);
            selector.selectSingleUnit(unit);
            const mouse=DefaultActionHandler.factory(undefined,selection,selector,s.blue,s.game.map,s.game,s.game.rules.audioVisual);
            const selected=selection.getSelectedUnits();
            mouse.onOrder.subscribe(({orderType,target})=>{
                clickedOrder=orderType;
                if(target.obj) s.api.orderUnits([unit.id],orderType,target.obj.id);
                else s.api.orderUnits([unit.id],orderType,target.tile.rx,target.tile.ry);
            });
            const hover={gameObject:s.target,tile:s.target.tile};
            mouse.update(hover,selected,false,{});
            pointer=mouse.getPointerType(false);
            if(!mouse.execute(hover,selected,ActionFilter.All,false,false,{}) || clickedOrder!==OrderType.Occupy) {
                throw Error("Actual mouse handler failed to choose sabotage/spy occupancy");
            }
        } else {
            // Deliberately send a refused command, independent of the pointer.
            s.api.orderUnits([unit.id],OrderType.Occupy,s.target.id);
        }
        let consumedAt=-1,removedAt=-1,survivedEntry=false,secondRefused=false;
        if(protectDuringApproach) {
            s.tick();s.target.invulnerableTrait.setActiveFor(900,s.game.currentTick,"iron-curtain");
        }
        for(let i=0;i<450;i++) {
            s.tick();
            if(consumedAt<0&&!s.game.world.hasObjectId(unit.id)) {
                consumedAt=s.game.currentTick;
                survivedEntry=s.game.world.hasObjectId(s.target.id);
                if(double&&survivedEntry) {
                    const again=s.order(backup);
                    secondRefused=!again.isValid()||!again.isAllowed();
                    s.api.orderUnits([backup.id],OrderType.Occupy,s.target.id);
                }
            }
            if(!s.game.world.hasObjectId(s.target.id)) {removedAt=s.game.currentTick;break;}
        }
        for(let i=0;i<50;i++)s.tick();
        return {valid,allowed,pointer,clickedOrder,consumedAt,removedAt,survivedEntry,secondRefused,ordinaryC4Available:!!s.target.c4ChargeTrait,
            targetExists:s.game.world.hasObjectId(s.target.id),sourceExists:s.game.world.hasObjectId(unit.id),
            backupExists:s.game.world.hasObjectId(backup.id),owner:s.target.owner.name,events:s.events};
    } finally {s.dispose();}
}
export function restoreSabotageSkirmish() {
    const a=scenario(),b=scenario();
    try {
        a.api.orderUnits([a.source[0].id],OrderType.Occupy,a.target.id);
        for(let i=0;i<400 && a.game.world.hasObjectId(a.source[0].id);i++)a.tick();
        if(a.game.world.hasObjectId(a.source[0].id)||!a.game.world.hasObjectId(a.target.id))throw Error("Expected staged demolition with consumed infiltrator");
        const snapshot=JSON.parse(JSON.stringify(captureWorldState(a.game)));
        // User-entry restore replays serialized actions into a fresh world
        // up to the saved tick, then applies strict canonical state.
        b.api.orderUnits([b.source[0].id],OrderType.Occupy,b.target.id);
        for(let i=0;i<400 && b.game.currentTick<a.game.currentTick;i++)b.tick();
        if(b.game.world.hasObjectId(b.source[0].id))throw Error("Fresh replay did not consume the same infiltrator");
        // Advance only the destination to displace its countdown. Restoring
        // the snapshot, not replay alone, must undo this different phase.
        for(let i=0;i<3;i++)b.tick();
        if(!b.game.world.hasObjectId(b.target.id))throw Error("Destination charge expired before restore");
        restoreWorldState(b.game,snapshot,{strict:true,
            unspawnObject:o=>b.game.restoreUnspawnedObject(o),spawnObject:(o,t)=>b.game.restoreSpawnedObject(o,t)});
        const trace=(s:ReturnType<typeof scenario>)=>{
            const alive=[];
            for(let i=0;i<30;i++){s.tick();alive.push(s.game.world.hasObjectId(s.target.id));}
            return alive;
        };
        return {first:trace(a),restored:trace(b),firstKiller:a.events.killer,restoredKiller:b.events.killer};
    } finally {a.dispose();b.dispose();}
}
