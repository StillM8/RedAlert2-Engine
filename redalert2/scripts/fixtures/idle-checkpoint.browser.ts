import "@/setupThreeGlobal";
import { Replay } from "@/network/gamestate/Replay";
import { idleCheckpointScenario } from "@/test/helpers/IdleCheckpointScenario";

let g:ReturnType<typeof idleCheckpointScenario>|undefined;
const out=document.createElement("output"), save=document.createElement("textarea");
save.setAttribute("aria-label","Checkpoint");
function button(name:string,run:()=>void) {
    const b=document.createElement("button"); b.textContent=name; b.onclick=run; document.body.append(b);
}
button("Begin",()=>{g?.dispose();g=idleCheckpointScenario();out.textContent=JSON.stringify(g.observe());});
for(const tick of [1,4,13,14,65,145]) button("Advance to "+tick,()=>{out.textContent=JSON.stringify(g!.advance(tick));});
button("Save",()=>{save.value=g!.snapshot();out.textContent=JSON.stringify(g!.observe());});
button("Restore",()=>{
    const replay=new Replay(); replay.unserialize(save.value);
    g?.dispose(); g=idleCheckpointScenario(replay); g.advance(35);
    const displaced=g.observe(); g.restore(replay);
    out.textContent=JSON.stringify({displaced,restored:g.observe()});
});
button("Move",()=>g!.near());
document.body.append(save,out);
