import type {aiAlliedRepairBattle} from "./NpatchAiAlliedRepair";
import type {AiAlliedRepairCase} from "./NpatchAiAlliedRepairCases";
type Result=ReturnType<typeof aiAlliedRepairBattle>;
export function verifyAiAlliedRepair(c:AiAlliedRepairCase,r:Result,eq:(a:unknown,b:unknown)=>void){
    const {repairer,target,gun}=r.ids,bot="@@AI1@@",shooter=c.hostile?"Blue":"Amber";
    const targetOwner=c.hostile?"Amber":c.selfOwned?bot:"Blue",targetCell=[c.near?21:25,22],guardCell=[20,22],repairCell=c.near?[20,22]:[23,22];
    // The low-threat residual merely records today's ordinary eligibility
    // boundary, not a native requirement for denying such units repair.
    const heals=!c.healthy&&!c.hostile&&!c.missing&&!c.passiveOff&&!c.lowThreat&&(!c.idle||c.near);
    const hitTick=c.near?17:16,stopTick=hitTick+1,healTicks=c.near?[18,27,35]:[59,67,75];
    const at=(t:number)=>r.trace[t-1];
    eq(r.case,c.name);eq(r.ids,{repairer:4,target:5,gun:6});
    eq(r.meta,{adapter:true,isAi:true,targetAi:!!c.selfOwned,local:"Blue",repairNation:"Ochre",
        targetNation:c.hostile||c.selfOwned?"Ochre":"Indigo",allied:!c.hostile&&!c.selfOwned,friendly:!c.hostile,
        teamRelations:[true,false],passive:!c.passiveOff,defaultGuard:!c.idle,guardRange:6,
        weapon:c.missing?null:"MEND",damage:c.missing?null:-25,range:c.missing?null:2,threat:c.lowThreat?0:20});
    eq(r.trace.length,220);eq(r.trace.map(p=>p.tick),Array.from({length:220},(_,i)=>i+1));
    eq(r.trace.every(p=>p.repairHp===200&&p.targetOwner===targetOwner&&p.repairOwner===bot&&
        p.spawned.every(Boolean)&&p.memberships.every(Boolean)&&p.targetTask===null),true);
    eq(r.trace.map(p=>p.targetCell),Array.from({length:220},()=>targetCell));
    eq(r.trace.map(p=>p.credits),Array.from({length:220},()=>[1000,1000,1000]));
    eq(r.phases.map(p=>[p.name,p.tick,p.hp,p.repairCell,p.repairTarget]),[
        ["start",0,100,guardCell,null],["healthy-before",8,100,guardCell,null],
        ...(!c.healthy?[["wounded",stopTick+1,heals&&c.near?65:40,guardCell,heals&&c.near?target:null]]:[]),
        ["settled",220,c.healthy||heals?100:40,guardCell,null],
    ]);
    eq(r.commands,c.healthy?[]:[
        {kind:"attack",tick:8,owner:shooter,source:gun,target},{kind:"stop",tick:stopTick,owner:shooter,source:gun},
    ]);
    const events:any[]=c.healthy?[]:[
        {kind:"fire",tick:hitTick,source:gun,owner:shooter,target,weapon:"MARKER",hp:100,cell:[28,20]},
        {kind:"impact",tick:hitTick,source:gun,owner:shooter,warhead:"MARKWH",hp:40,cell:targetCell},
    ];
    if(heals)for(let i=0;i<3;i++){
        events.push({kind:"fire",tick:healTicks[i],source:repairer,owner:bot,target,weapon:"MEND",hp:[40,65,90][i],cell:repairCell},
            {kind:"impact",tick:healTicks[i],source:repairer,owner:bot,warhead:"MENDWH",hp:[65,90,100][i],cell:targetCell});
    }
    eq(r.events,events);
    const hpChanges=r.trace.filter((p,i)=>i>0&&p.hp!==r.trace[i-1].hp).map(p=>[p.tick,p.hp]);
    eq(hpChanges,[...(!c.healthy?[[hitTick+1,40]]:[]),...(heals?healTicks.map((t,i)=>[t+1,[65,90,100][i]]):[])]);
    eq(r.trace.slice(0,hitTick).every(p=>p.repairTarget===null&&p.repairTask===null&&p.hp===100),true);
    if(!heals){
        eq(r.trace.every(p=>p.repairTarget===null&&p.repairTask===null&&p.guardCell===null),true);
        eq(r.trace.map(p=>p.repairCell),Array.from({length:220},()=>guardCell));
        eq(r.trace.map(p=>p.position),Array.from({length:220},()=>[5248,0,5760]));
        return;
    }
    const acquired=at(19).repairTask;
    eq(acquired.type,"attack");eq(acquired.target,{object:target,cell:targetCell,mode:0});
    eq(acquired.weapon,{owner:repairer,slot:0,name:"MEND",type:0});
    eq(acquired.options,c.near?{passive:true,holdGround:true,disallowTurning:false}:
        {passive:true,holdGround:false,disallowTurning:false,leashTiles:50});
    eq(at(19).repairTarget,target);
    eq(at(c.near?36:76).hp,100);eq(at(c.near?37:77).repairTarget,null);eq(at(c.near?37:77).repairTask,null);
    if(c.near){
        eq(acquired.children,[]);eq(r.trace.map(p=>p.repairCell),Array.from({length:220},()=>guardCell));
        eq(r.trace.every(p=>p.guardCell===null),true);
        eq(r.trace.slice(36).every(p=>p.repairTask===null&&p.repairTarget===null),true);
        return;
    }
    const child=acquired.children[0];
    eq(child.type,"move-in-weapon-range");eq(child.rangeTarget,{object:target});
    eq(child.weapon,{owner:repairer,slot:0,name:"MEND",type:0});
    eq(at(19).repairCell,guardCell);eq(at(19).guardCell,guardCell);
    eq([at(36).repairCell,at(48).repairCell,at(56).repairCell],[[21,22],[22,22],[23,22]]);
    eq(at(60).position,[6016,0,5760]);eq(at(60).repairTarget,target);
    eq(at(77).guardCell,guardCell);eq(at(78).repairTask.type,"move");
    eq([at(105).repairCell,at(117).repairCell,at(127).repairCell],[[22,22],[21,22],[20,22]]);
    eq(at(154).repairTask,null);eq(at(154).guardCell,null);eq(at(154).position,[5248,0,5760]);
    eq(r.trace.slice(153).every(p=>p.repairTask===null&&p.repairTarget===null&&p.guardCell===null&&p.hp===100),true);
}
