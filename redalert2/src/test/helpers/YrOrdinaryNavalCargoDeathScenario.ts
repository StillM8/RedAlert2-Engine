// Original authored harbor map and conventional units only; ordinary paid
// queue, movement, transport entry/evacuation and hostile passive projectile.
// Entirely original authored harbor campaign. MapFile reads actual packed water
// tiles before GameFactory; no state/counter/event injection after launch.
import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {GameFactory} from "@/game/GameFactory";
import {BoxedVar} from "@/util/BoxedVar";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionsApi} from "@/game/api/ActionsApi";
import {OrderType} from "@/game/order/OrderType";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {ReplayRecorder} from "@/network/gamestate/ReplayRecorder";
import {Replay} from "@/network/gamestate/Replay";
import {EventType} from "@/game/event/EventType";
import {GameStatus} from "@/game/Game";
import {rules,art} from "@/test/helpers/AuthoredRelayContent";
import {campaignCatalog} from "@/test/helpers/BranchingCampaign";
import {profile,type Variant} from "@/test/helpers/YrStockCampaignAiCreditScenario";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {campaignLaunchToGameScreenParams} from "@/campaign/CampaignLaunch";
import {createCampaignLaunch} from "@/campaign/CampaignSession";

import {navyClearedMap,navyClearedRules,navyClearedArt,navyClearedTile,type NavyVariant} from "./YrStockNavyClearedScenario";
import {SpeedType} from "@/game/type/SpeedType";

