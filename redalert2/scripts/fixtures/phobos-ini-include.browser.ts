import "@/setupThreeGlobal";
import {includedCombat} from "@/test/helpers/PhobosIncludeScenario";
import { Replay } from "@/network/gamestate/Replay";
let g:ReturnType<typeof includedCombat>|undefined;
const out=document.createElement("output");
const button=(name:string,fn:()=>void)=>{const b=document.createElement("button");b.textContent=name;b.onclick=()=>{fn();out.textContent=JSON.stringify([g!.game.currentTick,g!.hp()]);};document.body.append(b);};
for(const [name,flags,mapIncludes] of [
    ["Included rules","phobos-0.4.0.2,phobos-include",false],
    ["Included map","phobos-0.4.0.2,phobos-include",true],
    ["Edition without switch","phobos-0.4.0.2",true],
    ["Switch without edition","phobos,phobos-include",true],
] as const)button(name,()=>{g?.dispose();g=includedCombat(flags,mapIncludes);});
button("Attack depot",()=>{const initial=g!.hp();g!.shoot();for(let i=0;i<55&&g!.hp()===initial;i++)g!.step();});
button("Stop attacker",()=>{g!.stop();g!.step(4);});
const saved=document.createElement("textarea");saved.setAttribute("aria-label","Saved battle");
const err=document.createElement("span");err.id="reason";
button("Save battle",()=>{
    const snapshot=new Replay();snapshot.unserialize(g!.checkpoint());
    // Checkpoint alongside the actual recorded player order, as GameScreen does.
    snapshot.actionRecords=g!.replay.actionRecords;saved.value=snapshot.serialize();
});
for(const [name,damage] of [["Restore battle",17],["Restore with changed data",23]] as const) {
    const b=document.createElement("button");b.textContent=name;b.onclick=()=>{
        const replay=new Replay();replay.unserialize(saved.value);
        try{const next=includedCombat("phobos-0.4.0.2,phobos-include",true,replay,damage);g?.dispose();g=next;
            g.step(replay.finishedTick);out.textContent=JSON.stringify([g.game.currentTick,g.hp()]);err.textContent="";
        }catch(e){err.textContent=String(e);}
    };document.body.append(b);
}
button("Continue battle",()=>{const hp=g!.hp();g!.shoot();for(let i=0;i<120&&g!.hp()===hp;i++)g!.step();});
document.body.append(out,saved,err);
