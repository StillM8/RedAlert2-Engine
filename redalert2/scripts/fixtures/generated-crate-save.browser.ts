import "@/setupThreeGlobal";
import { openCrateScenario } from "@/test/helpers/AresRandomCrateSkirmish";
import { captureWorldState, restoreWorldState } from "@/game/state/WorldStateSnapshot";
import { captureExtensionState, restoreExtensionState } from "@/game/state/ExtensionStateSnapshot";
import { OrderType } from "@/game/order/OrderType";

type Mode = "ordinary" | "scripted" | "expiry" | "partial-expiry";
type Scenario = ReturnType<typeof openCrateScenario>;
const copy = <T>(x:T):T => JSON.parse(JSON.stringify(x));
const snap = (s:Scenario) => copy({world:captureWorldState(s.game),extension:captureExtensionState(s.game)});
const restore = (s:Scenario,saved:ReturnType<typeof snap>) => {
    restoreWorldState(s.game,saved.world,{strict:true});
    restoreExtensionState(s.game,saved.extension,{strict:true,superWeaponWorld:s.game});
};
function tickTo(s:Scenario,t:number){while(s.game.currentTick<t)s.tick();}
function boot(mode:Mode) {
    return openCrateScenario("zero",{special:mode==="scripted",shortLife:mode==="expiry"||mode==="partial-expiry",staticOverlay:true});
}
function read(s:Scenario){
    const {game}=s;
    return {tick:game.currentTick,hash:game.getHash(),registry:game.crateGeneratorTrait.captureState(),
        bank:s.blue.credits,hp:s.collector.healthTrait.getHitPoints(),staticCount:s.crates().filter(o=>!game.crateGeneratorTrait.getGeneratedOrigin(o)).length,
        rng:game.prng.captureState()};
}
function follow(s:Scenario,mode:Mode){
    const {game}=s, traces:any[]=[];
    const tick=()=>{s.tick();traces.push([game.currentTick,game.crateGeneratorTrait.getHash(),
        game.currentTick%24===0?game.getHash():null,s.blue.credits,s.collector.healthTrait.getHitPoints()]);};
    const drops:number[]=[],credits:number[]=[];
    if(mode==="expiry"||mode==="partial-expiry"){
        let count=game.crateGeneratorTrait.captureState().crates.length;
        while(game.currentTick<180){
            tick();const next=game.crateGeneratorTrait.captureState().crates.length;
            if(next<count)drops.push(game.currentTick);count=next;
        }
    }else{
        for(const row of game.crateGeneratorTrait.captureState().crates){
            const tile=game.getObjectById(row.objectId).tile,prev=s.blue.credits,count=s.observed.length;
            s.actions.orderUnits([s.collector.id],OrderType.Move,tile.rx,tile.ry);
            for(let i=0;i<300&&s.observed.length===count;i++)tick();
            if(s.observed.length!==count+1)throw Error("Expected exactly one actual crate pickup");
            credits.push(s.blue.credits-prev);
            for(let i=0;i<90&&s.collector.unitOrderTrait.hasTasks();i++)tick();
            for(let i=0;i<3;i++)tick();
        }
    }
    return {traces,drops,credits,events:s.observed,final:read(s)};
}
let scenario:Scenario|undefined,mode:Mode="ordinary";
const select=document.createElement("select");select.setAttribute("aria-label","Scenario");
for(const value of ["ordinary","scripted","expiry","partial-expiry"]){
    const option=document.createElement("option");option.value=option.textContent=value;select.append(option);
}
const saved=document.createElement("textarea");saved.setAttribute("aria-label","Checkpoint");
const output=document.createElement("output");
function show(x:unknown){output.textContent=JSON.stringify(x);}
function button(name:string,fn:()=>void){const node=document.createElement("button");node.textContent=name;node.onclick=fn;document.body.append(node);}
document.body.append(select);
button("Begin",()=>{scenario?.dispose();mode=select.value as Mode;scenario=boot(mode);
    tickTo(scenario,mode==="partial-expiry"?117:19);show(read(scenario));});
button("Save",()=>{saved.value=JSON.stringify({mode,snapshot:snap(scenario!)});});
button("Continue",()=>show(follow(scenario!,mode)));
button("Restore",()=>{
    scenario?.dispose();const data=JSON.parse(saved.value);mode=data.mode;
    // Freshly initialize actual game/rules/trigger schedule. The only input
    // prior to the checkpoint is the elapsed turn count, no object injection.
    scenario=boot(mode);tickTo(scenario,data.snapshot.world.tick+(mode==="partial-expiry"?3:4));
    const displaced=read(scenario);restore(scenario,data.snapshot);const restored=read(scenario);
    restore(scenario,data.snapshot);show({displaced,restored,repeat:read(scenario)});
});
button("Corrupt geometry",()=>{
    const valid=snap(scenario!),bad=copy(valid);
    const obj=bad.world.objects.find(o=>!!o.core.generatedCrateOrigin)!;
    obj.position!.tileOffset=[190,230];bad.world.players[0].credits+=77;
    const before=read(scenario!);let error="";
    try{restoreWorldState(scenario!.game,bad.world,{strict:true});}catch(e){error=String(e);}
    show({error,before,after:read(scenario!),unchanged:JSON.stringify(snap(scenario!))===JSON.stringify(valid)});
});
document.body.append(output,saved);
