// Original fictional campaign. Native standing ownership objective is separate
// from combat/death, and the enemy's remaining infantry keeps the house alive.
import { IniFile } from "@/data/IniFile";
import { GameStatus } from "@/game/Game";
import { EventType } from "@/game/event/EventType";
import { OrderType } from "@/game/order/OrderType";
import { ObjectType } from "@/engine/type/ObjectType";
import type { Replay } from "@/network/gamestate/Replay";
import { createCampaignLaunch } from "@/campaign/CampaignSession";
import { campaignLaunchToGameScreenParams } from "@/campaign/CampaignLaunch";
import { startBranchingCampaign, campaignCatalog } from "./BranchingCampaign";
import { profile, type Variant } from "./YrStockCampaignAiCreditScenario";
import { attackWaypointRules, attackWaypointArt } from "./YrStockTeamAttackWaypointScenario";

export type ClearedCase = "capture" | "delayed" | "initial" | "remaining" | "no-act" |
    "destroy" | "transfer-back" | "recapture" | "destroy-rebuilt";
export type ClearedVariant = Partial<Variant> & {kind?: ClearedCase; reference?: string;
    special?: "dontScore" | "insignificant" | "undeploy"; duplicateCountry?: boolean; multiEngineer?: boolean; persistent?: boolean};
const ops = (...actions: [number,string|number][]) =>
    [actions.length,...actions.flatMap(([id,p])=>[id,0,p,0,0,0,0,0])].join(",");

