import "@/setupThreeGlobal";
import {attackCheckpoint} from "@/test/helpers/AuthoredAttackCheckpoint";
import {Replay} from "@/network/gamestate/Replay";
let run:ReturnType<typeof attackCheckpoint>|undefined;
const state=document.createElement("output"),save=document.createElement("textarea"),series=document.createElement("pre");
save.setAttribute("aria-label","Saved battle");series.id="ticks";
const button=(name:string,fn:()=>void)=>{const b=document.createElement("button");b.textContent=name;b.onclick=()=>{fn();state.textContent=JSON.stringify(run?.state());};document.body.append(b);};
button("Start battle",()=>{run?.dispose();run=attackCheckpoint();});
button("Attack depot",()=>{run!.shoot();run!.step();});
button("Save active order",()=>{save.value=run!.checkpoint();});
button("Load battle",()=>{const r=new Replay();r.unserialize(save.value);run?.dispose();run=attackCheckpoint(r);run.step(r.finishedTick);});
button("Continue without orders",()=>{const rows=[];for(let i=0;i<95;i++){run!.step();const s=run!.state();rows.push([s.tick,s.hp,s.host,s.depot,s.equipped,s.weapon.cooldownTicks,s.weapon.burstIndex,s.hash]);}series.textContent=JSON.stringify(rows);});
document.body.append(state,save,series);

const routeState=()=>{const g=run!,s=g.state(),p=g.host.position,m=g.host.moveTrait;
    return [s.tick,p.worldPosition.x,p.worldPosition.z,p.desiredSubCell,m.currentWaypoint?.tile?.rx??null,
        m.currentWaypoint?.tile?.ry??null,m.reservedPathNodes.map((n:any)=>[n.tile.rx,n.tile.ry,!!n.onBridge,g.game.map.tileOccupation.isTileOccupiedBy(n.tile,g.host)]),
        s.hp,s.host,s.depot,s.equipped,s.weapon.cooldownTicks,s.weapon.burstIndex,s.hash];};
button("Start walking battle",()=>{run?.dispose();run=attackCheckpoint(undefined,true);});
button("Walk toward depot",()=>{run!.shoot();run!.step(9);series.textContent=JSON.stringify(routeState());});
button("Load walking battle",()=>{const r=new Replay();r.unserialize(save.value);run?.dispose();run=attackCheckpoint(r,true);run.step(r.finishedTick);
    series.textContent=JSON.stringify(routeState());});
button("Continue moving without orders",()=>{const rows=[];for(let i=0;i<145;i++){run!.step();rows.push(routeState());}series.textContent=JSON.stringify(rows);});
