import "@/setupThreeGlobal";
import {attackCheckpoint} from "@/test/helpers/AuthoredAttackCheckpoint";
import {Replay} from "@/network/gamestate/Replay";
let g:ReturnType<typeof attackCheckpoint>|undefined;
const output=document.createElement("output"),save=document.createElement("textarea");
save.setAttribute("aria-label","Checkpoint");
function sample(){
    const a=g!.host,p=a.position,t=a.unitOrderTrait.getTasks()[0],c=t?.children[0],w=a.secondaryWeapon.captureState();
    return {tick:g!.game.currentTick,id:a.id,depot:g!.depot.id,hp:g!.depot.healthTrait.getHitPoints(),x:p.worldPosition.x,z:p.worldPosition.z,
        cell:[a.tile.rx,a.tile.ry],type:t?.getDeterministicState().type??null,goal:t?.getDeterministicState().targetTile??null,
        acquired:c?.target?.obj?.id??null,slot:c?c.getWeapon()===a.secondaryWeapon:null,cooldown:w.cooldownTicks,burst:w.burstIndex,hash:g!.game.getHash()};
}
function button(name:string,fn:()=>void){const b=document.createElement("button");b.textContent=name;b.onclick=fn;document.body.append(b);}
button("Send attack-move to cell",()=>{g?.dispose();g=attackCheckpoint(undefined,"patrol");g.patrol();});
for(const n of [9,136,288])button("Advance to "+n,()=>{if(!g)throw Error("No match");
    const rows=[];while(g.game.currentTick<n){g.step();rows.push(sample());}output.textContent=JSON.stringify(rows);});
button("Save match",()=>{save.value=g!.checkpoint();});
button("Load match",()=>{const r=new Replay();r.unserialize(save.value);g?.dispose();g=attackCheckpoint(r,"patrol");g.step(r.finishedTick);output.textContent=JSON.stringify([sample()]);});
document.body.append(output,save);
