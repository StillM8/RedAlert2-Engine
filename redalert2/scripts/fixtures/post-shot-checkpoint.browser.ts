import "@/setupThreeGlobal";
import {postShotSkirmish} from "@/test/helpers/PostShotCheckpointSkirmish";
let session:ReturnType<typeof postShotSkirmish>;
const output=document.createElement("output"),save=document.createElement("textarea");
save.setAttribute("aria-label","Checkpoint");
function button(name:string,fn:()=>unknown){
    const b=document.createElement("button");b.textContent=name;
    b.onclick=()=>{output.textContent=JSON.stringify(fn());};document.body.append(b);
}
const state=()=>{const unit=session.units[0],dead=unit.attackTrait.currentTarget?.obj;
    return {tick:session.game.currentTick,hash:session.game.getHash(),rank:unit.veteranTrait.captureState(),
        target:dead?.id??null,live:dead?session.game.world.hasObjectId(dead.id):null,
        equipped:unit.unitOrderTrait.getCurrentTask()?.getWeapon?.()===unit.primaryWeapon};};
for(const promote of [false,true])button(promote?"Promotion":"No promotion",()=>{
    session=postShotSkirmish(promote);return state();});
for(const i of [0,1])button("First kill by "+i,()=>{session.kill(i,0);return state();});
button("Save",()=>{save.value=JSON.stringify(session.snapshot());return state();});
button("Restore",()=>{session.restore(JSON.parse(save.value));return state();});
button("Continue",()=>{session.kill(0,1);const trace=[state()];for(let i=0;i<35;i++){
    session.step();trace.push(state());}return trace;});
document.body.append(save,output);
