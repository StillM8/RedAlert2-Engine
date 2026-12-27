import type {shipRepairDamageBattle} from "./NpatchShipRepairDamage";
import type {ShipRepairDamageCase} from "./NpatchShipRepairDamageCases";
type Result=ReturnType<typeof shipRepairDamageBattle>;
export function verifyShipRepairDamage(c:ShipRepairDamageCase,r:Result,eq:(a:unknown,b:unknown)=>void){
    const {ship,yard,prep,pressure}=r.ids;
    const area=c.mode==="area"||c.mode==="excluded",eligible=c.mode==="direct"||c.mode==="area";
    const stat=c.noRepair?null:1,idle=c.noRepair?null:0;
    const tick=c.noRepair?116:c.samePulse?128:c.mode==="direct"?118:117;
    const paid=eligible?972:980,finalHp=c.noRepair?30:100,finalYard=area?380:400;
    const finalTick=c.noRepair?148:eligible?268:230;
    eq(r.ids,{ship:4,yard:3,prep:5,pressure:6});
    eq(r.meta,{organic:false,naval:true,value:200,repair:!c.noRepair,sourceOwner:"Amber",sourceZone:0,
        shipArmor:7,yardArmor:6,damage:20,spread:area?1.5:0,shipVerses:c.mode==="excluded"?0:1,yardVerses:1,
        projectile:{inviso:true,ag:true}});
    eq(r.trace.length,finalTick);eq(r.trace.map(p=>p.tick),Array.from({length:finalTick},(_,i)=>i+1));
    eq(r.trace.every(p=>p.spawned&&p.owner==="Blue"&&p.zone===2&&!p.protected&&p.enemyCredits===1000),true);
    const phase=(name:string)=>r.phases.find(p=>p.name===name);
    const berth={dock:yard,occupied:true,docked:true,available:0,cell:[23,22],berth:[23,22],reserved:null};
    const released={dock:null,occupied:false,docked:false,available:1};
    const view=(p:any)=>({tick:p.tick,hp:p.hp,yardHp:p.yardHp,credits:p.credits,docked:p.docked,status:p.repairStatus});
    eq(view(phase("undamaged")),{tick:8,hp:100,yardHp:400,credits:1000,docked:false,status:idle});
    eq(view(phase("initial-damage")),{tick:18,hp:50,yardHp:400,credits:1000,docked:false,status:idle});
    const before=phase("docked-before-pressure");
    eq(view(before),{tick:c.noRepair?109:110,hp:c.noRepair?50:60,yardHp:400,
        credits:c.noRepair?1000:996,docked:true,status:stat});
    const dockView=(p:any)=>({dock:p.dock,occupied:p.occupied,docked:p.docked,available:p.available,
        cell:p.cell,berth:p.berth,reserved:p.reserved});
    eq(dockView(before),berth);
    eq(r.trace[108].dock,yard);eq(r.trace[108].credits,1000);eq(r.trace[108].hp,50);
    const activeTarget=c.mode==="direct"?ship:yard;
    const commandTick=c.noRepair?109:c.samePulse?(c.mode==="direct"?120:121):110;
    eq(r.commands,[{kind:"attack",tick:8,source:prep,target:ship,legal:true},{kind:"dock",tick:18,target:yard},
        ...(c.mode==="none"?[]:[{kind:"attack",tick:commandTick,source:pressure,target:activeTarget,legal:true}])]);
    const fireHp=c.noRepair?50:c.samePulse?70:60,hitHp=fireHp-(eligible?20:0),hitCredits=c.noRepair?1000:c.samePulse?992:996;
    const common=(hp:number,yardHp:number,credits:number,docked:boolean,occupied:boolean,status:number|null)=>
        ({hp,yardHp,credits,docked,occupied,repairStatus:status,protected:false});
    const eventList=[
        {kind:"fire",tick:16,source:prep,target:ship,weapon:"PREPWORK",...common(100,400,1000,false,false,idle)},
        {kind:"impact",tick:16,source:prep,warhead:"PREPWH",cell:[19,22],zone:2,...common(50,400,1000,false,false,idle)},
        ...(!c.noRepair?[{kind:"repair-start",tick:109,...common(60,400,996,true,true,0)}]:[]),
        ...(c.mode==="none"?[]:[
            {kind:"fire",tick,source:pressure,target:activeTarget,weapon:"PRESSWORK",...common(fireHp,400,hitCredits,true,true,stat)},
            {kind:"impact",tick,source:pressure,warhead:"PRESSWH",cell:[area?24:23,22],zone:2,
                ...common(hitHp,finalYard,hitCredits,true,true,stat)}
        ]),
        ...(!c.noRepair?[{kind:"repair-finish",tick:eligible?242:204,from:yard,...common(100,finalYard,paid,false,false,1)}]:[])
    ];
    eq(r.events,eventList);
    if(c.mode!=="none"){
        const after=phase("after-pressure");
        eq(view(after),{tick:tick+2,hp:hitHp,yardHp:finalYard,credits:hitCredits,docked:true,status:stat});
        eq(dockView(after),berth);
        eq(r.trace[tick].hp,hitHp);eq(r.trace[tick].credits,hitCredits);
        // For same-pulse controls, the real WeaponFire event at tick
        // 128 observes the already paid +10 HP pulse, followed by damage
        // in the same tick. The settled tick has both changes.
        if(c.samePulse){
            eq(view(phase("same-pulse-command")),{tick:commandTick,hp:60,yardHp:400,credits:996,docked:true,status:1});
            eq(r.trace[127].hp,60);eq(r.trace[127].credits,996);eq(r.trace[128].hp,50);eq(r.trace[128].credits,992);
        }
    }
    const payments=r.trace.filter((p,i)=>i>0&&p.credits!==r.trace[i-1].credits);
    eq(payments.map(p=>[p.tick,p.hp,p.credits,p.docked,p.occupied,p.repairStatus]),c.noRepair?[]:
        Array.from({length:eligible?7:5},(_,i)=>[110+i*19,
            i===0?60:eligible?40+i*10:60+i*10,996-i*4,true,true,1]));
    const end=phase("end");
    eq(view(end),{tick:finalTick,hp:finalHp,yardHp:finalYard,credits:c.noRepair?1000:paid,docked:!!c.noRepair,status:idle});
    if(c.noRepair){
        eq(dockView(end),berth);eq(phase("repair-finish"),undefined);
        eq(r.trace.slice(108).every(p=>p.docked&&p.occupied&&p.repairStatus===null),true);
    }else{
        const finish=phase("repair-finish");
        eq(view(finish),{tick:eligible?243:205,hp:100,yardHp:finalYard,credits:paid,docked:false,status:0});
        eq({dock:finish.dock,occupied:finish.occupied,docked:finish.docked,available:finish.available},released);
        eq({dock:end.dock,occupied:end.occupied,docked:end.docked,available:end.available},released);
        eq(r.trace.slice(109,(eligible?243:205)-1).every(p=>p.docked&&p.occupied&&p.repairStatus===1),true);
        eq(end.cell,[24,21]);
    }
}