export type NavalCargoCase = "coast" | "deep" | "land" | "unload" | "preplaced" | "armed" | "forced" | "explicit-survivor" | "noncanonical-water" | "multiple" | "special" | "passenger-by-size" | "initial-payload" | "cargo-metadata";
export type NavalCargoVariant = Omit<NavyVariant, "kind" | "reference"> & { case?: NavalCargoCase };
const route = (v: NavalCargoVariant) => v.case ?? "coast";
const ensure = (ok: unknown, message: string) => { if (!ok) throw Error("Actual authored cargo route refused: " + message); };
const overlayVariant = (v: NavalCargoVariant): NavyVariant => ({...v,kind:"loaded",reference:"0"});
export function navalCargoMap(v: NavalCargoVariant = {}) {
    const c = route(v), pos = c === "deep" ? "30,21" : c === "land" ? "31,23" : "31,22";
    let map = navyClearedMap(overlayVariant(v)).replace("0=Guard,PATROL,256,29,22,64,Guard,None",
        "0=Guard,PATROL,256," + pos + ",64,Guard,None").replace("ENABLE=1,13,0,36","ENABLE=1,13,0,10000");
    if (c === "preplaced") map = map.replace("[Units]", "[Units]\n9=Lead,FERRY,256,26,25,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0");
    if (c === "initial-payload") map = map.replace("0=Lead,MECHANIC,256,25,26,1,Guard,0,None,0,0,0,0","");
    if (c === "multiple") map = map.replace("[Infantry]", "[Infantry]\n9=Lead,MECHANIC,256,25,27,1,Guard,0,None,0,0,0,0");
    if (c === "forced") map = map.replace("[Tags]", "[Tags]\nKILLTAG=0,Forced loss,KILL")
        .replace("[Triggers]", "[Triggers]\nKILL=Lead,<none>,Forced loss,0,1,1,1,0")
        .replace("[Events]", "[Events]\nKILL=1,13,0,30")
        .replace("[Actions]", "[Actions]\nKILL=1,121,0,Lead,0,0,0,0,0");
    if (c === "unload") map = map.replace("0=Guard,PATROL,256," + pos + ",64,Guard,None,0,-1,0,0,0,-1,None,None,None,0","");
    return map;
}
export function navalCargoRules(v: NavalCargoVariant = {}) {
    const c = route(v), modified = navyClearedRules(overlayVariant(v)), set = (name:string,key:string,value:string) => modified.getSection(name)!.set(key,value);
    set("PATROL","CanPassiveAquire","yes"); set("PATROL","CanRetaliate","no");
    set("ReturnProbe","Range",c === "deep" ? "1.6" : "2.5"); set("ReturnProbe","Damage","300");
    set("MECHANIC","Engineer","no"); set("FERRY","Weight","1"); set("FERRY","ThreatPosed","2");
    set("FERRY","Crashable","no"); set("FERRY","Explodes","no"); set("General","ShipSinkingWeight","4");
    if (c === "armed") { set("MECHANIC","Primary","ShoalProbe"); set("MECHANIC","CanPassiveAquire","no"); set("MECHANIC","CanRetaliate","no"); }
    if (c === "explicit-survivor") set("FERRY","Survivor.PassengerChance","100");
    if (c === "noncanonical-water") set("Water","Foot","00%");
    if (c === "special") set("MECHANIC","Engineer","yes");
    if (c === "passenger-by-size") set("FERRY","Passengers.BySize","no");
    if (c === "cargo-metadata") set("MECHANIC","Promote.IncludePassengers","yes");
    if (c === "initial-payload") {set("FERRY","InitialPayload.Types","MECHANIC");set("FERRY","InitialPayload.Nums","1");}
    return modified;
}
export const navalCargoArt = navyClearedArt;
export const navalCargoTile = navyClearedTile;
export function actNavalCargo(game:any, actions:any, v:NavalCargoVariant = {}) {
    const c = route(v), t = game.currentTick, lead = game.getPlayerByHouseName("Lead"), yard = lead.getOwnedObjects(true).find((o:any)=>o.name==="SLIP");
    const ferry = lead.getOwnedObjects(true).find((o:any)=>o.name==="FERRY");
    const riders = lead.getOwnedObjects(true).filter((o:any)=>o.name==="MECHANIC");
    if(t===20&&c!=="preplaced"){
        ensure(lead.productionEnabled && lead.production.isAvailableForProduction(game.rules.getObject("FERRY",ObjectType.Vehicle)),"actual Ships queue available");
        actions.queueForProduction(QueueType.Ships,ObjectType.Vehicle,"FERRY",1);
    }
    if(t===176&&c!=="preplaced"){
        ensure(ferry?.unitOrderTrait.isIdle()&&!yard.factoryTrait.deliveringUnit,"settled paid ferry");
        actions.orderUnits([ferry.id],OrderType.Move,26,25);
    }
    if(t===320&&c!=="initial-payload"){
        ensure(ferry&&riders.length===(c==="multiple"?2:1)&&ferry.unitOrderTrait.isIdle()&&ferry.tile.rx===26&&ferry.tile.ry===25,"shore before ordinary boarding");
        actions.orderUnits(riders.map((o:any)=>o.id),OrderType.EnterTransport,ferry.id);
    }
    const departAt=c==="multiple"?410:348;
    if(t===departAt){
        ensure(ferry&&riders.every((o:any)=>ferry.transportTrait.units.includes(o)&&o.limboData?.inTransport)&&ferry.unitOrderTrait.isIdle(),"settled actual hold before departure");
        if(c==="unload") actions.orderUnits([ferry.id],OrderType.DeploySelected);
        else actions.orderUnits([ferry.id],OrderType.Move,c==="deep"?30:31,c==="deep"?22:c==="land"?25:24);
    }
}
function readCargoBase(game:any){
 const lead=game.getPlayerByHouseName("Lead"),guard=game.getPlayerByHouseName("Guard"),
  yard=lead.getOwnedObjects(true).find((o:any)=>o.name==="SLIP");
 const objs=(p:any)=>p.getOwnedObjects(true).map((o:any)=>({
  id:o.id,name:o.name,type:o.type,owner:o.owner.name,hp:o.healthTrait.getHitPoints(),
  tile:[o.tile?.rx??null,o.tile?.ry??null],zone:o.zone??null,spawned:o.isSpawned,world:game.world.hasObjectId(o.id),
  owned:p.getOwnedObjectById(o.id)===o,naval:o.rules.naval,passengers:o.rules.passengers,
  capacity:o.transportTrait?.getMaxCapacity?.()??null,transport:!!o.transportTrait,
  cargo:o.transportTrait?.units.map((u:any)=>u.id)??[],limbo:!!o.limboData,inTransport:o.limboData?.inTransport===true,
  idle:o.unitOrderTrait?.isIdle?.()??null,tasks:o.unitOrderTrait?.getTasks().map((t:any)=>t.constructor.name)??[],
  price:o.purchaseValue??null}));
 return {tick:game.currentTick,hash:game.getHash(),rng:game.prng.getHash(),bank:lead.credits,
  production:lead.productionEnabled,available:lead.production.isAvailableForProduction(game.rules.getObject("CUTTER",ObjectType.Vehicle)),
  queue:lead.production.getQueue(QueueType.Ships).captureState(),delivering:yard.factoryTrait.deliveringUnit?.id??null,
  lead:objs(lead),guard:objs(guard),flag:game.triggers.getLocalVariable(8),confirm:game.triggers.getLocalVariable(9),
  watch:game.triggers.captureState().instances.find((i:any)=>i.id==="CLEARWATCH")??null,
  ended:game.status===GameStatus.Ended,result:game.campaignResult?{victory:game.campaignResult.victory,
    scripted:game.campaignResult.scripted,next:game.campaignResult.nextScenario}:null,profile:game.rules.yrOrdinaryAreaArmorPolicy};
}
export function readNavalCargo(game:any) {
    const base=readCargoBase(game), lead=game.getPlayerByHouseName("Lead"), guard=game.getPlayerByHouseName("Guard");
    return {...base, losses:[lead.getUnitsLost(ObjectType.Infantry),lead.getUnitsLost(ObjectType.Vehicle)],
        kills:[guard.getUnitsKilled(ObjectType.Infantry),guard.getUnitsKilled(ObjectType.Vehicle)],score:guard.score};
}
export function observeNavalCargoEvents(game:any, events:any[], witness:any[]) {
    const names=["FERRY","MECHANIC","PATROL"];
    const off=[EventType.ObjectSpawn,EventType.FactoryProduceUnit,EventType.ObjectUnspawn,EventType.EnterTransport,
        EventType.EnterObject,EventType.LeaveTransport,EventType.WeaponFire,EventType.InflictDamage,EventType.ObjectDestroy].map(typ=>
        game.events.subscribe(typ,(e:any)=>{
            const o=e.target??e.gameObject;
            if(!o||!names.includes(o.name))return;
            const attacker=e.attackerInfo??e.attacker;
            events.push({kind:EventType[typ],tick:game.currentTick,id:o.id,name:o.name,owner:o.owner?.name,
                hp:o.healthTrait.getHitPoints(),tile:[o.tile.rx,o.tile.ry],zone:o.zone,paid:e.paid??null,price:o.purchaseValue??null,
                damage:e.damageHitPoints??null,source:attacker?.obj?.id??e.source?.id??null,
                killerOwner:attacker?.player?.name??null,weapon:attacker?.weapon?.rules?.name??e.weapon?.rules?.name??null});
            if(typ!==EventType.InflictDamage||o.name!=="FERRY")return;
            witness.push({tick:game.currentTick,hp:e.currentHealth,previous:e.prevHealth,damage:e.damageHitPoints,
                tile:[o.tile.rx,o.tile.ry],land:o.tile.landType,terrain:o.tile.terrainType,tileZ:o.tile.z,
                elevation:o.tileElevation,height:o.position.worldPosition.y,bridge:!!game.map.tileOccupation.getBridgeOnTile(o.tile),
                onBridge:o.onBridge,zone:o.zone,occupants:game.map.tileOccupation.getObjectsOnTile(o.tile).map((a:any)=>a.id),
                source:attacker?.obj?.id,sourceOwner:attacker?.player?.name,ordinary:attacker?.ordinaryProjectileImpact,
                unmodified:attacker?.yrOrdinaryUnmodifiedProjectile===true,price:o.purchaseValue,
                near:[-1,0,1].flatMap(dx=>[-1,0,1].map(dy=>{const t=game.map.tiles.getByMapCoords(o.tile.rx+dx,o.tile.ry+dy);return [t.rx,t.ry,t.landType,game.map.terrain.getPassableSpeed(t,SpeedType.Foot,true,false,[],true)];})),
                hold:o.transportTrait.captureState(),cargo:o.transportTrait.units.map((a:any)=>({id:a.id,owner:a.owner.name,
                    hp:a.healthTrait.getHitPoints(),spawned:a.isSpawned,world:game.world.hasObjectId(a.id),owned:a.owner.getOwnedObjectById(a.id)===a,
                    limbo:{...a.limboData},tasks:a.unitOrderTrait.getTasks().map((t:any)=>t.constructor.name),idle:a.moveTrait.isIdle(),
                    foot:game.rules.getLandRules(o.tile.landType).getSpeedModifier(a.rules.speedType)}))});
        }));
    return ()=>off.forEach((f:any)=>f());
}
export function startNavalCargo(v:NavalCargoVariant={},resume?:Replay,viewer=false){
 const map=new MapFile().fromString(navalCargoMap(v));
 ensure(map.maxTileNum===1&&map.tiles.filter(t=>t?.tileNum===1).length===60,"actual encoded authored water map");
 const terrain={getTileImage:navyClearedTile,isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
 const opts={...(resume?.gameOpts??campaignLaunchToGameScreenParams(createCampaignLaunch(campaignCatalog.campaigns[0],{difficulty:"hard"})!).gameOpts),
  gameSpeed:5,credits:0,unitCount:0,maxSlots:2,shortGame:false,cratesAppear:false,superWeapons:false,
  multiEngineer:!!v.multiEngineer,humanPlayers:[{name:"Commander",countryId:0,colorId:0,startPos:0,teamId:0}],aiPlayers:[]};
 const scoped=profile({mode:"credit",...v});
 const game=GameFactory.create(map as any,terrain,rules.clone(),art.clone().mergeWith(navalCargoArt()),new IniFile(),navalCargoRules(v),[],
  71,1,opts as any,{getById(){throw Error("Campaign does not use skirmish mode");}} as any,v.solo!==false,{},undefined,
  new BoxedVar(false),new BoxedVar(-1),undefined,v.engineerPolicy??"legacy",scoped.npatchEdition,scoped.edition,undefined,scoped.yrAreaArmorProfile);
 const local=v.solo!==false?game.resolveLocalPlayerForSession("Commander"):game.getPlayerByHouseName("Lead");
 game.init(viewer?undefined:local);game.start();
 const replay=new Replay();replay.gameOpts=opts;replay.name="Authored naval cargo death";
 if(resume){replay.actionRecords=[...resume.actionRecords];replay.eventRecords=[...resume.eventRecords];replay.hashCheckpoints=[...resume.hashCheckpoints];}
 const f=new ActionFactory();new ActionFactoryReg().register(f,game,local.name);const q=new ActionQueue();
 const turns=(()=>{try{return new SoloPlayTurnManager(game,local,q,undefined,new ReplayRecorder(game,replay),resume?{
  records:resume.actionRecords,hashCheckpoints:resume.hashCheckpoints,untilTick:resume.finishedTick!,actionFactory:f,
  extensionState:resume.extensionState,worldState:resume.worldState,
  restoreExtensionState:state=>restoreExtensionState(game,state,{strict:true,pendingSelectionPolicy:"solo-resume",superWeaponWorld:game}),
  restoreWorldState:state=>restoreWorldState(game,state,{strict:true,createObject:(type,name)=>game.createObject(type,name),
    spawnObject:(obj,tile)=>game.restoreSpawnedObject(obj,tile),unspawnObject:obj=>game.restoreUnspawnedObject(obj)})}:undefined);}
  catch(e){game.dispose();throw e;}})();
 turns.init();const actions=new ActionsApi(game as any,f,q,local),events:any[]=[],witness:any[]=[],off=observeNavalCargoEvents(game,events,witness);
 return {game,local,actions,turns,replay,events,witness,read:()=>readNavalCargo(game),act:()=>actNavalCargo(game,actions,v),
  step(n=1){for(let i=0;i<n&&game.status!==GameStatus.Ended;i++)turns.doGameTurn(game.currentTick*turns.getTurnMillis());},
  checkpoint(recorded=true){const r=new Replay();Object.assign(r,{gameOpts:opts,name:replay.name,worldState:captureWorldState(game),extensionState:captureExtensionState(game)});
   if(recorded){r.actionRecords=[...replay.actionRecords];r.eventRecords=[...replay.eventRecords];r.hashCheckpoints=[...replay.hashCheckpoints];}
   const pending=turns.capturePendingSoloCampaignSelections();if(pending)r.extensionState={...r.extensionState as object,pendingSoloCampaignSelections:pending};
   r.finish(game.currentTick);return r.serialize();},
  dispose(){off();turns.dispose();game.dispose();}};
}
