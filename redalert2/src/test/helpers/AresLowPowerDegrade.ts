import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { TerrainType } from "@/engine/type/TerrainType";
import { ObjectType } from "@/engine/type/ObjectType";
import { GameFactory } from "@/game/GameFactory";
import { GameStatus } from "@/game/Game";
import { GameModes } from "@/game/ini/GameModes";
import { BoxedVar } from "@/util/BoxedVar";
import { ActionQueue } from "@/game/action/ActionQueue";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionsApi } from "@/game/api/ActionsApi";
import { QueueStatus, QueueType } from "@/game/player/production/ProductionQueue";
import { EventType } from "@/game/event/EventType";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { rules, art, solidOverlayPack } from "./AuthoredRelayContent";

/** Test-authored worlds only: no external game data, synthetic time or injected HP/credits. */
export type LowPowerDegradeProbe={
    mode?:"bounds"|"recovery"|"death"|"last";
    enabled?:"yes"|"no";
    percentage?:string;
    normal?:number;
    consumer?:number;
    frailPercentage?:string;
    shortGame?:boolean;
    c4Verses?:string;
    frailImmune?:boolean;
    damageDelay?:string;
    gameSpeed?:number;
    untilTick?:number;
    blueCountryDegrades?:"yes"|"no";
    amberCountryDegrades?:"yes"|"no";
    amberLow?:boolean;
    mpHouseDegrades?:{blue?:"yes"|"no";amber?:"yes"|"no"};
};
export function runLowPowerDegrade(o:LowPowerDegradeProbe={}){
    const {mode="bounds",enabled,percentage,normal=9,consumer=17,frailPercentage,shortGame=false,c4Verses="100%",frailImmune=false,
        damageDelay,gameSpeed=5,untilTick=120,blueCountryDegrades,amberCountryDegrades,amberLow=false,mpHouseDegrades}=o;
    const cfg=rules.clone(),ar=art.clone();
    cfg.mergeWith(new IniFile(`[General]
BuildSpeed=0.01
MaximumQueuedObjects=5
MultipleFactory=1
RefundPercent=50%
LowPowerPenaltyModifier=1
MinLowPowerProductionSpeed=0.25
MaxLowPowerProductionSpeed=0.9
${enabled===undefined?"":"Degrade.Enabled="+enabled}
${damageDelay===undefined?"":"DamageDelay="+damageDelay}
${percentage===undefined?"":"Degrade.Percentage="+percentage}
Degrade.AmountNormal=${normal}
Degrade.AmountConsumer=${consumer}
[AudioVisual]
ConditionYellow=50%
ConditionRed=25%
[DEPOT]
ConstructionYard=yes
Factory=BuildingType
BaseNormal=yes
KeepAlive=yes
Power=-500
TechLevel=-1
Cost=500
Degrade.Amount=0
[BuildingTypes]
1=GEN
2=LOAD
3=ZERO
4=CUSTOM
5=FULL
6=ZEROAMT
7=STABLE
8=FRAIL
9=WATCH
10=RECOVERY
[GEN]
Owner=Indigo,Ochre
Strength=100
Power=100
TechLevel=-1
[LOAD]
Owner=Indigo,Ochre
Strength=100
Power=-30
TechLevel=-1
[ZERO]
Owner=Indigo,Ochre
Strength=100
Power=0
TechLevel=-1
[CUSTOM]
Owner=Indigo,Ochre
Strength=100
Power=0
TechLevel=-1
Degrade.Amount=13
Degrade.Percentage=65%
[FULL]
Owner=Indigo,Ochre
Strength=100
Power=0
TechLevel=-1
Degrade.Percentage=1.0
[ZEROAMT]
Owner=Indigo,Ochre
Strength=100
Power=0
TechLevel=-1
Degrade.Amount=0
[STABLE]
Owner=Indigo,Ochre
Strength=200
Power=1000
TechLevel=-1
Degrade.Amount=0
[FRAIL]
Owner=Indigo,Ochre
Strength=45
Power=${mode==="last"?-40:40}
TechLevel=${mode==="last"?1:-1}
${mode==="last"?"ConstructionYard=yes\nFactory=BuildingType\nBaseNormal=yes\nCost=40":""}
KeepAlive=yes
Points=50
Bounty=yes
Bounty.Value=500
Immune=${frailImmune?"yes":"no"}
Degrade.Amount=17
${frailPercentage===undefined?"":"Degrade.Percentage="+frailPercentage}
[WATCH]
Owner=Indigo,Ochre
Strength=1000
Power=0
TechLevel=-1
Degrade.Amount=7
Degrade.Percentage=0
[RECOVERY]
Owner=Indigo,Ochre
Strength=200
Power=1000
TechLevel=1
Cost=100
Adjacent=8
BuildCat=Tech
BaseNormal=yes
Degrade.Amount=0
[DAMAGE]
Verses=${Array(11).fill(c4Verses).join(",")}
CellSpread=2
PercentAtMax=1
${mode==="last"?"[Indigo]\nStartInMultiplayer.WithConst=yes\n[AI]\nBuildConst=FRAIL":""}
`));
    if(blueCountryDegrades!==undefined)cfg.mergeWith(new IniFile("[Indigo]\nDegrades="+blueCountryDegrades));
    if(amberCountryDegrades!==undefined)cfg.mergeWith(new IniFile("[Ochre]\nDegrades="+amberCountryDegrades));
    ar.mergeWith(new IniFile(["GEN","LOAD","ZERO","CUSTOM","FULL","ZEROAMT","STABLE","FRAIL","WATCH","RECOVERY"]
        .map(n=>`[${n}]\nFoundation=1x1`).join("\n")));
    // Both players are human-controlled, so there is no automatic AI purchase
    // or military activity that can conceal the natural low-power pulses.
    const mapRows:string[]=[];
    const structure=(owner:string,name:string,x:number,y:number)=>
        mapRows.push(`${mapRows.length}=${owner},${name},256,${x},${y},0,None,0,0,1,Guard,0,0,0,0,0`);
    if(mode!=="last")structure("Blue","DEPOT",20,22);
    structure("Amber","DEPOT",27,22); if(!amberLow)structure("Amber","STABLE",26,22);
    if(mode==="bounds"){
        structure("Blue","GEN",19,21); structure("Blue","LOAD",20,20);
        structure("Blue","ZERO",18,21); structure("Blue","CUSTOM",19,19);
        structure("Blue","FULL",20,19); structure("Blue","ZEROAMT",21,19);
        structure("Amber","GEN",27,21); structure("Amber","LOAD",26,21);
        structure("Amber","ZERO",28,21); structure("Amber","CUSTOM",27,20);
    }else if(mode==="recovery"){
        structure("Blue","WATCH",19,21);
    }else if(mode==="death"){
        structure("Blue","FRAIL",19,21);
        structure("Blue","ZEROAMT",20,21);
    }
    // Last-asset worlds instead use already-supported StartInMultiplayer.WithConst
    // above. Merely setting unitCount=0 still spawns an MCV, so never call
    // a preplaced building the last asset without checking the whole roster.
    const map=new MapFile().fromString(`[Basic]
Name=Authored low-power degradation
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
${mpHouseDegrades===undefined?"":"[Houses]\n0=Blue\n1=Amber\n[Blue]\nCountry=Indigo\n"+(mpHouseDegrades.blue===undefined?"":"Degrades="+mpHouseDegrades.blue+"\n")+"[Amber]\nCountry=Ochre\n"+(mpHouseDegrades.amber===undefined?"":"Degrades="+mpHouseDegrades.amber)}
[Structures]
${mapRows.join("\n")}`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Degrade,fixture.ini,standard,yes"),()=>cfg);
    const humanPlayers=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const game=GameFactory.create(map as any,terrain,cfg,ar,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed,gameMode:0,credits:2000,unitCount:0,maxSlots:2,shortGame,multiEngineer:false,cratesAppear:false,superWeapons:false,humanPlayers,aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1));
    const blue=game.getPlayerByName("Blue"),amber=game.getPlayerByName("Amber");
    game.init(blue);game.start();
    const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,blue.name);
    const api=new ActionsApi(game as any,factory,queue,blue);
    const turns=new SoloPlayTurnManager(game,blue,queue,undefined,{recordActions(){}});turns.init();
    const tick=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
    const step=(n:number)=>{for(let i=0;i<n;i++)tick();};
    const wait=(predicate:()=>boolean,limit=600)=>{
        for(let i=0;i<limit&&!predicate();i++)tick();
        if(!predicate())throw Error("Authored condition not reached at "+game.currentTick);
    };
    const subjects=[blue,amber].flatMap(player=>Array.from(player.buildings).map((obj:any)=>({
        id:obj.id,key:player.name+":"+obj.name,player,obj,tile:obj.tile,
    })));
    const playerState=(player:any)=>({power:player.powerTrait.power,drain:player.powerTrait.drain,low:player.powerTrait.isLowPower(),
        credits:player.credits,kills:player.getUnitsKilled(),losses:player.getUnitsLost(),score:player.score,
        defeated:player.defeated,observer:player.isObserver,
        owned:player.getOwnedObjects(true).map((o:any)=>o.name).sort()});
    const read=()=>{
        const byName=Object.fromEntries(subjects.map(s=>{
            const registered=game.world.hasObjectId(s.id);
            return [s.key,{id:s.id,hp:registered?s.obj.healthTrait?.getHitPoints()??null:null,
                owned:s.player.getOwnedObjects(true).includes(s.obj),registered,spawned:s.obj.isSpawned,
                destroyed:s.obj.isDestroyed,occupied:game.map.getObjectsOnTile(s.tile).includes(s.obj)}];
        }));
        return {tick:game.currentTick,status:game.status,blue:playerState(blue),amber:playerState(amber),
            subjects:byName,hash:game.getHash()};
    };
    type Sample=ReturnType<typeof read>;
    const damage:{tick:number,name:string,hp:number,amount:number,source:number|null,sourcePlayer:string|null}[]=[];
    const deaths:{tick:number,name:string,id:number,source:number|null,sourcePlayer:string|null,incidental:boolean}[]=[];
    const defeats:{tick:number,name:string}[]=[];
    game.events.subscribe(EventType.InflictDamage,(e:any)=>{
        const s=subjects.find(q=>q.obj===e.target);
        if(s)damage.push({tick:game.currentTick,name:s.key,hp:e.target.healthTrait.getHitPoints(),amount:e.damageHitPoints,
            source:e.attacker?.obj?.id??e.attacker?.id??null,sourcePlayer:e.attacker?.player?.name??e.attacker?.owner?.name??null});
    });
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{
        const s=subjects.find(q=>q.obj===e.target);
        if(s)deaths.push({tick:game.currentTick,name:s.key,id:s.id,source:e.attackerInfo?.obj?.id??null,sourcePlayer:e.attackerInfo?.player?.name??null,incidental:!!e.incidental});
    });
    game.events.subscribe(EventType.PlayerDefeated,(e:any)=>{defeats.push({tick:game.currentTick,name:e.target.name});});
    const initial=read(),samples:Sample[]=[];
    let recovery:undefined|{bankBefore:number;available:boolean;ready:number;placed:number;placedId:number;normal:Sample;
        afterNormal:Sample;sellRefund:number;afterSale:Sample;afterLow:Sample;queueSize:number};
    try{
        if(mode==="recovery"){
            step(30);samples.push(read());
            const bankBefore=blue.credits,q=blue.production.getQueue(QueueType.Structures);
            const requested=game.rules.getObject("RECOVERY",ObjectType.Building);
            const available=blue.production.getAvailableObjects().includes(requested);
            if(!available)throw Error("Authored paid recovery plant is unavailable");
            api.queueForProduction(QueueType.Structures,ObjectType.Building,"RECOVERY",1);
            wait(()=>q.status===QueueStatus.Ready);
            const ready=game.currentTick,tile=game.map.tiles.getByMapCoords(21,22);
            if(!game.getConstructionWorker(blue).canPlaceAt("RECOVERY",tile))throw Error("Authored recovery placement illegal");
            api.placeBuilding("RECOVERY",tile.rx,tile.ry);tick();
            const plant=Array.from(blue.buildings).find((b:any)=>b.name==="RECOVERY") as any;
            if(!plant)throw Error("No actual paid recovery plant");
            const placed=game.currentTick,placedId=plant.id;
            wait(()=>!blue.powerTrait.isLowPower());
            const normal=read();
            step(60);const afterNormal=read();
            const sellRefund=game.sellTrait.computeRefundValue(plant);
            api.sellBuilding(plant.id);wait(()=>!game.world.hasObjectId(plant.id)&&blue.powerTrait.isLowPower());
            const afterSale=read();
            step(60);const afterLow=read();
            recovery={bankBefore,available,ready,placed,placedId,normal,afterNormal,sellRefund,afterSale,afterLow,queueSize:q.currentSize};
        }else{
            const endpoints=[14,15,30,45,60,75,90,105,120].filter(t=>t<=untilTick);
            if(!endpoints.includes(untilTick))endpoints.push(untilTick);
            for(const want of endpoints){
                while(game.currentTick<want && game.status!==GameStatus.Ended)tick();
                samples.push(read());
                if(game.status===GameStatus.Ended)break;
            }
        }
        return {initial,samples,final:read(),damage,deaths,defeats,recovery,
            ...(mpHouseDegrades===undefined?{}:{mpHouseProof:{campaign:game.campaignMode,
                parsed:map.houses.map(h=>({name:h.name,country:h.country,degrades:h.section?.getString("Degrades")??""})),
                playerMapHouse:[blue,amber].map(p=>p.mapHouse?.name??null)}})};
    }finally{turns.dispose();game.dispose();}
}
