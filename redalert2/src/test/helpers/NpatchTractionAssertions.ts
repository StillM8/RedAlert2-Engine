import type {tractionBattle} from "./NpatchTraction";
import type {TractionCase} from "./NpatchTractionCases";
type Result=ReturnType<typeof tractionBattle>;
const height=64;

export function verifyTractionCase(mode:TractionCase,r:Result,eq:(a:unknown,b:unknown)=>void){
    eq(r.acquired,29);eq(r.released,mode==="ordinary"?32:mode==="target-death"?35:69);
    eq(r.trace.length,r.released+8);
    const first=r.trace.find(t=>t.logical.tick===r.acquired)!.logical,last=r.trace.at(-1)!.logical;
    eq(first.trait.active,mode!=="ordinary");
    eq(first.trait.lifterId,mode==="ordinary"?null:r.source);
    eq(first.disabled,mode==="ordinary"?[false,false]:[true,true]);
    eq(first.hp,mode==="ordinary"?199:200);
    eq(first.projectiles,0);
    eq(first.hidden,mode==="hidden-source"?[true,false]:mode==="hidden-target"?[false,true]:[false,false]);
    eq(last.trait.active,false);eq(last.trait.lifterId,null);eq(last.disabled,[false,false]);
    eq(last.hp,mode==="target-death"?0:mode==="ordinary"?199:170);
    eq(last.sourceAlive,mode!=="source-death");eq(last.targetAlive,mode!=="target-death");
    eq(last.shots.filter(s=>s.source===r.source),[{tick:28,source:r.source,name:"DrawWave"}]);
    if(mode==="normal")eq(r.trace.some(t=>t.logical.trait.active&&t.logical.sourcePos[0]<first.sourcePos[0]),true);
    if(mode==="cloak"||mode==="cloak-target")eq(r.trace.some(t=>t.logical.trait.active&&t.logical.cloaked[mode==="cloak"?0:1]),true);
    if(mode==="source-death")eq(r.trace.some(t=>t.logical.trait.active&&!t.logical.sourceAlive),true);
    eq(r.trace.filter(t=>!t.visual.onCamera).length,mode==="normal"?3:0);
    const unsupported=["stock","nonmag","ordinary"].includes(mode);
    const countExpected=(s:any)=>!unsupported&&s.trait.active&&s.sourceAlive&&s.targetAlive&&!s.hidden.some(Boolean)&&!s.cloaked.some(Boolean)?1:0;
    const visible=r.trace.filter(t=>countExpected(t.logical));
    eq(r.trace.map(t=>t.visual.count),r.trace.map(t=>countExpected(t.logical)));
    const links=visible.length?1:0;
    eq(r.metrics,{created:links,geometryDisposed:links,materialDisposed:links});
    eq(visible.every(t=>{
        const s=t.logical,d=s.sourcePos.map((v,i)=>v-s.targetPos[i]);
        const want=[d[0],d[1]+height,d[2],0,height,0];
        return t.visual.endpoints.length===1&&t.visual.endpoints[0].every((v,i)=>Math.abs(v-want[i])<.002);
    }),true);
    if(mode==="normal"){
        eq(visible.some(t=>!t.visual.onCamera),true);eq(visible.some(t=>t.visual.onCamera&&t.logical.tick>r.acquired+6),true);
    }
}
