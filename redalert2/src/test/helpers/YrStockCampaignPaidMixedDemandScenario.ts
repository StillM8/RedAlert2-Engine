import {startBranchingCampaign} from "./BranchingCampaign";
import {paidDemandMap,type PaidVariant} from "./YrStockCampaignPaidDemandScenario";
import {vehicleDemandProfile,type VehicleDemandVariant} from "./YrStockCampaignPaidVehicleDemandScenario";
import {IniFile} from "@/data/IniFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {FactoryType} from "@/game/rules/TechnoRules";
import {EventType} from "@/game/event/EventType";
import {GameStatus} from "@/game/Game";
import {OrderType} from "@/game/order/OrderType";
import {resolveAresFactoryPlantCost} from "@/extensions/ares/AresFactoryPlant";
import type {Replay} from "@/network/gamestate/Replay";

type Category="infantry"|"vehicle";
type Mode="demand"|"human"|"free"|"preexisting"|"only-infantry"|"only-vehicle"|"no-start";
export type MixedDemandVariant=Omit<VehicleDemandVariant,"mode">&{
    mode?:Mode;reverse?:boolean;target?:Category;missing?:Category;wrongFactory?:Category;blocked?:Category;lateBlock?:Category;
    failedAdd?:Category;spyTheft?:boolean;footDiscount?:boolean;footCountryDiscount?:boolean;shape?:string;badTask?: "third"|"two-foot"|"two-vehicle"|"sparse";
};
const ops=(...a:[number,string|number][])=>[a.length,...a.flatMap(([id,arg])=>[id,0,arg,0,0,0,0,0])].join(",");
const pos=(t:any)=>t?[t.rx,t.ry]:null;
const base=(v:MixedDemandVariant):PaidVariant=>{
    const {mode,teamGroup,taskForceGroup,credits,...rest}=v;
    return {mode:mode==="human"?"no-demand":mode==="free"?"free":mode==="preexisting"||mode==="only-infantry"?"preexisting":mode==="no-start"?"no-start":"demand",
        credits:credits??"3",teamGroup:teamGroup===undefined?"-1":teamGroup,taskForceGroup:taskForceGroup===undefined?"-1":taskForceGroup,...rest};
};
export function mixedDemandMap(source:string,v:MixedDemandVariant={}){
    const mode=v.mode??"demand",target=v.target??"infantry";
    let spec=v.reverse?"0=1,SCOUT\n1=1,RANGER":"0=1,RANGER\n1=1,SCOUT";
    if(v.badTask==="third")spec+="\n2=1,MECHANIC";
    if(v.badTask==="two-foot")spec="0=2,RANGER\n1=1,SCOUT";
    if(v.badTask==="two-vehicle")spec="0=1,RANGER\n1=2,SCOUT";
    if(v.badTask==="sparse")spec="0=1,RANGER\n2=1,SCOUT";
    let text=paidDemandMap(source,base(v)).replace("0=1,RANGER",spec)
        .replace("[Infantry]","10="+(mode==="human"||v.wrongFactory==="vehicle"?"Lead":"Guard")+",GARAGE,256,26,25,0,None,0,0,1,Guard,0,0,0,0,0\n[Infantry]");
    if(v.spyTheft)text=text.replace("2=Lead,SPYPROBE,256,21,23","2=Lead,SPYPROBE,256,23,22");
    if(v.iq!==undefined)text=text.replace("IQ=0\nCredits=","IQ="+v.iq+"\nCredits=");
    if(mode==="preexisting"||mode==="only-vehicle")text=text.replace("[VariableNames]","[Units]\n0=Guard,SCOUT,256,28,19,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0\n[VariableNames]");
    if(mode==="human"){
        text=text.replace("Credits=10\n","Credits=300\n").replace("1=Guard,BARRACK,","1=Lead,BARRACK,").replace("House=Guard\nTaskForce=DEMANDFORCE","House=Lead\nTaskForce=DEMANDFORCE")
            .replace(/^PRIMARY=4,3,.*$/m,"PRIMARY="+ops([3,0],[56,9],[54,"PRIMARY"]))
            .replace(/^ALTERNATE=5,28,.*$/m,"ALTERNATE="+ops([4,"DEMANDTEAM"],[54,"ALTERNATE"]));
    }
    if(v.wrongFactory==="infantry")text=text.replace("1=Guard,BARRACK,","1=Lead,BARRACK,");
    if(v.missing==="infantry")text=text.replace(/^1=Guard,BARRACK,.*\n/m,"");
    if(v.missing==="vehicle")text=text.replace(/^10=Guard,GARAGE,.*\n/m,"");
    if(v.blocked)text=text.replace("[Infantry]","4=Lead,BLOCKER,256,"+(v.blocked==="infantry"?"25,22":"29,26")+",0,None,0,0,1,Guard,0,0,0,0,0\n[Infantry]");
    if(v.lateBlock){
        text=text.replace("Credits=10\n","Credits=1000\n").replace("[Infantry]","4=Lead,DEPOT,256,29,23,0,None,0,0,1,Guard,0,0,0,0,0\n[Infantry]");
        text=text.replace(/^PRIMARY=5,3,.*$/m,"PRIMARY="+ops([3,0],[3,1],[4,"DEMANDTEAM"],[56,9],[54,"PRIMARY"],[54,"ALTERNATE"]));
    }
    if(v.scenario==="factory-loss"){
        const xy=target==="infantry"?"24,21":"26,24";
        text=text.replace(/^1=Lead,MECHANIC,256,\d+,\d+,1,/m,"1=Lead,MECHANIC,256,"+xy+",1,");
    }else if(["actor-killed","actor-transferred","factory-destroyed","exit-actor-killed","exit-actor-transferred","exit-factory-destroyed"].includes(v.scenario??"")){
        text=text.replace(/^1=Lead,MECHANIC,256,\d+,\d+,1,/m,"1=Lead,MECHANIC,256,24,20,1,");
    }
    return text;
}
export function mixedDemandProfile(v:MixedDemandVariant={}){
    const p=vehicleDemandProfile({...base(v),cost:v.cost??200,foundation:v.shape??"3x2",eco:v.eco??"ownable",iq:v.iq??"0",
        iqHarvester:v.iqHarvester,parentCountry:v.parentCountry,explicitEmptyRefineries:v.explicitEmptyRefineries});
    const mod=(s:string)=>p.rulesOverlay=p.rulesOverlay.clone().mergeWith(new IniFile(s));
    if(v.mode==="human")mod("[BARRACK]\nOwner=Indigo,Ochre\n[RANGER]\nOwner=Indigo,Ochre");
    if(v.scenario==="factory-loss")mod("[BARRACK]\nCapturable=yes");
    if(v.blocked||v.lateBlock){
        mod("[BuildingTypes]\n5=BLOCKER\n[BLOCKER]\nOwner=Indigo\nStrength=300\nTechLevel=1\nCost=80\nBuildCat=Power\nAdjacent=5\nBaseNormal=yes\nPower=100\n[DEPOT]\nConstructionYard=yes\nFactory=BuildingType\nPower=1000\nBaseNormal=yes");
        p.artOverlay=p.artOverlay.clone().mergeWith(new IniFile("[BLOCKER]\nFoundation=1x1"));
    }
    if(v.footDiscount)mod("[DEPOT]\nFactoryPlant=yes\nInfantryCostBonus=0.5");
    if(v.footCountryDiscount)mod("[Ochre]\nCostInfantryMult=0.5");
    if(v.failedAdd)mod("["+(v.failedAdd==="infantry"?"RANGER":"SCOUT")+"]\nBuildLimit=0");
    return p;
}
export function startMixedDemand(v:MixedDemandVariant={},resume?:Replay,viewerReplay=false){
    const b=startBranchingCampaign(resume,v.noCampaignOpts?{} as any:undefined,1,s=>mixedDemandMap(s,v),mixedDemandProfile(v),v.solo!==false,viewerReplay,v.roster!==false);
    const g=b.game,ai=g.getPlayerByHouseName("Guard"),owner=v.mode==="human"?b.local:ai,other=g.getPlayerByHouseName("Support"),
        f=g.rules.getObject("RANGER",ObjectType.Infantry),u=g.rules.getObject("SCOUT",ObjectType.Vehicle);
    const infantry=owner.production.getQueue(QueueType.Infantry),vehicles=owner.production.getQueue(QueueType.Vehicles);
    const barrack=owner.production.getPrimaryFactory(FactoryType.InfantryType),garage=owner.production.getPrimaryFactory(FactoryType.UnitType),births:any[]=[],infiltrations:any[]=[];
    g.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>births.push({tick:g.currentTick,owner:e.target.owner.name,id:e.target.id,name:e.target.name,paid:e.paid,price:e.target.purchaseValue,hp:e.target.healthTrait.getHitPoints()}));
    g.events.subscribe(EventType.BuildingInfiltration,(e:any)=>infiltrations.push({tick:g.currentTick,target:e.target?.name??null,owner:e.target?.owner?.name??null,banks:[b.local.credits,ai.credits]}));
    const factory=(x:any)=>x?{id:x.id,owner:x.owner.name,status:x.factoryTrait.status,holder:x.factoryTrait.deliveringUnit?.id??null,live:x.isSpawned&&!x.isDestroyed,rally:pos(x.rallyTrait?.getRallyPoint()),delivery:x.factoryTrait.deliveryRally?{point:pos(x.factoryTrait.deliveryRally.rallyPoint),node:pos(x.factoryTrait.deliveryRally.rallyNode?.tile),retry:x.factoryTrait.exitRetryTicks}:null}:null;
    const result=()=>{const r=g.campaignResult;return r?{outcome:r.outcome,victory:r.victory,scripted:r.scripted,house:r.house?[r.house.playerListIndex,r.house.houseName??r.house.name]:null,houseName:r.houseName,nextScenario:r.nextScenario,altNextScenario:r.altNextScenario,endOfGame:r.endOfGame,skipScore:r.skipScore}:null;};
    const actors=()=>owner.getOwnedObjects(true).filter(o=>["RANGER","SCOUT"].includes(o.name)&&!o.isDestroyed);
    const read=()=>({tick:g.currentTick,hash:g.getHash(),rng:g.prng.getHash(),bank:owner.credits,human:b.local.credits,production:[b.local.productionEnabled,ai.productionEnabled],
        queue:{infantry:infantry.captureState(),vehicles:vehicles.captureState()},
        quotes:[f,u].map(r=>({type:r.type,index:r.index,available:owner.production.isAvailableForProduction(r),price:resolveAresFactoryPlantCost(r,owner,g.rules.npatchEdition,g.rules.phobosEdition)})),
        factories:[factory(barrack),factory(garage)],members:actors().map((o:any)=>({id:o.id,type:o.name,tile:pos(o.tile),hp:o.healthTrait.getHitPoints(),purchase:o.purchaseValue??null,idle:o.unitOrderTrait.isIdle(),
            assigned:g.teamRuntime.getTeamForObject(o.id)??null,moveResult:o.moveTrait.captureState().lastMoveResult??null,
            tasks:o.unitOrderTrait.getTasks().map((t:any)=>({kind:t.constructor.name,status:t.status,host:t.factory?.id??null,target:pos(t.targetTile),node:pos(t.rallyPoint?.tile),paidActor:t.paidActor===o,paidPrice:t.paidPrice??null,paidVehicle:t.paidVehicle??null,cancellable:t.cancellable}))})),
        worldMembers:g.world.getAllObjects().filter((o:any)=>["RANGER","SCOUT"].includes(o.name)&&!o.isDestroyed).map((o:any)=>({id:o.id,type:o.name,owner:o.owner.name,hp:o.healthTrait.getHitPoints(),tasks:o.unitOrderTrait.getTasks().map((t:any)=>t.constructor.name)})),
        team:g.teamRuntime.captureState(),recruited:g.teamRuntime.getMembers("DEMANDTEAM"),
        support:other?{bank:other.credits,production:other.productionEnabled,infantry:other.production.getQueue(QueueType.Infantry).captureState()}:null,
        ...(v.lateBlock?{humanQueue:b.local.production.getQueue(QueueType.Structures).captureState(),placed:b.local.getOwnedObjects().filter(o=>o.name==="BLOCKER").map(o=>[o.id,o.tile.rx,o.tile.ry])}:{}),
        flags:[8,9,10].map(i=>g.triggers.getLocalVariable(i)),ended:g.status===GameStatus.Ended,result:result(),bots:g.botManager["bots"].size});
    let humanTeam=false;
    function actionsAtTick(){
        const t=g.currentTick,scenario=v.scenario,target=v.target??"infantry";
        if(v.mode==="human"){
            if(t===1){b.actions.queueForProduction(QueueType.Vehicles,ObjectType.Vehicle,"SCOUT",1);b.actions.queueForProduction(QueueType.Infantry,ObjectType.Infantry,"RANGER",1);}
            if(!humanTeam&&actors().length===2&&actors().every(o=>o.unitOrderTrait.isIdle())&&[barrack,garage].every(x=>x?.factoryTrait.status===0&&x.factoryTrait.deliveringUnit===undefined)){
                humanTeam=true;b.select("alternate");
            }
        }
        if(v.lateBlock){
            if(t===1)b.actions.queueForProduction(QueueType.Structures,ObjectType.Building,"BLOCKER",1);
            const born=births.find(x=>x.name===(v.lateBlock==="infantry"?"RANGER":"SCOUT"));
            if(born&&t===born.tick+1){
                const [x,y]=v.lateBlock==="infantry"?[25,22]:[29,26],tile=g.map.tiles.getByMapCoords(x,y)!;
                if(!g.getConstructionWorker(b.local).canPlaceAt("BLOCKER",tile,{normalizedTile:true,paidPlacement:true}))throw Error("Actual paid late mixed blocker placement not legal");
                b.actions.placeBuilding("BLOCKER",x,y);
            }
        }
        if(v.spyTheft&&t===(v.actionAt??10)){
            const spy=b.local.getOwnedObjects().find(o=>o.name==="SPYPROBE")!,vault=ai.getOwnedObjects().find(o=>o.name==="VAULT")!;
            b.actions.orderUnits([spy.id],OrderType.Occupy,vault.id);
        }
        if(scenario==="delayed-start"&&t===(v.actionAt??40)||scenario==="settled"&&t===(v.actionAt??230)||
            scenario==="destroy-before"&&t===(v.actionAt??1)||["destroy-paid","competing","other-house"].includes(scenario??"")&&t===(v.actionAt??25))b.select("alternate");
        if(["actor-killed","actor-transferred","exit-actor-killed","exit-actor-transferred"].includes(scenario??"")&&t===(v.actionAt??85)){
            const actor=actors().find(o=>o.name===(target==="infantry"?"RANGER":"SCOUT")),gun=b.local.getOwnedObjects().find(o=>o.name==="MECHANIC"&&o.tile.ry===20);
            if(!actor||!gun)throw Error("Missing actual combat actors for mixed pair");
            b.actions.orderUnits([gun.id],OrderType.Attack,actor.id);
        }
        if((scenario==="factory-destroyed"&&t===(v.actionAt??20)||scenario==="exit-factory-destroyed"&&t===(v.actionAt??80))){
            const gun=b.local.getOwnedObjects().find(o=>o.name==="MECHANIC"&&o.tile.ry===20),host=target==="infantry"?barrack:garage;
            if(!gun||!host)throw Error("Missing actual mixed host attack actors");
            b.actions.orderUnits([gun.id],OrderType.Attack,host.id);
        }
        if(scenario==="factory-loss"&&t===(v.actionAt??10)){
            const engineer=b.local.getOwnedObjects().find(o=>o.name==="MECHANIC"&&o.tile.ry!==(22)),host=target==="infantry"?barrack:garage;
            if(!engineer||!host)throw Error("Missing actual mixed capture actors");
            b.actions.orderUnits([engineer.id],OrderType.Capture,host.id);
        }
    }
    return {b,g,read,births,infiltrations,actionsAtTick};
}
export function runMixedDemand(v:MixedDemandVariant={},limit=360){
    const x=startMixedDemand(v);try{const rows=[x.read()];x.b.select("primary");
        while(x.g.currentTick<limit&&x.g.status!==GameStatus.Ended){x.actionsAtTick();x.b.step();rows.push(x.read());}
        return {v,rows,births:x.births,infiltrations:x.infiltrations,records:x.b.replay.actionRecords.map(a=>[a.tick,a.playerId,a.actionType,[...a.data]]),final:rows.at(-1)!};
    }finally{x.b.dispose();}
}
