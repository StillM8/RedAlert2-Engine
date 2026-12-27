import type {DerrickCase,neutralDerrickBattle} from "./NpatchNeutralDerrick";

export function summarizeDerrick(r:ReturnType<typeof neutralDerrickBattle>){
    const phase=(p:typeof r.initial|undefined)=>{
        if(!p)return null;
        const sorted=(x:number[])=>[...new Set(x)].sort((a,b)=>a-b);
        const pump=p.samples.map(s=>s[0]),lamp=p.samples.map(s=>s[1]);
        return {state:p.state,pump:sorted(pump.map(s=>s.frame)),
            pumpVisible:[...new Set(pump.map(s=>s.drawn))],lamp:sorted(lamp.map(s=>s.frame)),
            lampVisible:[...new Set(lamp.map(s=>s.drawn))],
            art:[...new Set(pump.map(s=>s.art))],
            framesDrawn:p.samples.every(s=>s.every(x=>x.meshes>0&&x.renderFrame===x.frame))};
    };
    return {initial:phase(r.initial)!,damaged:phase(r.damaged)!,captured:phase(r.captured)};
}
export function expectedDerrickPresentation(mode:DerrickCase){
    const hidden=mode==="powered-art",held=mode==="neutral"||hidden;
    const frames=[1,2,3,4,5], lamp=[0,1,2,3,4,5];
    const phase=(pump:number[],visible:boolean,art:string)=>({pump,pumpVisible:[visible],lamp,lampVisible:[true],art:[art],framesDrawn:true});
    return {initial:phase([0],!hidden,"PUMP"),damaged:phase(held?[1]:frames,!hidden,"PUMPD"),
        captured:mode==="owned"?null:phase(frames,true,"PUMPD")};
}
