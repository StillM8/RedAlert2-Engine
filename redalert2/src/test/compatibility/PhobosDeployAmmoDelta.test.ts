import {expect,test} from "bun:test";
import {EventType} from "@/game/event/EventType";
import {Replay} from "@/network/gamestate/Replay";
import {OrderType} from "@/game/order/OrderType";
import {deployUnlockBattle,type DeployUnlockConfig} from "../helpers/PhobosDeployUnlock";

// All ammo/HP changes below are paid production, real fire, ordinary reload,
// selected or targeted encoded orders. No debug setters or direct callbacks.
type Battle=ReturnType<typeof deployUnlockBattle>;
type Read=ReturnType<Battle["read"]>;
function samePaid(paid:Read,after:Read) {
    expect(paid.paid).toBe(120);expect(paid.credits).toBe(880);
    expect(after.id).toBe(paid.id);expect(after.paid).toBe(120);
    expect(after.credits).toBe(880);expect(after.hp).toBe(300);
    expect(after.spawned).toBe(true);expect(after.tile).toEqual(paid.tile);
}
function captureToggleAmmo(b:Battle,id:number) {
    const rows:{type:string;ammo:number|null;tick:number}[]=[];
    b.game.events.subscribe(EventType.UnitDeployUndeploy,(e:any)=>{
        if(e.unit.id===id)rows.push({type:e.deployType,ammo:e.unit.ammo??null,tick:b.game.currentTick});
    });
    return rows;
}
const allowed={valid:true,allowed:true,pointer:"Deploy"};
const denied={valid:true,allowed:false,pointer:"NoDeploy"};

test("signed +2 takes effect before the one event per real toggle, clamps and leaves real rounds usable",()=>{
    const b=deployUnlockBattle({addOnDeploy:"+2"});
    try {
        const paid=b.buy(),events=captureToggleAmmo(b,paid.id!);
        const one=b.fire(),two=b.fire();expect([paid.ammo,one.ammo,two.ammo]).toEqual([3,2,1]);
        expect(two.targetHP).toBe(paid.targetHP-18);
        const first=b.deploy(true),second=b.deploy(false);
        expect([first.deployed,second.deployed]).toEqual([true,false]);
        expect([first.ammo,second.ammo]).toEqual([3,3]);
        expect(events.map(e=>[e.type,e.ammo])).toEqual([["deploy",3],["undeploy",3]]);
        for(let i=1;i<=3;i++){const r=b.fire();expect(r.ammo).toBe(3-i);expect(r.targetHP).toBe(two.targetHP-9*i);}
        b.queueAttack();b.step(24);expect(b.read().shots).toHaveLength(5);
        b.actions.orderUnits([paid.id!],OrderType.Stop);b.step();
        b.wait(()=>b.read().ammo===1,350);expect(b.read().shots).toHaveLength(5);
        samePaid(paid,b.read());expect(b.read().denials).toEqual([]);expect(events).toHaveLength(2);
    }finally{b.dispose();}
},15000);

test("signed -2 drains once at each real transition; no duplicate or underflow at empty",()=>{
    const b=deployUnlockBattle({addOnDeploy:"-2"});
    try {
        const paid=b.buy(),events=captureToggleAmmo(b,paid.id!);
        const first=b.deploy(true),shot=b.fire(),second=b.deploy(false),third=b.deploy(true);
        expect([first.deployed,shot.deployed,second.deployed,third.deployed]).toEqual([true,true,false,true]);
        expect([paid.ammo,first.ammo,shot.ammo,second.ammo,third.ammo]).toEqual([3,1,0,0,0]);
        expect(shot.targetHP).toBe(paid.targetHP-9);
        expect(events.map(e=>[e.type,e.ammo])).toEqual([["deploy",1],["undeploy",0],["deploy",0]]);
        expect(third.denials).toEqual([]);samePaid(paid,third);
        // Already-zero toggles do not restart the in-progress canonical reload timer.
        b.wait(()=>b.read().ammo===1,310);expect(b.read().tick-shot.shots[0].tick).toBeGreaterThanOrEqual(299);
        expect(b.read().tick-shot.shots[0].tick).toBeLessThanOrEqual(301);
    }finally{b.dispose();}
},15000);

