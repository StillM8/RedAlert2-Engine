import "@/setupThreeGlobal";
import {Replay} from "@/network/gamestate/Replay";
import {shroudCheckpointScenario} from "@/test/helpers/ShroudCheckpointScenario";
let game: ReturnType<typeof shroudCheckpointScenario>;
const out=document.createElement("output"), saved=document.createElement("textarea");
saved.setAttribute("aria-label","Checkpoint");
const cmd=(text:string,action:()=>unknown)=>{
    const b=document.createElement("button");b.textContent=text;b.onclick=()=>{out.textContent=JSON.stringify(action());};document.body.append(b);
};
cmd("Begin",()=>{game=shroudCheckpointScenario(); return game.state();});
cmd("Scout",()=>{game.scout();return game.state();});
for(const tick of [5,20,190])cmd("Advance to "+tick,()=>game.advance(tick));
cmd("Save",()=>{saved.value=game.snapshot();return game.state();});
cmd("Restore",()=>{
    const r=new Replay();r.unserialize(saved.value);game=shroudCheckpointScenario(r);game.advance(190);
    const displaced=game.state(),previous=game.game.mapShroudTrait.getPlayerShroud(game.blue);
    let full=false;previous.onChange.subscribe((e:any)=>{if(e.type==="full")full=true;});
    game.restore(r);
    return {displaced, restored:game.state(), liveView:previous===game.game.mapShroudTrait.getPlayerShroud(game.blue), full};
});
document.body.append(saved,out);
