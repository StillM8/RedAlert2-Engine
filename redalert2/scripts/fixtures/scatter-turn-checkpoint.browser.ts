import "@/setupThreeGlobal";
import {scatterTurnCheckpointScenario} from "@/test/helpers/ScatterTurnCheckpointScenario";
import {Replay} from "@/network/gamestate/Replay";
let game:ReturnType<typeof scatterTurnCheckpointScenario>|undefined;
const out=document.createElement("output"),save=document.createElement("textarea");
save.setAttribute("aria-label","Checkpoint");
function button(name:string,fn:()=>void){const b=document.createElement("button");b.textContent=name;b.onclick=fn;document.body.append(b);}
button("Begin",()=>{game?.dispose();game=scatterTurnCheckpointScenario();});
button("Scatter",()=>game!.scatter());
button("Save",()=>{save.value=game!.snapshot();});
button("Restore",()=>{
    const r=new Replay();r.unserialize(save.value);game?.dispose();
    game=scatterTurnCheckpointScenario(r);game.step(125);const displaced=game.read();
    game.restore(r);const restored=game.read();
    game.restore(r);out.textContent=JSON.stringify({displaced,restored,repeat:game.read()});
});
for(const tick of [65,66,69,71,125,195])button("Advance to "+tick,()=>{out.textContent=JSON.stringify(game!.advance(tick));});
document.body.append(out,save);
