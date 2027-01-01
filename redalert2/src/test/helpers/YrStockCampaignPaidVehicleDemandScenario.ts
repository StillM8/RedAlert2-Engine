import {IniFile} from "@/data/IniFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {EventType} from "@/game/event/EventType";
import {GameStatus} from "@/game/Game";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {FactoryType} from "@/game/rules/TechnoRules";
import {OrderType} from "@/game/order/OrderType";
import {resolveAresFactoryPlantCost} from "@/extensions/ares/AresFactoryPlant";
import type {Replay} from "@/network/gamestate/Replay";
import {startBranchingCampaign} from "./BranchingCampaign";
import {profile} from "./YrStockCampaignAiCreditScenario";
import {paidDemandMap,type PaidVariant} from "./YrStockCampaignPaidDemandScenario";
export type VehicleDemandVariant=PaidVariant&{foundation?:string;eco?:"ownable"|"foreign"|"none";iq?:string;iqHarvester?:string;parentCountry?:string;explicitEmptyRefineries?:boolean;cost?:number;wrongFactoryOwner?:boolean;wrongFactoryRole?:boolean;unflaggedFactory?:boolean;occupiedRamp?:boolean;special?:"harvester"|"transport"|"naval";humanPurchase?:boolean;};
export function vehicleDemandMap(source:string,v:VehicleDemandVariant={}){
    // Same independently authored two-line team mission as infantry, but a
    // real conventional tracked vehicle and actual weapons factory.
    let s=paidDemandMap(source,{teamGroup:null,taskForceGroup:null,...v,...(v.humanPurchase?{mode:"no-demand" as const}:{})})
      .replaceAll("BARRACK","GARAGE").replace("0="+(v.teamCount??1)+",RANGER","0="+(v.teamCount??1)+",SCOUT");
    // A second real rectangular factory must not overlap the first.
    if(v.scenario==="multifactory"||v.scenario==="other-house")s=s.replace(/3=(Guard|Support),GARAGE,256,27,21/,"3=$1,GARAGE,256,29,25");
    if(v.iq!==undefined)s=s.replace("IQ=0\nCredits=","IQ="+v.iq+"\nCredits=");
    if(v.humanPurchase||v.wrongFactoryOwner)s=s.replace("1=Guard,GARAGE,256,25,21,0,None,0,0,1,Guard,0,0,0,0,0","1=Lead,GARAGE,256,25,21,0,None,0,0,1,Lead,0,0,0,0,0");
    if(v.humanPurchase)s=s.replace("Credits=10\nColor=Blue","Credits=200\nColor=Blue").replace(/^PRIMARY=4,3,0,1,/m,"PRIMARY=4,3,0,0,");
    if(v.mode==="preexisting")s=s.replace("3=Guard,RANGER,256,24,20,1,Guard,0,None,0,0,0,0\n","")
      .replace("[VariableNames]","[Units]\n0=Guard,SCOUT,256,24,20,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0\n[VariableNames]");
    if(v.occupiedRamp)s=s.replace("[VariableNames]","[Units]\n0=Guard,VAN,256,26,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0\n[VariableNames]");
    return s;
}
export function vehicleDemandProfile(v:VehicleDemandVariant={}){
    const p=profile({mode:"demand",...v});
    p.rulesOverlay=p.rulesOverlay.clone().mergeWith(new IniFile(`[BuildingTypes]
3=GARAGE
[GARAGE]
Owner=Indigo,Ochre
Strength=300
TechLevel=-1
Factory=${v.wrongFactoryRole?"InfantryType":"UnitType"}
WeaponsFactory=${v.unflaggedFactory?"no":"yes"}
Power=0
Sight=8
Capturable=yes
[VehicleTypes]
1=SCOUT
[SCOUT]
Strength=200
Cost=${v.cost??100}
Speed=7
ROT=8
Sight=8
TechLevel=1
Owner=Indigo,Ochre
Prerequisite=GARAGE
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
MovementZone=Normal
SpeedType=Track
CanPassiveAquire=no
CanRetaliate=no
${v.special==="harvester"?"Harvester=yes":v.special==="transport"?"Passengers=4":v.special==="naval"?"Naval=yes":""}
[VAN]
CanPassiveAquire=no
CanRetaliate=no
[Clear]
Track=100%
Wheel=100%
Foot=100%
Buildable=yes
`));
    p.artOverlay=p.artOverlay.clone().mergeWith(new IniFile(`[GARAGE]\nFoundation=${v.foundation??"3x2"}\n[SCOUT]\nVoxel=yes\n`));
    if(v.eco)p.rulesOverlay=p.rulesOverlay.clone().mergeWith(new IniFile(`[General]
${v.eco==="none"?"":"HarvesterUnit=MINERPROOF\n"}AISlaveMinerNumber=1,1,1
HarvestersPerRefinery=1,1,1
[AI]
BuildRefinery=SLAVEPOST
[IQ]
${v.iqHarvester===undefined?"":"Harvester="+v.iqHarvester+"\n"}[BuildingTypes]
4=SLAVEPOST
[SLAVEPOST]
Owner=Ochre
Strength=200
TechLevel=1
UndeploysInto=SLAVEPROOF
[VehicleTypes]
2=MINERPROOF
3=SLAVEPROOF
[MINERPROOF]
Owner=${v.eco==="ownable"?"Indigo,Ochre":"Indigo"}
Strength=100
Cost=200
TechLevel=1
Speed=5
Harvester=yes
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
MovementZone=Normal
SpeedType=Track
[SLAVEPROOF]
Owner=Ochre
Strength=100
Cost=200
TechLevel=1
Speed=5
DeploysInto=SLAVEPOST
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
MovementZone=Normal
SpeedType=Track
`));
    else if(v.iqHarvester!==undefined)p.rulesOverlay=p.rulesOverlay.clone().mergeWith(new IniFile("[IQ]\nHarvester="+v.iqHarvester));
    if(v.parentCountry!==undefined)p.rulesOverlay=p.rulesOverlay.clone().mergeWith(new IniFile("[Ochre]\nParentCountry="+v.parentCountry));
    if(v.explicitEmptyRefineries)p.rulesOverlay=p.rulesOverlay.clone().mergeWith(new IniFile("[AI]\nBuildRefinery="));
    if(v.scenario==="country-discount")p.rulesOverlay=p.rulesOverlay.clone().mergeWith(new IniFile("[Ochre]\nCostUnitsMult=0.5"));
    if(v.scenario==="discounted")p.rulesOverlay=p.rulesOverlay.clone().mergeWith(new IniFile("[DEPOT]\nFactoryPlant=yes\nUnitsCostBonus=0.5"));
    if(["actor-killed","actor-transferred","factory-destroyed","exit-actor-killed","exit-actor-transferred","exit-factory-destroyed"].includes(v.scenario??"")){
        const transfer=v.scenario==="actor-transferred"||v.scenario==="exit-actor-transferred",protect=v.scenario==="exit-actor-killed";
        p.rulesOverlay=p.rulesOverlay.clone().mergeWith(new IniFile("[MECHANIC]\nEngineer=no\nPrimary=ProofWeapon\nSight=15\nCanPassiveAquire=no\nCanRetaliate=no\n[ProofWeapon]\nDamage="+(transfer?"1":"500")+"\nROF=600\nRange=12\nSpeed=100\nProjectile=ProofProjectile\nWarhead="+(transfer?"ProofControl":protect?"ProofLethal":"DAMAGE")+"\n[ProofProjectile]\nInviso=yes\nAG=yes\n[Warheads]\n80=ProofControl\n[ProofControl]\nMindControl=yes\nVerses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%"));
        if(protect)p.rulesOverlay=p.rulesOverlay.clone().mergeWith(new IniFile("[GARAGE]\nArmor=heavy\n[Warheads]\n81=ProofLethal\n[ProofLethal]\nCellSpread=0\nVerses=100%,100%,100%,100%,100%,1%,100%,100%,100%,100%,100%"));
    }
    return p;
}
export function startVehicleDemand(v:VehicleDemandVariant={},resume?:Replay,viewerReplay=false){
    const b=startBranchingCampaign(resume,v.noCampaignOpts?{} as any:undefined,1,s=>vehicleDemandMap(s,v),vehicleDemandProfile(v),v.solo!==false,viewerReplay,v.roster!==false);
    const g=b.game,ai=g.getPlayerByHouseName("Guard"),owner=v.humanPurchase?b.local:ai,q=owner.production.getQueue(QueueType.Vehicles),rules=g.rules.getObject("SCOUT",ObjectType.Vehicle),births:any[]=[];
    const f=owner.production.getPrimaryFactory(FactoryType.UnitType),support=g.getPlayerByHouseName("Support"),pos=(t:any)=>t?[t.rx,t.ry]:null;
    g.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>births.push({tick:g.currentTick,owner:e.target.owner.name,id:e.target.id,name:e.target.name,paid:e.paid,price:e.target.purchaseValue,hp:e.target.healthTrait.getHitPoints()}));
    const result=()=>{const r=g.campaignResult;return r?{outcome:r.outcome,victory:r.victory,scripted:r.scripted,house:r.house?[r.house.playerListIndex,r.house.houseName??r.house.name]:null,houseName:r.houseName,nextScenario:r.nextScenario,altNextScenario:r.altNextScenario,endOfGame:r.endOfGame,skipScore:r.skipScore}:null;};
    const read=()=>{const d=(f?.factoryTrait as any)?.deliveryRally;return {tick:g.currentTick,hash:g.getHash(),rng:g.prng.getHash(),bank:owner.credits,human:b.local.credits,ai:ai.credits,production:[b.local.productionEnabled,ai.productionEnabled],queue:q.captureState(),infantry:owner.production.getQueue(QueueType.Infantry).captureState(),available:owner.production.isAvailableForProduction(rules),price:resolveAresFactoryPlantCost(rules,owner,g.rules.npatchEdition,g.rules.phobosEdition),built:owner.getUnitsBuilt(ObjectType.Vehicle),team:g.teamRuntime.captureState(),factory:f?{id:f.id,owner:f.owner.name,status:f.factoryTrait.status,holder:f.factoryTrait.deliveringUnit?.id??null,live:f.isSpawned&&!f.isDestroyed,delivery:d?{point:pos(d.rallyPoint),node:pos(d.rallyNode?.tile)}:null}:null,
        members:owner.getOwnedObjects(true).filter(o=>o.name==="SCOUT"&&!o.isDestroyed).map(o=>({id:o.id,owner:o.owner.name,tile:pos(o.tile),hp:o.healthTrait.getHitPoints(),price:o.purchaseValue??null,idle:o.unitOrderTrait.isIdle(),tasks:o.unitOrderTrait.getTasks().map((t:any)=>({kind:t.constructor.name,host:t.factory?.id??null,target:pos(t.targetTile),rally:pos(t.rallyPoint?.tile),paidVehicle:t.paidVehicle??null}))})),
        worldScouts:g.world.getAllObjects().filter(o=>o.name==="SCOUT"&&!o.isDestroyed).map((o:any)=>({id:o.id,owner:o.owner.name,hp:o.healthTrait.getHitPoints(),tasks:o.unitOrderTrait.getTasks().map((t:any)=>t.constructor.name)})),
        support:support?{bank:support.credits,production:support.productionEnabled,queue:support.production.getQueue(QueueType.Vehicles).captureState()}:null,
        flags:[8,9,10].map(i=>g.triggers.getLocalVariable(i)),ended:g.status===GameStatus.Ended,result:result(),bots:g.botManager["bots"].size};};
    function actionsAtTick(){
        const s=v.scenario,t=g.currentTick;
        if(s==="delayed-start"&&t===40||s==="settled"&&t===240||s==="destroy-before"&&t===1||["destroy-paid","competing","other-house"].includes(s??"")&&t===25)b.select("alternate");
        if(v.humanPurchase&&t===1)b.actions.queueForProduction(QueueType.Vehicles,ObjectType.Vehicle,"SCOUT",1);
        if(["actor-killed","actor-transferred"].includes(s??"")&&t===125||["exit-actor-killed","exit-actor-transferred"].includes(s??"")&&t===65){
            const actor=ai.getOwnedObjects().find(o=>o.name==="SCOUT"),gun=b.local.getOwnedObjects().find(o=>o.name==="MECHANIC"&&o.tile.ry===21);if(!actor||!gun)throw Error("Missing real paid combat actor");b.actions.orderUnits([gun.id],OrderType.Attack,actor.id);
        }
        if((s==="factory-destroyed"&&t===20||s==="exit-factory-destroyed"&&t===92)&&f){const gun=b.local.getOwnedObjects().find(o=>o.name==="MECHANIC"&&o.tile.ry===21)!;b.actions.orderUnits([gun.id],OrderType.Attack,f.id);}
        if(s==="factory-loss"&&t===10&&f){const engineer=b.local.getOwnedObjects().find(o=>o.name==="MECHANIC"&&o.tile.ry===21)!;b.actions.orderUnits([engineer.id],OrderType.Capture,f.id);}
    }
    return {b,g,read,births,actionsAtTick};
}
export function runVehicleDemand(v:VehicleDemandVariant={},limit=320){
    const x=startVehicleDemand(v);try{const rows=[x.read()];x.b.select("primary");while(x.g.currentTick<limit&&x.g.status!==GameStatus.Ended){x.actionsAtTick();x.b.step();rows.push(x.read());}return {v,rows,births:x.births,records:x.b.replay.actionRecords.map(a=>[a.tick,a.playerId,a.actionType,[...a.data]]),final:rows.at(-1)!};}finally{x.b.dispose();}
}