test("ordinary timer-driven undeploy does not spend ammo or dispatch another player toggle",()=>{
    const b=deployUnlockBattle({addOnDeploy:"-1",undeployDelay:12});try{
        const paid=b.buy(),events=captureToggleAmmo(b,paid.id!);
        const first=b.deploy(true);expect(first.deployed).toBe(true);expect(first.ammo).toBe(2);
        b.wait(()=>!b.read().deployed,20);
        const automatic=b.read();expect(automatic.ammo).toBe(2);expect(automatic.denials).toEqual([]);
        expect(events.map(e=>[e.type,e.ammo])).toEqual([["deploy",2]]);samePaid(paid,automatic);
    }finally{b.dispose();}
},15000);

for(const [label,delta,expected] of [["negative one","-1",1],["signed max","+2147483647",3],["signed min","-2147483648",0]] as const)
test("signed integer endpoint: "+label,()=>{
    const b=deployUnlockBattle({addOnDeploy:delta});try{
        const paid=b.buy();b.fire();const r=b.deploy(false);expect(r.ammo).toBe(expected);
        expect(r.deployed).toBe(true);expect(r.deployEvents).toHaveLength(1);samePaid(paid,r);
    }finally{b.dispose();}
},15000);

test("real post-toggle ammo immediately changes B42 eligibility; settled paid magazine restores and continues",()=>{
    const cfg={min:"1",addOnDeploy:"-2"},hot=deployUnlockBattle(cfg);
    let cold:Battle|undefined;
    try {
        const paid=hot.buy(),first=hot.deploy(true);expect(first.ammo).toBe(1);
        const shot=hot.fire();expect(shot.ammo).toBe(0);expect(shot.targetHP).toBe(paid.targetHP-9);
        expect(shot.deployed).toBe(true);expect(shot.tasks).toEqual([]);expect(shot.orders).toEqual([]);
        const saved=new Replay();saved.unserialize(hot.snap());cold=deployUnlockBattle(cfg,saved);cold.step(saved.finishedTick);
        expect(cold.state()).toEqual(hot.state());expect(cold.read().deployed).toBe(true);expect(cold.read().ammo).toBe(0);
        expect(hot.cursor(false)).toEqual(denied);expect(cold.cursor(false)).toEqual(denied);
        const a=hot.deploy(false),b=cold.deploy(false);expect(a.deployed).toBe(true);expect(b.ammo).toBe(0);
        expect(cold.state()).toEqual(hot.state());expect(a.denials).toHaveLength(1);expect(b.denials).toHaveLength(1);
        for(let i=0;i<320;i++){hot.step();cold.step();expect(cold.game.getHash()).toBe(hot.game.getHash());}
        expect(hot.read().ammo).toBe(1);expect(cold.cursor()).toEqual(allowed);
        const end=hot.deploy(true),restoredEnd=cold.deploy(true);expect(end.deployed).toBe(false);expect(end.ammo).toBe(0);
        expect(restoredEnd.ammo).toBe(0);expect(cold.state()).toEqual(hot.state());samePaid(paid,restoredEnd);
    }finally{cold?.dispose();hot.dispose();}
},25000);

for(const [label,cfg] of [
    ["stock positive",{stock:true,addOnDeploy:"+2"}],
    ["stock negative",{stock:true,addOnDeploy:"-2"}],
    ["mixed",{npatch:true,addOnDeploy:"-2"}],
    ["omitted",{}],
    ["zero",{addOnDeploy:"0"}],
    ["malformed",{addOnDeploy:"invalid"}],
    ["fractional unsupported",{addOnDeploy:"-1.5"}],
    ["overflow unsupported",{addOnDeploy:"2147483648"}],
    ["not simple",{simple:false,addOnDeploy:"-2"}],
    ["unlimited",{unlimited:true,addOnDeploy:"+2"}],
    ["conversion-tag",{conversion:true,addOnDeploy:"-2"}],
] as [string,DeployUnlockConfig][])test("real paid control: "+label,()=>{
    const b=deployUnlockBattle(cfg);
    try {
        const paid=b.buy(),events=captureToggleAmmo(b,paid.id!);
        const ammunition=cfg.unlimited?null:2;
        if(!cfg.unlimited)expect(b.fire().ammo).toBe(ammunition);
        else expect(paid.ammo).toBeNull();
        expect(b.cursor()).toEqual(allowed);expect(b.cursor(false)).toEqual(allowed);
        const first=b.deploy(true),second=b.deploy(false);
        expect(first.deployed).toBe(true);expect(second.deployed).toBe(false);
        expect(first.ammo).toBe(ammunition);expect(second.ammo).toBe(ammunition);
        expect(events.map(e=>[e.type,e.ammo])).toEqual([["deploy",ammunition],["undeploy",ammunition]]);
        expect(second.denials).toEqual([]);samePaid(paid,second);
    }finally{b.dispose();}
},15000);

