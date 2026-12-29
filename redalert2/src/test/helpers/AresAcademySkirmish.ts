import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { ObjectType } from "@/engine/type/ObjectType";
import { TerrainType } from "@/engine/type/TerrainType";
import { GameFactory } from "@/game/GameFactory";
import { GameModes } from "@/game/ini/GameModes";
import { BoxedVar } from "@/util/BoxedVar";
import { ActionsApi } from "@/game/api/ActionsApi";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { QueueStatus, QueueType } from "@/game/player/production/ProductionQueue";
import { OrderType } from "@/game/order/OrderType";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { captureWorldState, restoreWorldState } from "@/game/state/WorldStateSnapshot";
import { rules, art, solidOverlayPack } from "./AuthoredRelayContent";

export const academyCases = ["infantry", "building", "aircraft", "plain", "organic", "considered", "both",
    "veteran-country", "country-vat", "elite-academy", "middle-academy", "cap", "exclude", "not-trainable", "stock", "cold"] as const;
type Mode = typeof academyCases[number];
export type BuildingGrant = "country"|"spy"|"denied"|"no-grant"|"spy-elite"|"spy-armory"|"untrainable";
export function academySkirmish(mode: Mode, checkpoint?: any, grant?:BuildingGrant): any {
    const vehicle=["plain","organic","considered","both"].includes(mode);
    const country=["veteran-country","country-vat","elite-academy","middle-academy"].includes(mode);
    const cfg=rules.clone(), ar=art.clone();
    const building=mode==="building", air=mode==="aircraft";
    const type=building?ObjectType.Building:air?ObjectType.Aircraft:vehicle?ObjectType.Vehicle:ObjectType.Infantry;
    const qt=building?(grant==="spy-armory"?QueueType.Armory:QueueType.Structures):air?QueueType.Aircrafts:vehicle?QueueType.Vehicles:QueueType.Infantry;
    cfg.mergeWith(new IniFile(`[General]
BuildSpeed=0.3
MaximumQueuedObjects=3
VeteranRatio=1
VeteranCap=${mode==="cap"?1:2}
[Indigo]
VeteranInfantry=${country?"TRAINEE":"MECHANIC"}
[BuildingTypes]
1=COLLEGE
2=SCHOOL
4=VAT
3=TARGET
[VAT]
Cloning=yes
Strength=100
Owner=Indigo,Ochre
[DEPOT]
Factory=${building?"BuildingType":air?"AircraftType":vehicle?"UnitType":"InfantryType"}
ConstructionYard=${building?"yes":"no"}
Helipad=${air?"yes":"no"}
NumberOfDocks=${air?1:0}
Power=150
[SCHOOL]
Strength=500
Owner=Indigo,Ochre
Academy.InfantryVeterancy=0.25
Academy.Types=${mode==="exclude"?"UNKNOWN":"TRAINEE"}
[COLLEGE]
Strength=500
Owner=Indigo,Ochre
Academy.InfantryVeterancy=${mode==="elite-academy"||mode==="cap"?2:mode==="middle-academy"?1.5:0.5}
Academy.BuildingVeterancy=0.75
Academy.VehicleVeterancy=0.25
Academy.AircraftVeterancy=1.25
Academy.Ignore=${mode==="exclude"?"TRAINEE":"MECHANIC"}
[TARGET]
Owner=Indigo,Ochre
Strength=10
Cost=51
Sight=1
[${building?"BuildingTypes":air?"AircraftTypes":vehicle?"VehicleTypes":"InfantryTypes"}]
${building?5:air?0:1}=TRAINEE
[TRAINEE]
Adjacent=3
BuildCat=Tech
AirportBound=no
Dock=DEPOT
Cost=100
Strength=100
Trainable=${mode==="not-trainable"?"no":"yes"}
Organic=${mode==="organic"||mode==="both"?"yes":"no"}
ConsideredAircraft=${mode==="considered"||mode==="both"?"yes":"no"}
TechLevel=1
Speed=6
Sight=18
ROT=20
CanPassiveAquire=no
Primary=PracticeShot
Owner=Indigo,Ochre
Prerequisite=DEPOT
MovementZone=${air?"Fly":vehicle?"Normal":"Infantry"}
Locomotor=${air?"{4A582746-9839-11d1-B709-00A024DDAFD1}":vehicle?"{4A582741-9839-11d1-B709-00A024DDAFD1}":"{4A582744-9839-11d1-B709-00A024DDAFD1}"}
[PracticeShot]
Damage=25
Range=18
ROF=10
Speed=100
Projectile=PracticeBolt
Warhead=DAMAGE
[PracticeBolt]
Inviso=yes
AG=yes
[Clear]
Track=100%
Wheel=100%`));
    const infiltration=grant?.startsWith("spy")||grant==="denied";
    if(grant){
        cfg.mergeWith(new IniFile(`[Indigo]
VeteranBuildings=${grant==="country"||grant==="untrainable"?"TRAINEE":"UNRELATED"}
[TRAINEE]
BuildCat=${grant==="spy-armory"?"Combat":"Tech"}
Trainable=${grant==="untrainable"?"no":"yes"}
[COLLEGE]
Academy.BuildingVeterancy=${grant==="spy-elite"?"2":"0.75"}
[InfantryTypes]
2=OPERATIVE
[OPERATIVE]
Owner=Indigo,Ochre
Strength=100
Cost=20
Speed=6
Sight=12
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Agent=yes
Infiltrate=yes
[TARGET]
Spyable=${grant==="denied"?"no":"yes"}
SpyEffect.Custom=yes
SpyEffect.BuildingVeterancy=yes`));
        ar.mergeWith(new IniFile("[OPERATIVE]"));
    }
    if(mode==="cold")cfg.mergeWith(new IniFile("[InfantryTypes]\n2=PARTNER\n[PARTNER]\nOwner=Indigo,Ochre\nStrength=100\nCost=100\nSpeed=6\nSight=18\nROT=20\nTrainable=yes\nCanPassiveAquire=no\nMovementZone=Infantry\nLocomotor={4A582744-9839-11d1-B709-00A024DDAFD1}\nPrimary=PracticeShot"));
    ar.mergeWith(new IniFile("[PARTNER]\n[VAT]\nFoundation=1x1\n[COLLEGE]\nFoundation=1x1\n[SCHOOL]\nFoundation=1x1\n[TARGET]\nFoundation=1x1\n[TRAINEE]\n"+(vehicle?"Voxel=yes":"")));
    if(air)ar.mergeWith(new IniFile("[DEPOT]\nDockingOffset0=0,0,0\n[TRAINEE]\nVoxel=yes"));
    if(building)ar.mergeWith(new IniFile("[TRAINEE]\nFoundation=1x1"));
    const positions=["Blue,DEPOT,256,25,29","Amber,DEPOT,256,37,33","Amber,TARGET,256,30,30"];
    if(mode==="cold")positions.push("Amber,TARGET,256,30,32");
    if(mode==="country-vat")positions.push("Blue,VAT,256,32,32");
    if(mode!=="stock")positions.push("Blue,COLLEGE,256,28,25","Blue,SCHOOL,256,31,27");
    const map=new MapFile().fromString(`[Basic]
Name=Academy training
MultiplayerOnly=yes
[Map]
Size=0,0,32,32
LocalSize=2,3,27,26
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=25025
1=37037
[Structures]
${positions.map((o,i)=>i+"="+o+",0,None,0,0,1,Guard,0,0,0,0,0").join("\n")}
${mode==="cold"?"[Infantry]\n0=Blue,PARTNER,256,28,29,1,Guard,0,None,0,0,0,0":infiltration?"[Infantry]\n0=Blue,OPERATIVE,256,29,30,1,Guard,0,None,0,0,0,0":""}`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Academy,fixture.ini,standard,yes"),()=>cfg);
    const humans=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const game=GameFactory.create(map as any,terrain,cfg,ar,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:1500,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,cratesAppear:false,superWeapons:false,humanPlayers:humans,aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy","none","none");
    const blue=game.getPlayerByName("Blue");
    game.init(blue);game.start();
    const factory=new ActionFactory(),queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,blue.name);
    const turns=new SoloPlayTurnManager(game,blue,queue,undefined,{recordActions(){}});
    turns.init();
    const api=new ActionsApi(game as any,factory,queue,blue),tick=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
    const step=(n:number)=>{while(n-->0)tick();};
    try{
        step(50);
        let spyUsed=false;
        if(infiltration){
            const spy=blue.getOwnedObjects().find(o=>o.name==="OPERATIVE")!;
            const target=game.world.getAllObjects().find(o=>o.name==="TARGET")!;
            api.orderUnits([spy.id],OrderType.Occupy,target.id);
            for(let n=0;n<180&&spy.isSpawned;n++)tick();
            spyUsed=!spy.isSpawned;
        }
        const veteranAvailable=grant?blue.canProduceVeteran(game.rules.getObject("TRAINEE",type) as any):false;
        const bank=blue.credits;
        api.queueForProduction(qt,type,"TRAINEE",1);tick();
        const q=blue.production.getQueue(qt);
        const accepted=q.currentSize;
        if(building){
            for(let i=0;i<600&&q.status!==QueueStatus.Ready;i++)tick();
            api.placeBuilding("TRAINEE",26,30);tick();
        }
        for(let i=0;i<600&&q.currentSize;i++)tick();
        const unit=blue.getOwnedObjects().find(o=>o.name==="TRAINEE") as any;
        if(!unit?.isSpawned)throw Error("Paid trainee not delivered");
        step(50);
        const target=game.world.getAllObjects().find(o=>o.name==="TARGET")!;
        const state=()=>unit.veteranTrait?.captureState()??null;
        const start=state();
        const result:any={accepted,spent:bank-blue.credits,start};
        if(grant)Object.assign(result,{spyUsed,veteranAvailable});
        if(mode==="country-vat")result.deliveries=blue.getOwnedObjects().filter(o=>o.name==="TRAINEE").map((o:any)=>o.veteranTrait.captureState());
        if(mode==="infantry"||mode==="cold"||mode==="stock"){
            const attack=(obj:any, attacker:any=unit)=>{
                api.orderUnits([attacker.id],OrderType.Attack,obj.id);
                for(let i=0;i<300&&obj.isSpawned;i++)tick();
                if(obj.isSpawned)throw Error("Attack order did not destroy the target");
                api.orderUnits([attacker.id],OrderType.Stop);step(5);
            };
            if(checkpoint){
                // Play the other history through the same paid queue: a
                // different soldier earned the kill, so the object roster
                // matches but neither object has the donor's experience.
                const partner=blue.getOwnedObjects().find(o=>o.name==="PARTNER")!;
                attack(target,partner);
                result.beforeRestore=state();
                restoreWorldState(game,checkpoint,{strict:true,unspawnObject:o=>game.restoreUnspawnedObject(o),spawnObject:(o,t)=>game.restoreSpawnedObject(o,t)});
                result.recovered=state();
            }else{
                attack(target);
            }
            result.destroyed=!target.isSpawned;result.end=state();
            if(mode==="cold"){
                if(!checkpoint)result.restored=academySkirmish(mode,JSON.parse(JSON.stringify(captureWorldState(game))));
                const second=game.world.getAllObjects().find(o=>o.name==="TARGET"&&o.isSpawned&&o.tile.ry===32);
                if(!second)throw Error("Second authored target absent");
                attack(second);result.afterSecond=state();
            }
        }
        return result;
    }finally{turns.dispose();game.dispose();}
}
