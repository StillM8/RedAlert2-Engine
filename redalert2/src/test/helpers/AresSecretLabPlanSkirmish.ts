import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { ObjectType } from "@/engine/type/ObjectType";
import { OrderType } from "@/game/order/OrderType";
import { ActionsApi } from "@/game/api/ActionsApi";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { QueueStatus,QueueType } from "@/game/player/production/ProductionQueue";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { captureWorldState,restoreWorldState } from "@/game/state/WorldStateSnapshot";
import { captureExtensionState,restoreExtensionState } from "@/game/state/ExtensionStateSnapshot";
import { art,rules,solidOverlayPack } from "./AuthoredRelayContent";
import { startAuthoredNpatchSkirmish } from "./AuthoredNpatchSkirmish";

export const secretLabCases=["first","retain","reroll","preplaced","global","default","explicit-empty","fixed","fixed-restore","filtered","noeligible","no-factory","negative","limit","vehicle","building","aircraft","legacy","legacy-unmarked","legacy-native","plain","house","prereq","multi","restore"] as const;
type Mode=typeof secretLabCases[number];
export function secretLabPlanSkirmish(mode:Mode,checkpoint?:any):any {
    const cfg=rules.clone(),graphics=art.clone();
    const type=mode==="vehicle"?ObjectType.Vehicle:mode==="building"?ObjectType.Building:mode==="aircraft"?ObjectType.Aircraft:ObjectType.Infantry;
    const air=type===ObjectType.Aircraft,building=type===ObjectType.Building,vehicle=type===ObjectType.Vehicle;
    const factory=air?"AircraftType":building?"BuildingType":vehicle?"UnitType":"InfantryType";
    const category=air?"AircraftTypes":building?"BuildingTypes":vehicle?"VehicleTypes":"InfantryTypes";
    const index=air?0:building?2:1;
    const qt=air?QueueType.Aircrafts:building?QueueType.Structures:vehicle?QueueType.Vehicles:QueueType.Infantry;
    const transfer=mode==="retain"||mode==="reroll";
    const optLegacy=mode==="legacy"||mode==="legacy-unmarked"||mode==="legacy-native";
    const options=(optLegacy&&mode!=="legacy-native")||mode==="global"?"":mode==="default"?"SecretLab.PossibleBoons=<DeFaUlT>":mode==="explicit-empty"?"SecretLab.PossibleBoons=":mode==="noeligible"?"SecretLab.PossibleBoons=STOCK":mode==="no-factory"?"SecretLab.PossibleBoons=PLAN_A":mode==="filtered"?"SecretLab.PossibleBoons=PLAN_A,STOCK,UNKNOWN":transfer||mode==="restore"||mode==="multi"?"SecretLab.PossibleBoons=PLAN_A,PLAN_B":(mode==="fixed"||mode==="fixed-restore")?"SecretInfantry=PLAN_A\nSecretLab.PossibleBoons=PLAN_B":"SecretLab.PossibleBoons=STOCK,plan_a";
    const cfgBoon=(name:string)=>`[${name}]
Owner=${mode==="house"&&name==="PLAN_A"?"Ochre":"Indigo,Ochre"}
Strength=150
Cost=100
TechLevel=${name==="STOCK"?1:15}
BuildLimit=${mode==="limit"&&name==="PLAN_A"?1:100}
Sight=10
ROT=8
Speed=6
MovementZone=${air?"Fly":vehicle?"Normal":"Infantry"}
SpeedType=${vehicle?"Track":"Foot"}
Locomotor=${air?"{4A582746-9839-11d1-B709-00A024DDAFD1}":vehicle?"{4A582741-9839-11d1-B709-00A024DDAFD1}":"{4A582744-9839-11d1-B709-00A024DDAFD1}"}
AirportBound=no
Dock=DEPOT
Adjacent=3
BuildCat=Tech
Prerequisite=${mode==="prereq"&&name==="PLAN_A"?"MISSING": "DEPOT"}
${name==="PLAN_A"&&(transfer||mode==="filtered")?"SecretLab.RequiredHouses=Indigo":""}
${name==="PLAN_B"&&transfer?"SecretLab.RequiredHouses=Ochre":""}
${name==="PLAN_A"&&mode==="filtered"?"SecretLab.ForbiddenHouses=Indigo":""}
${name==="PLAN_A"&&mode==="negative"?"Prerequisite.Negative=DEPOT":""}`;
    cfg.mergeWith(new IniFile(`[General]
EngineerAlwaysCaptureTech=yes
BuildSpeed=0.30
MaximumQueuedObjects=3
RefundPercent=50%
${["global","default","explicit-empty"].includes(mode)?"SecretInfantry=PLAN_A,STOCK":""}
${optLegacy?"SecretLab.PossibleBoons=Money:50":""}
${mode==="legacy"||mode==="legacy-native"?"LegacySecretLab.Payouts=yes":""}
[BuildingTypes]
1=LAB
[LAB]
Owner=Indigo,Ochre
Strength=100
Cost=200
Capturable=yes
SecretLab=${mode==="plain"?"no":"yes"}
${options}
${mode==="reroll"?"SecretLab.GenerateOnCapture=yes":""}
[DEPOT]
Factory=${mode==="no-factory"?"None":factory}
ConstructionYard=${building?"yes":"no"}
Helipad=${air?"yes":"no"}
NumberOfDocks=${air?1:0}
Power=150
[${category}]
${index}=PLAN_A
${index+1}=PLAN_B
${index+2}=STOCK
${["PLAN_A","PLAN_B","STOCK"].map(cfgBoon).join("\n")}
[Clear]
Track=100%
Wheel=100%`));
    graphics.mergeWith(new IniFile(`[LAB]\nFoundation=1x1\n[DEPOT]\n${air?"DockingOffset0=0,0,0":""}\n${["PLAN_A","PLAN_B","STOCK"].map(name=>`[${name}]\n${building?"Foundation=1x1":air||vehicle?"Voxel=yes":""}`).join("\n")}`));
    const map=new MapFile().fromString(`[Basic]
Name=Secret Lab paid plans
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
0=Blue,DEPOT,256,25,25,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,36,32,0,None,0,0,1,Guard,0,0,0,0,0
2=${mode==="preplaced"?"Blue":"Civilian"},LAB,256,29,29,0,None,0,0,1,Guard,0,0,0,0,0
${mode==="multi"?"3=Civilian,LAB,256,30,27,0,None,0,0,1,Guard,0,0,0,0,0":""}
[Infantry]
0=Blue,MECHANIC,256,27,29,1,Guard,0,None,0,0,0,0
1=Amber,MECHANIC,256,31,29,1,Guard,0,None,0,0,0,0
${mode==="multi"?"2=Blue,MECHANIC,256,26,28,1,Guard,0,None,0,0,0,0":""}`);
    const {game,local:blue,actions:blueApi,turns:blueTurns}=startAuthoredNpatchSkirmish(cfg,map,"none",graphics);
    const amber=game.getPlayerByName("Amber"),lab=game.world.getAllObjects().find(o=>o.name==="LAB") as any;
    const actionFactory=new ActionFactory(),amberQueue=new ActionQueue();new ActionFactoryReg().register(actionFactory,game,blue.name);
    const amberTurns=new SoloPlayTurnManager(game,amber,amberQueue,undefined,{recordActions(){}});amberTurns.init();
    const amberApi=new ActionsApi(game as any,actionFactory,amberQueue,amber);
    const prodRules=Object.fromEntries(["PLAN_A","PLAN_B","STOCK"].map(name=>[name,game.rules.getObject(name,type)]));
    const tick=(other=false)=>{const turns=other?amberTurns:blueTurns;turns.doGameTurn(game.currentTick*turns.getTurnMillis());};
    const step=(n:number,other=false)=>{while(n-->0)tick(other);};
    const read=(p:any)=>({owner:lab.owner.name,plans:lab.aresSecretLabPlanTrait?.getPlans().map((v:any)=>v.name)??[],credits:p.credits,
        available:Object.fromEntries(Object.entries(prodRules).map(([k,v])=>[k,p.production.isAvailableForProduction(v)])),
        sidebar:p.production.getAvailableObjects().filter((r:any)=>["PLAN_A","PLAN_B","STOCK"].includes(r.name)).map((r:any)=>r.name).sort(),
        owned:p.getOwnedObjects().filter((o:any)=>["PLAN_A","PLAN_B","STOCK"].includes(o.name)).map((o:any)=>o.name).sort(),
        payouts:game.aresSecretLabService.captureState().grants.length, queue:p.production.getQueue(qt).currentSize});
    const capture=(other:boolean,target=lab)=>{
        const p=other?amber:blue,api=other?amberApi:blueApi;
        const engineer=p.getOwnedObjects().find(o=>o.name==="MECHANIC")!;
        api.orderUnits([engineer.id],OrderType.Capture,target.id);
        for(let i=0;i<450&&target.owner!==p;i++)tick(other);
        if(target.owner!==p)throw Error("Actual engineer capture did not change lab owner: "+p.name);
        step(8,other);
    };
    const queue=(name:string,other=false)=>{
        const p=other?amber:blue,api=other?amberApi:blueApi;
        api.queueForProduction(qt,type,name,1);tick(other);return p.production.getQueue(qt).currentSize;
    };
    const paid=(name:string,other=false)=>{
        const p=other?amber:blue,api=other?amberApi:blueApi,bank=p.credits;
        const accepted=queue(name,other),q=p.production.getQueue(qt);
        if(building&&accepted){
            for(let i=0;i<600&&q.status!==QueueStatus.Ready;i++)tick(other);
            api.placeBuilding(name,other?35:26,other?31:26);tick(other);
        }
        for(let i=0;i<600&&q.currentSize;i++)tick(other);
        step(30,other);
        return {accepted,spent:bank-p.credits,delivered:p.getOwnedObjects().filter((o:any)=>o.name===name&&o.isSpawned).length,after:read(p)};
    };
    try{
        const initial=read(blue),beforeAmber=read(amber);
        step(35);
        if(mode!=="preplaced")capture(false);
        const first=read(blue),result:any={initial,beforeAmber,first};
        if(transfer){
            const accepted=queue("PLAN_A");step(14);blueApi.pauseProduction(qt);tick();
            const partial=read(blue);
            capture(true);
            result.transfer={accepted,partial,old:read(blue),next:read(amber),rejected:queue("PLAN_A")};
            result.payment=paid(mode==="reroll"?"PLAN_B":"PLAN_A",true);
        }else if(mode==="multi"){
            const second=game.world.getAllObjects().filter(o=>o.name==="LAB").find(o=>o!==lab) as any;
            capture(false,second);
            result.second={plans:second.aresSecretLabPlanTrait?.getPlans().map((p:any)=>p.name)??[],blue:read(blue)};
            blueApi.sellObject(lab.id);for(let i=0;i<300&&lab.isSpawned;i++)tick();
            result.sale={removed:!lab.isSpawned,after:read(blue)};
            result.payment=paid(result.second.plans[0]??"PLAN_B");
        }else if(mode==="fixed-restore"&&lab.aresSecretLabPlanTrait){
            const snapshot=JSON.parse(JSON.stringify(captureWorldState(game))),hash=game.getHash();
            const savedLab=snapshot.objects.find((o:any)=>o.id===lab.id);
            const trait=savedLab.traits.find((t:any)=>t.key==="ares-secret-lab-plan");
            trait.state.plans=[];
            let rejected=false;
            try{restoreWorldState(game,snapshot,{strict:true,unspawnObject:o=>game.restoreUnspawnedObject(o),spawnObject:(o,t)=>game.restoreSpawnedObject(o,t)});}
            catch(e){rejected=String(e).includes("fixed Secret Lab plans");}
            result.invalidRejected=rejected&&game.getHash()===hash;
            result.payment=paid("PLAN_A");
        }else if(mode==="restore"&&lab.aresSecretLabPlanTrait){
            const chosen=first.plans[0];
            if(checkpoint){
                const alternate=chosen==="PLAN_A"?"PLAN_B":"PLAN_A";
                lab.aresSecretLabPlanTrait.restoreState({version:1,plans:[{name:alternate,type}]});
                result.displaced=read(blue);
                const before=game.getHash();
                restoreWorldState(game,checkpoint.world,{strict:true,unspawnObject:o=>game.restoreUnspawnedObject(o),spawnObject:(o,t)=>game.restoreSpawnedObject(o,t)});
                restoreExtensionState(game,checkpoint.extension,{strict:true,superWeaponWorld:game});
                result.restored=read(blue);result.displacedHash=before!==game.getHash();result.recoveredHash=game.getHash();
                let rejected=false;try{lab.aresSecretLabPlanTrait.restoreState({version:1,plans:[{name:"UNKNOWN",type}]});}catch{rejected=true;}
                result.invalidRejected=rejected&&game.getHash()===result.recoveredHash;
                result.payment=paid(chosen);
            }else{
                const saved=JSON.parse(JSON.stringify({world:captureWorldState(game),extension:captureExtensionState(game)}));result.hash=game.getHash();
                result.payment=paid(chosen);result.cold=secretLabPlanSkirmish(mode,saved);
            }
        }else if(["first","preplaced","global","default","explicit-empty","fixed","fixed-restore","limit","vehicle","building","aircraft","house","prereq","legacy-native"].includes(mode)){
            result.payment=paid("PLAN_A");
            if(mode==="first"){
                blueApi.sellObject(lab.id);for(let i=0;i<300&&lab.isSpawned;i++)tick();
                result.sale={removed:!lab.isSpawned,after:read(blue)};
            }
        }else if(mode==="no-factory"||mode==="negative")result.payment=paid("PLAN_A");
        return result;
    }finally{amberTurns.dispose();blueTurns.dispose();game.dispose();}
}
