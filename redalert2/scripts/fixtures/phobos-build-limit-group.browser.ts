import {buildLimitGroupBattle,type GroupConfig} from "../../src/test/helpers/PhobosBuildLimitGroup";
import {ObjectType} from "../../src/engine/type/ObjectType";
import {QueueType} from "../../src/game/player/production/ProductionQueue";
import {Replay} from "../../src/network/gamestate/Replay";
type Battle=ReturnType<typeof buildLimitGroupBattle>;
let battle:Battle|undefined,cfg:GroupConfig={},worlds=0;
const saves=new Map<string,{data:Uint8Array;cfg:GroupConfig}>();
const live=()=>{if(!battle)throw Error("No authored group world");return battle;};
const close=()=>{battle?.dispose();battle=undefined;};
const mount=(config:GroupConfig={},replay?:Replay)=>{close();cfg=config;battle=buildLimitGroupBattle(cfg,replay);worlds++;if(replay)battle.step(replay.finishedTick);else battle.step(5);return battle.read();};
const button=(name:string,fn:()=>void)=>{const el=document.createElement("button");el.textContent=name;el.addEventListener("click",fn);document.body.append(el);};
button("Buy scout",()=>{live().buy("SCOUT");});
button("Buy truck",()=>{live().buy("TRUCK");});
button("Buy other",()=>{live().buy("OTHER");});
button("Queue scout",()=>live().orderBuy("SCOUT",1));
button("Queue scout x3",()=>live().orderBuy("SCOUT",3));
button("Queue truck",()=>live().orderBuy("TRUCK",1));
button("Queue other",()=>live().orderBuy("OTHER",1));
button("Queue next scout x9",()=>live().orderNext("SCOUT",9));
button("Queue next truck",()=>live().orderNext("TRUCK",2));
button("Capture truck",()=>{live().capture();});
button("Destroy first scout",()=>{live().destroyFirstScout();});
button("Destroy captured truck",()=>{live().destroyCaptured();});
button("Open factory exit",()=>{live().openExit();});
button("Park first truck",()=>{const b=live(),u=b.awaitNew("TRUCK",[]);b.park(u);});
button("Pause vehicles",()=>live().actions.pauseProduction(QueueType.Vehicles));
button("Resume vehicles",()=>live().actions.resumeProduction(QueueType.Vehicles));
button("Cancel scout",()=>live().actions.unqueueFromProduction(QueueType.Vehicles,ObjectType.Vehicle,"SCOUT",1));
Object.assign(window,{
    mountBuildLimitGroup:mount,
    closeBuildLimitGroup:close,
    buildLimitGroupRead:()=>live().read(),
    buildLimitGroupStep:(n:number)=>{live().step(n);return live().read();},
    buildLimitGroupWait:(name:string,num:number)=>{const b=live();b.wait(()=>b.owned(name as any).length===num&&b.queue.currentSize===0&&!b.factory.factoryTrait.deliveringUnit,2000);return b.read();},
    buildLimitGroupAwaitReady:()=>{const b=live();b.wait(()=>b.read().queue==="Ready"&&b.read().items[0]?.name==="SCOUT"&&b.read().delivery.id!==null,500);return b.read();},
    buildLimitGroupAwaitMaterialized:()=>{const b=live();b.wait(()=>b.read().delivery.id!==null&&b.read().queue==="Idle",500);return b.read();},
    buildLimitGroupAwaitExit:()=>{const b=live();b.wait(()=>!b.factory.factoryTrait.deliveringUnit,1000);return b.read();},
    buildLimitGroupAwaitScout:()=>{const b=live();b.wait(()=>b.owned("SCOUT").length===1,1000);return b.read();},
    buildLimitGroupTrace:(n:number)=>{const b=live(),hashes:number[]=[];for(let i=0;i<n;i++){b.step();hashes.push(b.game.getHash());}return hashes;},
    buildLimitGroupState:()=>live().state(),
    buildLimitGroupSave:(name:string)=>{saves.set(name,{data:live().snap(),cfg:{...cfg}});},
    buildLimitGroupLoad:(name:string)=>{const saved=saves.get(name);if(!saved)throw Error("Missing local authored save");const r=new Replay();r.unserialize(saved.data);return mount(saved.cfg,r);},
    buildLimitGroupWorlds:()=>worlds,
});
