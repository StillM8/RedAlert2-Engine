import type {aiTractionRangeBattle} from "./NpatchAiTractionRange";
import type {AiTractionRangeCase} from "./NpatchAiTractionRangeCases";
type Result=ReturnType<typeof aiTractionRangeBattle>;
export function verifyAiTractionRange(c:AiTractionRangeCase,r:Result,eq:(a:unknown,b:unknown)=>void){
    const {lifter,target}=r.ids,bot="@@AI1@@",at=(t:number)=>r.trace[t-1];
    const repeatHold=!c.outOnly&&!c.passiveOff&&!c.ordinary&&!c.refresh&&!c.guard;
    const finish=repeatHold?376:c.guard?220:200;
    const shots=c.outOnly||c.passiveOff?[]:c.ordinary?[52]:c.guard?[41,157]:
        c.refresh?[52,73,93,113,133,153,173,193]:[52,272];
    const timer=(n:number)=>({version:1,active:n>0,holdTicks:n,lifterId:n>0?lifter:null});
    const remaining=(tick:number)=>{
        const last=shots.filter(t=>t<tick).at(-1);
        return c.ordinary||last===undefined?0:Math.max(0,40-(tick-last-1));
    };
    const hp=(tick:number)=>{
        if(c.ordinary)return tick>=53?199:200;
        if(c.guard)return 200-(tick>=82?30:0)-(tick>=198?30:0);
        if(repeatHold)return 200-(tick>=93?30:0)-(tick>=313?30:0);
        return 200;
    };
    eq(r.case,c.name);eq(r.ids,{lifter:3,target:4});
    eq(r.meta,{adapter:true,ai:true,human:true,sourceOwner:bot,targetOwner:"Blue",range:4,rof:c.refresh?20:90,
        mag:!c.nonmag,locomotor:!c.ordinary,defaultGuard:!!c.guard,passive:!c.passiveOff});
    eq(r.trace.length,finish);eq(r.trace.map(p=>p.tick),Array.from({length:finish},(_,i)=>i+1));
    eq(r.trace.every(p=>p.spawned.every(Boolean)&&p.sourceHp===300&&p.targetOwner==="Blue"&&p.sourceOwner===bot&&
        p.sourcePosition[1]===0&&p.targetPosition[1]===0),true);
    eq(r.trace.map(p=>p.credits),Array.from({length:finish},()=>[1000,1000]));
    eq(r.trace.map(p=>p.hp),r.trace.map(p=>hp(p.tick)));
    eq(r.trace.map(p=>p.hold),r.trace.map(p=>timer(remaining(p.tick))));
    eq(r.trace.map(p=>p.disabled),r.trace.map(p=>[remaining(p.tick)>0,remaining(p.tick)>0]));
    eq(r.trace.every(p=>!p.hold.active||p.inRange),true);
    const command=(tick:number,x:number,disabled=false)=>({tick,owner:"Blue",id:target,cell:[x,22],disabled});
    eq(r.commands,c.outOnly?[]:c.guard?[command(82,31)]:c.passiveOff?[command(12,23)]:c.ordinary?[command(12,23),command(53,27)]:
        c.refresh?[command(12,23),command(53,27,true)]:[command(12,23),command(93,27),command(231,23),command(313,27)]);
    const eventList:any[]=shots.map((tick,i)=>({kind:"fire",tick,source:lifter,owner:bot,target,weapon:"DRAWWAVE",inRange:true,
        sourceCell:c.guard?[i?27:23,22]:[20,22],targetCell:c.guard?[i?31:27,22]:[c.refresh&&i?23:24,22],
        hold:timer(c.refresh&&i?(i===1?20:21):0),hp:c.guard||repeatHold?i?170:200:200}));
    if(c.ordinary)eventList.push({kind:"impact",tick:52,source:lifter,owner:bot,warhead:"HOLDWH",cell:[24,22],hp:199});
    eq(r.events,eventList);
    const emissions=shots.flatMap((tick,i)=>[{kind:"spawn",id:7+i,tick,source:lifter,target,weapon:"DRAWWAVE",inRange:true},
        {kind:"unspawn",id:7+i,tick}]);
    eq(r.emissions,emissions);
    eq(r.trace.every(p=>p.emissions.every((e:any)=>e.kind!=="spawn"||e.inRange===true)),true);
    const phase=(name:string)=>r.phases.find(p=>p.name===name);
    const read=(p:any)=>({tick:p.tick,hp:p.hp,source:p.sourceCell,target:p.targetCell,inRange:p.inRange,
        active:p.hold.active,selected:p.sourceTarget});
    const phaseValue=(tick:number,hp:number,source:number,targetX:number,inRange:boolean,active:boolean,selected:number|null)=>
        ({tick,hp,source:[source,22],target:[targetX,22],inRange,active,selected});
    eq(read(phase("start")),phaseValue(0,200,20,27,false,false,null));
    eq(read(phase("outside")),phaseValue(12,200,20,27,false,false,c.guard?target:null));
    if(c.outOnly||c.passiveOff){
        eq(r.trace.every(p=>p.sourceTarget===null&&p.sourceTask===null&&p.events.length===0&&p.emissions.length===0),true);
        eq(r.trace.every(p=>p.sourceCell[0]===20&&p.sourceCell[1]===22),true);
        if(c.outOnly)eq(r.trace.every(p=>!p.inRange),true);
        else eq(read(phase("inside")),phaseValue(55,200,20,23,true,false,null));
        eq(read(phase("settled")),phaseValue(200,200,20,c.outOnly?27:23,!c.outOnly,false,null));
        return;
    }
    if(c.guard){
        const first=at(1).sourceTask;
        eq(first.type,"attack");eq(first.target,{object:target,cell:[27,22],mode:0});
        eq(first.options,{passive:true,holdGround:false,disallowTurning:false,leashTiles:50});
        eq(first.children[0].type,"move-in-weapon-range");eq(first.children[0].rangeTarget,{object:target});
        eq(r.trace.slice(0,41).every(p=>!p.inRange&&p.sourceTarget===target&&p.events.length===0&&p.emissions.length===0),true);
        eq(read(phase("first-hold")),phaseValue(42,200,23,27,true,true,target));
        eq(read(phase("release")),phaseValue(82,170,23,27,true,false,target));
        // A selected target really escapes weapon range; the existing
        // guard task can follow, but no fresh emission/hold occurs until
        // the actual engine range predicate becomes true at tick 157.
        eq(r.trace.slice(82,157).every(p=>!p.inRange&&p.sourceTarget===target&&!p.hold.active&&
            p.events.length===1&&p.emissions.length===2),true);
        eq([at(118).targetCell,at(131).sourceCell],[[31,22],[27,22]]);
        eq(at(158).hold,timer(40));eq(at(158).inRange,true);eq(at(198).hold,timer(0));
        eq(read(phase("settled")),phaseValue(220,140,27,31,true,false,target));
        return;
    }
    eq(r.trace.slice(0,51).every(p=>!p.inRange&&p.sourceTarget===null&&p.events.length===0&&p.emissions.length===0),true);
    eq(at(49).targetCell,[24,22]);eq(at(49).inRange,false);eq(at(52).inRange,true);
    eq(at(53).sourceTask.type,"attack");eq(at(53).sourceTask.options,{passive:true,holdGround:true,disallowTurning:false});
    eq(at(53).sourceTarget,target);
    eq(r.trace.every(p=>p.sourceCell[0]===20&&p.sourceCell[1]===22),true);
    if(c.ordinary){
        eq(read(phase("ordinary-impact")),phaseValue(53,199,20,24,true,false,target));
        eq(read(phase("outside-again")),phaseValue(117,199,20,27,false,false,null));
        eq(read(phase("settled")),phaseValue(200,199,20,27,false,false,null));
        return;
    }
    eq(read(phase("first-hold")),phaseValue(53,200,20,24,true,true,target));
    if(c.refresh){
        eq(read(phase("refresh-held")),phaseValue(138,200,20,23,true,true,target));
        eq(read(phase("settled")),phaseValue(200,200,20,23,true,true,target));
        // The attempted retreat while disabled is not an actual exit:
        // the original in-flight movement completes to cell 23 and the
        // hold/refresh remains eligible; no instant release is inferred.
        eq(r.trace.slice(52).every(p=>p.inRange&&p.hold.active&&p.sourceTarget===target),true);
        eq(at(55).targetCell,[23,22]);eq(r.trace.slice(54).every(p=>p.targetCell[0]===23&&p.targetCell[1]===22),true);
        return;
    }
    eq(read(phase("release")),phaseValue(93,170,20,23,true,false,target));
    eq(at(119).inRange,false);eq(at(119).sourceTarget,target);eq(at(120).sourceTarget,null);
    eq(read(phase("outside-again")),phaseValue(136,170,20,27,false,false,null));
    eq(read(phase("outside-settled")),phaseValue(231,170,20,27,false,false,null));
    eq(at(231).cooldown,0);
    eq(r.trace.slice(119,270).every(p=>!p.inRange&&p.sourceTarget===null&&!p.hold.active&&
        p.events.length===1&&p.emissions.length===2),true);
    eq(read(phase("reentered")),phaseValue(273,170,20,24,true,true,target));
    eq(read(phase("second-release")),phaseValue(313,140,20,23,true,false,target));
    eq(at(339).inRange,false);eq(at(339).sourceTarget,target);eq(at(340).sourceTarget,null);
    eq(read(phase("settled")),phaseValue(376,140,20,27,false,false,null));
}
