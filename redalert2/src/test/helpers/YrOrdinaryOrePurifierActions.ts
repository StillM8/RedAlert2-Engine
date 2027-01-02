import {Replay} from "@/network/gamestate/Replay";
import {orePurifierScenario,type OrePurifierScenarioOptions} from "./YrOrdinaryOrePurifierScenario";
import {BuildStatus} from "@/game/gameobject/BuildStatus";
import {QueueType,QueueStatus} from "@/game/player/production/ProductionQueue";
import {ObjectType} from "@/engine/type/ObjectType";
import {EventType} from "@/game/event/EventType";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {OrderType} from "@/game/order/OrderType";
export function runOrePurifier(v:OrePurifierScenarioOptions & {mode?:Parameters<typeof orePurifierScenario>[1]}){
const r=orePurifierScenario(undefined,v.mode??"ordinary",-1,v);
const g=r.game,owner=r.local,amber=g.getPlayerByName("Amber"),sq=owner.production.getQueue(QueueType.Structures);
const ef=new ActionFactory(),eq=new ActionQueue();new ActionFactoryReg().register(ef,g,amber.name);
const remote=new SoloPlayTurnManager(g,amber,eq,undefined,r.recorder);remote.init();
const enemyApi=new ActionsApi(g as any,ef,eq,amber);
try{
 const rows:any[]=[],events:any[]=[];
 const read=()=>({...r.view(),allPurifiers:g.getAllPlayers().flatMap(p=>p.getOwnedObjects(true).filter(o=>o.name==="PURIFIER").map((o:any)=>({id:o.id,owner:o.owner.name,ready:o.buildStatus,world:g.world.hasObjectId(o.id),hp:o.healthTrait.getHitPoints(),spawned:o.isSpawned})))});
 const step=(enemy=false)=>{if(enemy)remote.doGameTurn(g.currentTick*remote.getTurnMillis());else r.step();rows.push(read());};
 const until=(p:()=>boolean,msg:string,n=1200)=>{for(let i=0;i<n&&!p();i++)step();if(!p())throw Error(msg+" "+JSON.stringify(read()));};
 const find=(name:string,p=owner)=>p.getOwnedObjects(true).find(o=>o.name===name) as any;
 const watch=(typ:any)=>g.events.subscribe(typ,(e:any)=>{const target=e.target??e.gameObject;if(target?.name==="PURIFIER")events.push({kind:EventType[typ],tick:g.currentTick,id:target.id,owner:target.owner?.name,previous:e.prevOwner?.name,source:e.attacker?.obj?.id??e.attackerInfo?.obj?.id,damage:e.damageHitPoints??null,hp:target.healthTrait.getHitPoints()})});
 [EventType.ObjectOwnerChange,EventType.ObjectDestroy,EventType.ObjectUnspawn,EventType.InflictDamage].forEach(watch);
 g.events.subscribe(EventType.PowerChange,(e:any)=>{if(e.target===owner)events.push({kind:"power",tick:g.currentTick,power:e.power,drain:e.drain})});
 const queue=(name:string)=>{r.api.queueForProduction(QueueType.Structures,ObjectType.Building,name,1);until(()=>sq.status===QueueStatus.Ready,"paid building queue ready "+name);};
 const place=(name:string,x:number,y:number,settled=true)=>{
  const q=sq.captureState(),tile=g.map.tiles.getByMapCoords(x,y)!;
  if(!g.getConstructionWorker(owner).canPlaceAt(name,tile,{normalizedTile:true,paidPlacement:true}))throw Error("actual placement blocked "+name);
  r.api.placeBuilding(name,x,y);step();
  until(()=>!!find(name),"actual paid placed "+name);
  if(settled)until(()=>find(name)?.buildStatus===BuildStatus.Ready,"ready building "+name);
  const a=find(name);events.push({kind:"placed",tick:g.currentTick,name,id:a.id,price:a.purchaseValue,hp:a.healthTrait.getHitPoints(),ready:a.buildStatus,power:owner.powerTrait.power,drain:owner.powerTrait.drain,queue:q,bank:owner.credits});
 };
 rows.push(read());until(()=>owner.getOwnedObjects().filter(o=>o.isBuilding()).every((o:any)=>o.buildStatus===BuildStatus.Ready),"preplaced ready");
 if(v.purifier!==false&&v.lifecycle!=="capture-in"){queue("PURIFIER");if(v.lifecycle!=="late")place("PURIFIER",24,25);}
 r.order();until(()=>r.births.length===1,"actual paid miner");
 let first=false,second=false,late=false;
 while(g.currentTick<2000&&!second){
  const prev=read();
  if(v.lifecycle==="late"&&!late&&prev.unit?.harvest.status===8){
   const task=r.units()[0].unitOrderTrait.getCurrentTask() as any;
   const child=task?.children?.[0];
   if(child?.constructor.name==="WaitMinutesTask"&&child.getDeterministicState().ticks<=2){place("PURIFIER",24,25,false);late=true;}
  }
  const pre=read();step();const next=read();
  if(pre.unit&&(pre.unit.harvest.ore||pre.unit.harvest.gems)&&next.unit?.harvest.ore===0&&next.unit?.harvest.gems===0&&next.credits>pre.credits){
   events.push({kind:"payout",tick:g.currentTick,before:pre.credits,after:next.credits,amount:next.credits-pre.credits,cargo:pre.unit.harvest.ore,gems:pre.unit.harvest.gems,power:pre.power,drain:pre.drain,low:pre.low,purifiers:pre.purifiers,allPurifiers:pre.allPurifiers,lease:[pre.unit.docked,pre.unit.reserved],harvest:pre.unit.harvest.status,miner:pre.unit.id,paid:pre.unit.value});
   if(first)second=true;else{
    first=true;
    if(v.restorePower){queue("PLANT");place("PLANT",22,23);}
    if(v.lifecycle==="sell"){
     const a=find("PURIFIER"),bank=owner.credits;r.api.sellBuilding(a.id);step();
     until(()=>!g.world.hasObjectId(a.id),"actual removal by normal sale");
     events.push({kind:"saleDone",tick:g.currentTick,id:a.id,refund:owner.credits-bank,owner:owner.name,world:g.world.hasObjectId(a.id)});
    } else if(v.lifecycle==="capture-in"){
     const a=find("PURIFIER",amber),e=find("MECHANIC",owner);
     if(!a||!e)throw Error("actual engineer/target absent");r.api.orderUnits([e.id],OrderType.Capture,a.id);step();until(()=>a.owner===owner,"actual incoming engineer capture");
     events.push({kind:"captureDone",tick:g.currentTick,id:a.id,owner:a.owner.name,hp:a.healthTrait.getHitPoints(),world:g.world.hasObjectId(a.id)});
    } else if(v.lifecycle==="capture"){
     const a=find("PURIFIER"),e=find("MECHANIC",amber);
     if(!a||!e)throw Error("actual engineer/target absent");enemyApi.orderUnits([e.id],OrderType.Capture,a.id);step(true);until(()=>a.owner===amber,"actual hostile engineer capture");
     events.push({kind:"captureDone",tick:g.currentTick,id:a.id,owner:a.owner.name,hp:a.healthTrait.getHitPoints(),world:g.world.hasObjectId(a.id)});
    } else if(v.lifecycle==="destroy"){
     const a=find("PURIFIER"),e=find("VAN",amber);
     if(!a||!e)throw Error("actual hostile attacker/target absent");enemyApi.orderUnits([e.id],OrderType.Attack,a.id);step(true);until(()=>!g.world.hasObjectId(a.id),"actual hostile purifier destruction");
     events.push({kind:"destroyDone",tick:g.currentTick,id:a.id,owner:owner.name,world:g.world.hasObjectId(a.id)});
    }
   }
  }
 }
 const pure=new Replay();Object.assign(pure,{gameOpts:r.replay.gameOpts,actionRecords:r.replay.actionRecords.map(a=>({...a}))});pure.finish(g.currentTick);
 return {v,events,rows,births:r.births,records:r.replay.actionRecords.map(a=>[a.tick,a.playerId,a.actionType,[...a.data]]),final:read(),pure:pure.serialize()};
}finally{remote.dispose();r.dispose();}
}
