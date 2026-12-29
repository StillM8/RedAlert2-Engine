import type {aiIronCurtainDefense} from "./NpatchAiIronCurtainDefense";
import type {DefenseCase} from "./NpatchAiIronCurtainDefenseCases";
type Result=ReturnType<typeof aiIronCurtainDefense>;
export function verifyAiIronCurtainDefense(c:DefenseCase,r:Result,eq:(a:unknown,b:unknown)=>void){
    const {attacker,alternate,defender}=r.ids,at=(t:number)=>r.trace[t-1];
    const launches=r.events.filter(e=>e.kind==="activate"),fires=r.events.filter(e=>e.kind==="fire"&&e.source===defender),
        impacts=r.events.filter(e=>e.kind==="impact"&&e.source===defender),
        incoming=r.events.filter(e=>e.kind==="fire"&&e.source===attacker),
        kills=r.events.filter(e=>e.kind==="destroy");
    eq(r.ids,{attacker:5,alternate:c.alternate?6:null,defender:4});
    eq(r.owners,{attacker:"Blue",defender:"@@AI1@@",ai:true,human:true});
    eq(r.trace.length,c.retreat?210:90);
    eq(r.trace.map(p=>p.tick),Array.from({length:r.trace.length},(_,i)=>i+1));
    eq(r.first.hp,[700,c.alternate?(c.retreat?(c.lastingAlternate?4000:1200):440):null,12000]);
    eq(r.first.target,null);eq(r.first.tasks,[]);
    eq(r.trace.every(p=>p.spawned[2]),true);
    eq(r.trace.every(p=>p.cells[2][0]===25&&p.cells[2][1]===24),true);
    eq(launches,c.protect?[{kind:"activate",tick:c.retreat?2:0,name:"IRON",cell:[21,24]}]:[]);
    eq(r.trace.filter(p=>p.active).map(p=>p.tick),c.protect?Array.from({length:c.retreat?150:35},(_,i)=>(c.retreat?3:1)+i):[]);
    if(c.protect){
        const start=c.retreat?3:1,last=c.retreat?152:35;
        eq(at(start).protection,{version:1,remainingFrames:c.retreat?150:35,initialFrames:c.retreat?150:35,
            activeSince:c.retreat?2:0,source:"iron-curtain"});
        eq(at(last).protection.remainingFrames,1);eq(at(last+1).protection.remainingFrames,0);
    }
    // The player issues attack orders; the actual AI unit receives incoming
    // fire and independently creates its own AttackTask. No target injection.
    eq(incoming[0],{kind:"fire",tick:1,source:attacker,target:defender,weapon:"CHALLENGE",protected:!!c.protect&&!c.retreat});
    eq(at(2).hp[2],c.alternate&&!c.retreat?11970:11985);
    eq(fires[0],{kind:"fire",tick:c.retaliateOnly?3:1,source:defender,target:attacker,weapon:"GUARDHIT",protected:!!c.protect&&!c.retreat});
    eq(impacts[0],{kind:"impact",tick:c.retaliateOnly?3:1,source:defender,cell:[21,24],protected:!!c.protect&&!c.retreat});
    eq(at(c.retaliateOnly?4:2).tasks,["AttackTask"]);
    eq(at(c.retaliateOnly?4:2).target,attacker);
    if(c.retaliateOnly){
        eq(at(2).retaliate,attacker);eq(at(2).target,null);
        eq(at(4).retaliate,null);
    }
    if(!c.retreat){
        // B41 control: the stationary AI is still eligible to attack the
        // target while protected; continued acquisition is not reacquisition.
        eq(r.actionWitness,[...(c.protect?[{kind:"activate",tick:0}]:[]),{kind:"attack",tick:1,id:attacker},
            ...(c.alternate?[{kind:"attack",tick:1,id:alternate}]:[])]);
        if(c.protect){
            eq(r.trace.slice(0,35).every(p=>p.hp[0]===700),true);
            eq(at(35).target,attacker);eq(at(36).target,attacker);
            eq(fires.filter(e=>e.protected).length>0,true);
            eq(impacts.filter(e=>e.protected).length>0,true);
            eq(at(c.retaliateOnly?36:39).hp[0],660);
            eq(r.end.hp,[c.retaliateOnly?140:180,c.alternate?440:null,c.alternate?11760:11880]);
            eq(r.end.target,attacker);eq(kills,[]);
        }else{
            eq(at(c.retaliateOnly?4:2).hp[0],660);
            eq(kills,[{kind:"destroy",tick:c.retaliateOnly?71:70,source:attacker,killer:defender}]);
            eq(r.end.hp,[0,c.alternate?280:null,c.alternate?11790:11910]);
            eq(r.end.target,c.alternate?alternate:null);
            if(c.alternate){
                eq(at(72).target,null);eq(at(73).target,alternate);
            }
        }
        return;
    }
    eq(r.actionWitness,[{kind:"attack",tick:1,id:attacker},
        ...(c.protect?[{kind:"activate",tick:2}]:[]),
        {kind:"retreat",tick:2,id:attacker,cell:[17,24]},
        {kind:"attack",tick:2,id:alternate},{kind:"attack",tick:c.protect?49:52,id:attacker}]);
    // The original target was actually acquired and damaged before its
    // legitimate withdrawal; the old attack ends and a different real
    // eligible opponent is subsequently acquired, never a set target.
    eq(at(2).hp[0],660);eq(at(40).target,attacker);
    eq(at(41).target,null);eq(at(41).tasks,[]);
    eq(at(42).target,alternate);eq(at(42).tasks,["AttackTask"]);
    eq(at(42).hp[1],(c.lastingAlternate?4000:1200)-40);
    eq(at(c.protect?49:52).cells[0],[17,24]);
    // The original unit has physically returned into range and has fired
    // again BEFORE the timer expires, while the AI is attacking the alternate.
    eq(incoming.filter(e=>e.tick>100&&e.tick<153).map(e=>[e.tick,e.target,e.protected]),
        c.protect?[[129,defender,true],[141,defender,true]]:[[145,defender,false]]);
    eq(at(152).cells[0],[19,24]);eq(at(153).cells[0],[19,24]);
    eq(at(152).target,alternate);eq(at(153).target,alternate);
    eq(r.trace.slice(41,158).every(p=>p.target===alternate),true);
    eq(at(153).hp[0],c.protect?660:300);
    if(c.protect){
        eq(r.trace.slice(1,158).every(p=>p.hp[0]===660),true);
        eq(impacts.some(e=>e.protected&&e.cell[0]===24&&e.cell[1]===24),true);
    }
    if(c.lastingAlternate){
        // Expiry alone must not force an unrelated, valid ongoing target
        // to be abandoned. The returned former target is alive and in range.
        eq(kills,[]);eq(r.trace.slice(41).every(p=>p.target===alternate),true);
        eq(r.end.hp,[660,2320,11610]);eq(r.end.target,alternate);
        eq(fires.filter(e=>e.target===attacker).every(e=>e.tick<41),true);
        return;
    }
    eq(kills,[{kind:"destroy",tick:158,source:alternate,killer:defender},
        ...(!c.protect?[{kind:"destroy",tick:190,source:attacker,killer:defender}]:[])]);
    eq(at(159).hp[1],0);eq(at(160).target,null);eq(at(160).tasks,[]);
    eq(at(161).target,attacker);eq(at(161).tasks,["AttackTask"]);eq(at(161).active,false);
    eq(fires.find(e=>e.tick>158),{kind:"fire",tick:162,source:defender,target:attacker,weapon:"GUARDHIT",protected:false});
    eq(impacts.find(e=>e.tick>158),{kind:"impact",tick:162,source:defender,cell:[19,24],protected:false});
    eq(at(162).hp[0],c.protect?660:300);eq(at(163).hp[0],c.protect?620:260);
    eq(r.end.hp,[c.protect?180:0,0,c.protect?11670:11715]);
    eq(r.end.target,c.protect?attacker:null);
}
