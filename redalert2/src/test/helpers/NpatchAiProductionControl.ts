import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {TerrainType} from "@/engine/type/TerrainType";
import {ObjectType} from "@/engine/type/ObjectType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {AiDifficulty} from "@/game/gameopts/GameOpts";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {QueueType,QueueStatus} from "@/game/player/production/ProductionQueue";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {BoxedVar} from "@/util/BoxedVar";
import {EventType} from "@/game/event/EventType";
import {BuildStatus} from "@/game/gameobject/Building";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";

export interface AiProdConfig {
    edition?:NpatchEdition; parallel?:string; limitation?:string;
    limit?:number; factories?:number; unfinished?:boolean;
    phobos?:boolean; missingPrereq?:boolean; human?:boolean;
}

/** One real AI player, genuine turn-queued actions for controlled scenarios.
 * Built-in AI still runs: its autonomous no-valid-build test uses no commands. */
export function aiProductionControl(o:AiProdConfig={}) {
    const cfg=rules.clone(),graphics=art.clone();
    cfg.mergeWith(new IniFile(`[General]
BuildSpeed=2
MultipleFactory=0.5
BuildupTime=0.03
MaximumQueuedObjects=5
${o.parallel===undefined?"":"DisableAIParallelProduction="+o.parallel}
${o.limitation===undefined?"":"EnableAIBuildLimitation="+o.limitation}
[DEPOT]
Factory=BuildingType
ConstructionYard=yes
Power=100
BaseNormal=yes
TechLevel=-1
[BuildingTypes]
1=FIELD_A
2=FIELD_B
3=BLOCKED
4=FUTURE
5=ZEROARM
[FIELD_A]
Factory=UnitType
WeaponsFactory=yes
Strength=300
Cost=240
Owner=Indigo,Ochre
Power=0
Sight=5
TechLevel=-1
[FIELD_B]
Factory=UnitType
WeaponsFactory=yes
Strength=300
Cost=240
Owner=Indigo,Ochre
Power=0
Sight=5
TechLevel=${o.unfinished?1:-1}
BuildCat=Tech
Prerequisite=DEPOT
Adjacent=8
BaseNormal=yes
BuildupTime=0.5
ExcludeFromMultipleFactoryBonus=yes
[BLOCKED]
Owner=Indigo,Ochre
Strength=300
BuildCat=Combat
AIBasePlanningSide=1
AIBasePlanningCount=2
TechLevel=1
Cost=120
Prerequisite=FUTURE
[ZEROARM]
Owner=Indigo,Ochre
Strength=300
BuildCat=Combat
AIBasePlanningSide=1
AIBasePlanningCount=1
TechLevel=${o.missingPrereq?1:-1}
BuildLimit=0
Cost=120
Prerequisite=DEPOT
[FUTURE]
Owner=Indigo,Ochre
Strength=300
TechLevel=-1
[VehicleTypes]
1=COURIER
[COURIER]
Owner=Indigo,Ochre
Strength=100
Cost=120
TechLevel=1
BuildLimit=${o.limit??1}
Prerequisite=${o.missingPrereq?"FUTURE":"DEPOT"}
Speed=7
ROT=8
Sight=4
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
[Clear]
Foot=100%
Track=100%
Wheel=100%`));
    graphics.mergeWith(new IniFile("[FIELD_A]\nFoundation=3x2\n[FIELD_B]\nFoundation=3x2\n[BLOCKED]\nFoundation=1x1\n[ZEROARM]\nFoundation=1x1\n[FUTURE]\nFoundation=1x1\n[COURIER]\nVoxel=yes"));
    const house=o.human?"Blue":"Spawn2";
    const map=new MapFile().fromString(`[Basic]
Name=Authored AI production limits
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
0=${house},DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
1=${o.human?"Spawn2":"Blue"},DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
2=${house},FIELD_A,256,23,20,0,None,0,0,1,Guard,0,0,0,0,0
${(o.factories??1)>1&&!o.unfinished?`3=${house},FIELD_B,256,26,22,0,None,0,0,1,Guard,0,0,0,0,0`:""}`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Capture,local.ini,standard,yes"),()=>cfg);
    const aiPlayer={countryId:1,colorId:1,startPos:1,teamId:1,difficulty:AiDifficulty.Easy};
    const game=GameFactory.create(map as any,terrain,cfg,graphics,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:3000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,superWeapons:false,
         humanPlayers:[{name:"Blue",countryId:0,colorId:0,startPos:0,teamId:0}],aiPlayers:[aiPlayer]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",o.edition??"extended-169",o.phobos?"0.4.0.2":"none");
    const blue=game.getPlayerByName("Blue"),player=o.human?blue:game.getPlayerByName(game.getAiPlayerName(aiPlayer));
    game.init(blue);game.start();
    const q=new ActionQueue(),f=new ActionFactory();new ActionFactoryReg().register(f,game,player.name);
    const api=new ActionsApi(game as any,f,q,player as any);
    const turns=new SoloPlayTurnManager(game,player,q,undefined,{recordActions(){}});turns.init();
    const queue=player.production.getQueue(QueueType.Vehicles);
    const buildings=()=>[...player.buildings].filter(b=>["FIELD_A","FIELD_B"].includes(b.name));
    const units=()=>player.getOwnedObjects().filter(u=>u.name==="COURIER");
    const birth:{id:number,tick:number,spent:number,source:number|undefined}[]=[];
    game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{
        if(e.target.owner!==player||e.target.name!=="COURIER")return;
        birth.push({id:e.target.id,tick:game.currentTick,spent:queue.getFirst()?.creditsSpent??0,
            source:buildings().find(b=>game.map.tileOccupation.isTileOccupiedBy(e.target.tile,b))?.id});
    });
    const step=(n=1)=>{while(n-->0)turns.doGameTurn(game.currentTick*turns.getTurnMillis());};
    const wait=(p:()=>boolean,max=2200)=>{for(let i=0;i<max&&!p();i++)step();if(!p())throw Error("Timed out "+JSON.stringify(read()));};
    const read=()=>({tick:game.currentTick,credits:player.credits,ai:player.isAi,
        available:player.production.getAvailableObjects().map(r=>r.name),
        count:queue.currentSize,status:queue.status,spent:queue.getFirst()?.creditsSpent??0,
        birth:birth.slice(),units:units().map(u=>u.id),
        factories:buildings().map(b=>({id:b.id,status:b.buildStatus})),
        limited:player.getLimitedUnitsBuilt("COURIER")});
    const dispose=()=>{turns.dispose();game.dispose();};
    try{
        wait(()=>buildings().length>0&&buildings().every(b=>b.buildStatus===BuildStatus.Ready));
        if(o.unfinished){
            const structures=player.production.getQueue(QueueType.Structures);
            api.queueForProduction(QueueType.Structures,ObjectType.Building,"FIELD_B",1);
            wait(()=>structures.status===QueueStatus.Ready);
            const worker=game.getConstructionWorker(player);
            let site:any;
            for(let x=16;x<=30&&!site;x++)for(let y=16;y<=30&&!site;y++){
                const tile=game.map.tiles.getByMapCoords(x,y);
                if(tile&&worker.canPlaceAt("FIELD_B",tile,{normalizedTile:true}))site=tile;
            }
            if(!site)throw Error("No legal factory placement");
            api.placeBuilding("FIELD_B",site.rx,site.ry);step();
            if(buildings().length!==2||buildings().at(-1)?.buildStatus!==BuildStatus.BuildUp)throw Error("No unfinished facility: "+JSON.stringify(read()));
        }
        return {game,player,step,wait,read,dispose,
            flags:()=>({parallel:game.rules.general.npatchDisableAIParallelProduction,limits:game.rules.general.npatchEnableAIBuildLimitation}),
            purchase(n=1){api.queueForProduction(QueueType.Vehicles,ObjectType.Vehicle,"COURIER",n);step();},
            destroyCourier(){const first=units()[0];if(!first)throw Error("Missing paid unit");game.destroyObject(first,undefined,true);step();}
        };
    }catch(e){dispose();throw e;}
}