export function buildingsClearedMap(source: string, v: ClearedVariant = {}) {
    const k = v.kind ?? "capture", pre = k === "initial", delayed = k === "delayed",
        reenter = k === "transfer-back" || k === "recapture", rebuilt = k === "destroy-rebuilt",
        attack = k === "destroy" || rebuilt;
    let s = source.replace("7=BeaconArmed,0\n[Tags]","7=BeaconArmed,0\n8=BuildingsCleared,0\n9=ConfirmClearance,0\n[Tags]")
        .replace("[Tags]",`[Tags]\nCLEARTAG=${v.persistent?2:0},Remove final structure,CLEARWATCH`)
        .replace("[Triggers]",`[Triggers]\nCLEARWATCH=Lead,<none>,No Guard buildings,${delayed?1:0},1,1,1,0`)
        .replace("[Events]",`[Events]\nCLEARWATCH=${reenter||rebuilt?"2":"1"},10,0,${v.reference??"1"}${reenter||rebuilt?",36,0,9":""}`)
        .replace("[Actions]","[Actions]\nCLEARWATCH="+ops([56,8]))
        .replace("PRIMARY=1,33,0,0","PRIMARY=1,13,0,1")
        .replace(/^PRIMARY=5,.+$/m,"PRIMARY="+ops([54,"PRIMARY"],[54,"ALTERNATE"]))
        .replace("0=Guard,DEPOT,256,22,22,0,None",`0=${pre?"Lead":"Guard"},DEPOT,256,22,22,0,${reenter?"RETURNTAG":"None"}`)
        .replace("[Infantry]",(k==="remaining"?"1=Guard,DECOY,256,26,24,0,None,0,0,1,Guard,0,0,0,0,0\n":"")+"[Infantry]")
        .replace("[VariableNames]","2=Guard,MECHANIC,256,27,25,1,Guard,0,None,0,0,0,0\n"+
            (attack?"3=Lead,RANGER,256,19,19,1,Guard,0,None,0,0,0,0\n":"")+"[VariableNames]");
    if (delayed || reenter || rebuilt) s = s
        .replace("[Tags]","[Tags]\nENABLETAG=0,Enable objective,ENABLE")
        .replace("[Triggers]","[Triggers]\nENABLE=Lead,<none>,Enable objective,0,1,1,1,0")
        .replace("[Events]","[Events]\nENABLE=1,13,0,16")
        .replace("[Actions]","[Actions]\nENABLE="+ops(delayed?[53,"CLEARWATCH"]:[56,9]));
    if(reenter)s=s.replace("[Tags]","[Tags]\nRETURNTAG=0,Transfer same building back,RETURN")
        .replace("[Triggers]","[Triggers]\nRETURN=Lead,<none>,Return same structure,0,1,1,1,0")
        .replace("[Events]","[Events]\nRETURN=1,13,0,8")
        .replace("[Actions]","[Actions]\nRETURN="+ops([14,"Guard"]));
    if(rebuilt)s=s.replace("99=19019\n[Houses]","99=19019\n2=24024\n[Houses]")
        .replace("[Tags]","[Tags]\nREBUILDTAG=0,New Guard building,REBUILD")
        .replace("[Triggers]","[Triggers]\nREBUILD=Guard,<none>,New Guard structure,0,1,1,1,0")
        .replace("[Events]","[Events]\nREBUILD=1,13,0,10")
        .replace("[Actions]","[Actions]\nREBUILD=1,125,0,DECOY,0,0,0,2,0");
    if(v.duplicateCountry)s=s.replace("1=Guard\n[Lead]","1=Guard\n2=Support\n[Lead]")
        .replace("Color=Red\n[Structures]","Color=Red\n[Support]\nCountry=Ochre\nColor=Red\n[Structures]");
    return s;
}
export function buildingsClearedRules(v: ClearedVariant = {}) {
    const special=v.special==="dontScore"?"DontScore=yes\n":v.special==="insignificant"?"Insignificant=yes\n":
        v.special==="undeploy"?"UndeploysInto=VAN\n":"";
    return attackWaypointRules({kind:"manual"}).mergeWith(new IniFile("[DEPOT]\nCapturable=yes\nTechLevel=1\n"+special));
}
export const buildingsClearedArt = attackWaypointArt;
export function readBuildingsCleared(g: any) {
    const p=g.getPlayerByHouseName("Lead"),a=g.getPlayerByHouseName("Guard"),state=g.triggers.captureState();
    const objects=(owner:any)=>owner.getOwnedObjects(true).map((o:any)=>({
        id:o.id,name:o.name,type:o.type,owner:o.owner.name,hp:o.healthTrait.getHitPoints(),
        point:[o.tile.rx,o.tile.ry],world:g.world.hasObjectId(o.id),spawned:o.isSpawned,limbo:!!o.limboData,
        owned:owner.getOwnedObjectById(o.id)===o,tasks:o.unitOrderTrait?.getTasks().map((t:any)=>t.constructor.name)??[]}));
    return {tick:g.currentTick,hash:g.getHash(),rng:g.prng.getHash(),lead:objects(p),guard:objects(a),
        flag:g.triggers.getLocalVariable(8),confirm:g.triggers.getLocalVariable(9),
        watch:state.instances.find((i:any)=>i.id==="CLEARWATCH")??null,
        ended:g.status===GameStatus.Ended,result:g.campaignResult?{
            victory:g.campaignResult.victory,scripted:g.campaignResult.scripted,next:g.campaignResult.nextScenario}:null};
}
export function actBuildingsCleared(g:any, actions:any, v:ClearedVariant={}) {
    const k=v.kind??"capture",p=g.getPlayerByHouseName("Lead"),t=g.currentTick,
        attack=k==="destroy"||k==="destroy-rebuilt";
    if((t===20&&!["initial","no-act"].includes(k))||(t===260&&k==="recapture")){
        const target=g.world.getAllObjects().find((o:any)=>o.name==="DEPOT");
        const actor=p.getOwnedObjects().find((o:any)=>o.name===(attack?"RANGER":"MECHANIC") &&
            (attack||o.tile.ry===(t===20?22:21)));
        if(!actor||!target)throw Error("Missing authored real order identity");
        actions.orderUnits([actor.id],attack?OrderType.Attack:OrderType.Capture,target.id);
    }
}
export function observeBuildingEvents(g:any, rows:any[]) {
    const subscriptions=[EventType.BuildingCapture,EventType.ObjectDestroy,EventType.EnterObject,
        EventType.ObjectUnspawn,EventType.ObjectOwnerChange,EventType.ObjectSpawn].map(typ=>
        g.events.subscribe(typ,(e:any)=>{
            const target=e.target??e.gameObject;
            if(target?.isBuilding?.() || (target?.name==="MECHANIC"&&typ===EventType.ObjectUnspawn))
                rows.push({kind:EventType[typ],tick:g.currentTick,id:target.id,name:target.name,
                    owner:target.owner?.name??null,previous:e.oldOwner?.name??e.prevOwner?.name??null,hp:target.healthTrait.getHitPoints()});
        }));
    return ()=>subscriptions.forEach((f:any)=>f());
}
export function startBuildingsCleared(v:ClearedVariant={},resume?:Replay,viewer=false) {
    const scoped=profile({mode:"credit",...v});
    scoped.rulesOverlay=buildingsClearedRules(v);scoped.artOverlay=buildingsClearedArt();
    const opts={...(resume?.gameOpts??campaignLaunchToGameScreenParams(
        createCampaignLaunch(campaignCatalog.campaigns[0],{difficulty:"hard"})!).gameOpts),...(v.multiEngineer?{multiEngineer:true}:{})};
    const r=startBranchingCampaign(resume,opts,1,s=>buildingsClearedMap(s,v),scoped,v.solo!==false,viewer,true);
    const events:any[]=[];const off=observeBuildingEvents(r.game,events);
    const read=()=>readBuildingsCleared(r.game);
    return {...r,events,read,act:()=>actBuildingsCleared(r.game,r.actions,v),dispose(){off();r.dispose();}};
}
export function observeBuildingsCleared(v:ClearedVariant={},limit=360) {
    const r=startBuildingsCleared(v);try{const rows=[r.read()];
        while(!r.read().ended&&r.game.currentTick<limit){r.act();r.step();rows.push(r.read());}
        return {rows,events:r.events.slice(),records:r.replay.actionRecords.map(a=>[a.tick,a.actionType,[...a.data]])};
    }finally{r.dispose();}
}