test("B42 denied targeted and selected action never spend or create rounds, preserve attack already active",()=>{
    const b=deployUnlockBattle({min:"1",max:"2",addOnDeploy:"-2"});
    try {
        const paid=b.buy(),events=captureToggleAmmo(b,paid.id!);
        expect(b.cursor()).toEqual(denied);expect(b.cursor(false)).toEqual(denied);
        b.queueAttack();b.step();expect(b.read().tasks).toContain("AttackTask");
        const targeted=b.deploy(true),selected=b.deploy(false);
        expect(targeted.ammo).toBe(3);expect(selected.ammo).toBe(3);
        expect(targeted.tasks).toContain("AttackTask");expect(selected.tasks).toContain("AttackTask");
        expect(selected.denials).toHaveLength(2);expect(events).toEqual([]);
        b.wait(()=>b.read().shots.length===1,100);b.wait(()=>!b.read().tasks.length,100);
        const after=b.read();expect(after.ammo).toBe(2);expect(after.targetHP).toBe(paid.targetHP-9);
        expect(after.deployed).toBe(false);expect(events).toEqual([]);samePaid(paid,after);
    }finally{b.dispose();}
},15000);

test("B42 admitted queue after real shot rejects without delta when its minimum no longer holds",()=>{
    const b=deployUnlockBattle({min:"3",addOnDeploy:"+2"});
    try {
        const paid=b.buy(),events=captureToggleAmmo(b,paid.id!);
        b.queueAttack();b.queueDeploy();b.step();
        expect(b.read().orders).toContainEqual({orderType:9,queued:true});
        b.wait(()=>b.read().shots.length===1,100);
        b.wait(()=>!b.read().tasks.length&&!b.read().orders.length,100);
        const after=b.read();expect(after.ammo).toBe(2);expect(after.targetHP).toBe(paid.targetHP-9);
        expect(after.deployed).toBe(false);expect(events).toEqual([]);samePaid(paid,after);
    }finally{b.dispose();}
},15000);

test("B42 queued contact recheck after genuine reload rejects without delta",()=>{
    const b=deployUnlockBattle({max:"2",addOnDeploy:"-2"});
    try {
        const paid=b.buy(),events=captureToggleAmmo(b,paid.id!);
        const shot=b.fire();expect(shot.ammo).toBe(2);
        const reloadTick=shot.shots[0].tick+300;
        b.step(reloadTick-4-b.read().tick);
        expect(b.read().ammo).toBe(2);expect(b.cursor()).toEqual(allowed);
        b.queueDeploy();b.step();expect(b.read().tasks).toContain("WaitTicksTask");
        b.wait(()=>b.read().ammo===3,8);expect(b.read().deployed).toBe(false);
        b.wait(()=>!b.read().tasks.length&&!b.read().orders.length,12);
        const after=b.read();expect(after.ammo).toBe(3);
        expect(after.deployed).toBe(false);expect(after.denials).toHaveLength(1);
        expect(events).toEqual([]);samePaid(paid,after);
    }finally{b.dispose();}
},15000);

test("ordinary bunker release remains distinct despite authored negative delta",()=>{
    const b=deployUnlockBattle({addOnDeploy:"-2",min:"1",max:"2",bunker:true});
    try {
        const paid=b.buy(),events=captureToggleAmmo(b,paid.id!);
        const entered=b.enterBunker();expect(entered.bunkerOccupied).toBe(true);expect(entered.spawned).toBe(false);
        const exited=b.leaveBunker();
        expect(exited.id).toBe(paid.id);expect(exited.paid).toBe(120);expect(exited.credits).toBe(880);
        expect(exited.hp).toBe(300);expect(exited.spawned).toBe(true);expect(exited.ammo).toBe(3);
        expect(exited.bunkerOccupied).toBe(false);expect(events).toEqual([]);expect(exited.denials).toEqual([]);
    }finally{b.dispose();}
},15000);

test("actual Ares conversion remains a separate real morph despite authored delta",()=>{
    const b=deployUnlockBattle({addOnDeploy:"-2",min:"1",max:"2",actualConversion:true});
    try {
        const paid=b.buy(),converted=b.conversion();
        expect(paid.ammo).toBe(3);expect(converted.sourcePresent).toBe(false);
        expect(converted.form.name).toBe("ALTFORM");expect(converted.form.hp).toBe(300);
        expect(converted.form.id).not.toBe(paid.id);expect(converted.form.paid).toBe(120);
        expect(converted.credits).toBe(880);expect(converted.denials).toEqual([]);
    }finally{b.dispose();}
},15000);
