import "@/setupThreeGlobal";
import {radarCheckpointScenario,type RadarScenarioMode} from "@/test/helpers/RadarCheckpointScenario";
import {Replay} from "@/network/gamestate/Replay";
let g:ReturnType<typeof radarCheckpointScenario>|undefined;
const out=document.createElement("output"),save=document.createElement("textarea");save.setAttribute("aria-label","Checkpoint");
function button(name:string,fn:()=>void){const b=document.createElement("button");b.textContent=name;b.onclick=fn;document.body.append(b);}
function begin(mode:RadarScenarioMode){g?.dispose();g=radarCheckpointScenario(mode);}
button("Begin jammer",()=>begin("jammer"));button("Begin storms",()=>begin("storms"));
button("Near",()=>g!.near());button("Far",()=>g!.far());button("Deliver decoy",()=>g!.decoy());button("Blue storm",()=>g!.stormA());button("Amber storm",()=>g!.stormB());
for(const n of [2,4,5,6,10,22,43,45,110])button("Advance to "+n,()=>{const rows=[];while(g!.game.currentTick<n){g!.step();rows.push(g!.state());}out.textContent=JSON.stringify(rows);});
button("Save",()=>{save.value=g!.snapshot();});
function restore(mode:RadarScenarioMode){
    const r=new Replay();r.unserialize(save.value);g?.dispose();g=radarCheckpointScenario(mode,r);
    g.step(r.finishedTick+5);const displaced=g.state();g.restore(r);out.textContent=JSON.stringify({displaced,restored:g.state()});
}
button("Restore jammer",()=>restore("jammer"));button("Restore storms",()=>restore("storms"));
document.body.append(out,save);
