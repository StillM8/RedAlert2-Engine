import type {TractionCase} from "./NpatchTractionCases";
import type {TractionStopOptions,tractionBattle} from "./NpatchTraction";
export type TractionStopCase={name:string;mode:TractionCase;options:TractionStopOptions;immediate:boolean};
export const tractionStopCases:TractionStopCase[]=[
    {name:"actual S key after manual hold",mode:"normal",options:{route:"key",passive:true,acquisition:"manual"},immediate:true},
    {name:"actual serialized Stop after manual hold",mode:"normal",options:{route:"wire",passive:true,acquisition:"manual"},immediate:true},
    {name:"actual S key after passive hold",mode:"normal",options:{route:"key",passive:true,acquisition:"passive"},immediate:true},
    {name:"actual serialized Stop after passive hold",mode:"normal",options:{route:"wire",passive:true,acquisition:"passive"},immediate:true},
    {name:"stock passive-enabled Stop",mode:"stock",options:{route:"wire",passive:true,acquisition:"manual"},immediate:false},
    {name:"NPatch passive-disabled Stop",mode:"normal",options:{route:"key",passive:false,acquisition:"manual"},immediate:false},
    {name:"non-MagBeam locomotor Stop",mode:"nonmag",options:{route:"wire",passive:true,acquisition:"manual"},immediate:false},
    {name:"actual Move not Stop",mode:"normal",options:{route:"move",passive:true,acquisition:"manual"},immediate:false},
    {name:"actual other unit Stop",mode:"normal",options:{route:"other",passive:true,acquisition:"manual"},immediate:false},
    {name:"actual local queued Stop not immediate",mode:"normal",options:{route:"queued",passive:true,acquisition:"manual"},immediate:false},
    {name:"actual secondary-armed source Stop unqualified",mode:"normal",options:{route:"wire",passive:true,acquisition:"manual",complex:true},immediate:false},
    {name:"uninterrupted passive hold",mode:"normal",options:{route:"idle",passive:true,acquisition:"passive"},immediate:false},
];
type Result=ReturnType<typeof tractionBattle>;
export function verifyTractionStopCase(c:TractionStopCase,r:Result,eq:(a:unknown,b:unknown)=>void){
    const meta=r.stopMeta,first=r.trace.find(t=>t.logical.tick===r.acquired)!,next=r.trace.find(t=>t.logical.tick===r.acquired+1)!,
        release=r.trace.find(t=>t.logical.tick===r.released)!,last=r.trace.at(-1)!;
    eq(meta.sourcePassive,c.options.passive);eq(meta.sourcePrimary,c.mode!=="nonmag");eq(meta.warheadLocomotor,true);eq(meta.sourceSecondary,!!c.options.complex);eq(meta.localQueueFlag,c.options.route==="queued");
    eq(meta.commandBefore.trait,{version:1,active:true,holdTicks:40,lifterId:r.source});eq(meta.commandBefore.disabled,[true,true]);
    eq(meta.commandBefore.projectiles,0);eq(meta.commandBefore.hp,200);
    eq(first.logical.trait,meta.commandBefore.trait);eq(first.logical.disabled,[true,true]);eq(first.logical.hp,200);
    eq(first.logical.sourcePos[1],0);eq(first.logical.targetPos[1],0);
    eq(r.acquired,c.options.acquisition==="passive"?5:29);
    eq(meta.sourceTask,"AttackTask");
    const stop=c.options.route==="key"||c.options.route==="wire"||c.options.route==="other"||c.options.route==="queued";
    eq(meta.hasStopRecord,stop);
    eq(meta.selected===r.source,c.options.route!=="other");
    if(stop){eq(meta.wire.map((w:any)=>w.type),[8,9]);eq(meta.wire[1].bytes,[11,0]);}
    if(c.options.route==="move")eq(meta.wire[1].bytes[0],0);
    if(c.options.route==="idle")eq(meta.wire,[]);
    const visible=c.mode==="normal"&&!c.options.complex;eq(first.visual.count,visible?1:0);
    eq(last.logical.hp,170);eq(last.logical.disabled,[false,false]);eq(last.logical.trait.active,false);
    eq(last.logical.shots.filter((s:any)=>s.source===r.source),[{tick:r.acquired-1,source:r.source,name:"DrawWave"}]);
    eq(meta.movedCell,[28,23]);eq(meta.movedAt>r.released,true);
    eq(last.logical.targetPos[0]!==first.logical.targetPos[0]||last.logical.targetPos[2]!==first.logical.targetPos[2],true);
    eq(last.visual.count,0);eq(r.metrics,{created:visible?1:0,geometryDisposed:visible?1:0,materialDisposed:visible?1:0});
    eq(r.released,r.acquired+(c.immediate?1:40));
    eq(next.logical.trait.active,!c.immediate);eq(next.logical.trait.holdTicks,c.immediate?0:39);
    eq(next.logical.trait.lifterId,c.immediate?null:r.source);eq(next.logical.disabled,[!c.immediate,!c.immediate]);
    eq(next.logical.hp,c.immediate?170:200);eq(next.visual.count,visible&&!c.immediate?1:0);
    eq(release.logical.trait,{version:1,active:false,holdTicks:0,lifterId:null});
    eq(release.logical.disabled,[false,false]);eq(release.logical.hp,170);eq(release.visual.count,0);
    eq(r.trace.filter(t=>t.logical.tick>=r.released).every(t=>!t.logical.trait.active&&t.logical.hp===170&&t.visual.count===0),true);
}
