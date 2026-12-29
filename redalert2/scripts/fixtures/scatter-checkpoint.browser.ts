import "@/setupThreeGlobal";
import {scatterCheckpointScenario,type ScatterCheckpointKind} from "@/test/helpers/ScatterCheckpointScenario";
import {Replay} from "@/network/gamestate/Replay";
let game:ReturnType<typeof scatterCheckpointScenario>|undefined;
const out=document.createElement("output"),save=document.createElement("textarea");
save.setAttribute("aria-label","Checkpoint");
function button(name:string,fn:()=>void){const b=document.createElement("button");b.textContent=name;b.onclick=fn;document.body.append(b);}
for(const kind of ["drive","foot"] as ScatterCheckpointKind[]){
    button("Begin "+kind,()=>{game?.dispose();game=scatterCheckpointScenario(kind);});
    button("Restore "+kind,()=>{
        const r=new Replay();r.unserialize(save.value);game?.dispose();
        game=scatterCheckpointScenario(kind,r);
        game.step(r.finishedTick+50);const displaced=game.read();
        game.restore(r);const restored=game.read();
        game.restore(r);out.textContent=JSON.stringify({displaced,restored,repeat:game.read()});
    });
}
button("Scatter",()=>game!.scatter());
button("Save",()=>{save.value=game!.snapshot();});
for(const tick of [5,65,125])button("Advance to "+tick,()=>{out.textContent=JSON.stringify(game!.advance(tick));});
document.body.append(out,save);
