import {test,expect} from "bun:test";
import {Replay} from "@/network/gamestate/Replay";
import {deployUnlockBattle,type DeployUnlockConfig} from "../helpers/PhobosDeployUnlock";

const allowed={valid:true,allowed:true,pointer:"Deploy"},denied={valid:true,allowed:false,pointer:"NoDeploy"};
function paidInvariant(first:ReturnType<ReturnType<typeof deployUnlockBattle>["read"]>, after:typeof first) {
    expect(after.id).toBe(first.id);expect(after.credits).toBe(880);
    expect(after.paid).toBe(120);expect(after.hp).toBe(300);
    expect(after.spawned).toBe(true);expect(after.tile).toEqual(first.tile);
}
for(const [label,cfg] of [
    ["stock",{min:"1",max:"2",stock:true}],
    ["mixed",{min:"1",max:"2",npatch:true}],["not-simple",{min:"1",max:"2",simple:false}],
    ["conversion-tag",{min:"1",max:"2",conversion:true}],["unlimited",{min:"1",max:"2",unlimited:true}],
    ["unset",{}],["disabled",{min:"-1",max:"-2"}],["malformed",{min:"3.1",max:"invalid"}],
    ["overflow",{min:"2147483648",max:"-2147483649"}],["inclusive upper",{min:"3",max:"3"}],
] as [string,DeployUnlockConfig][])test("ordinary genuine paid deploy cursor/action control "+label,()=>{
    const b=deployUnlockBattle(cfg);
    try{
        const paid=b.buy();expect(paid.paid).toBe(120);expect(paid.credits).toBe(880);expect(paid.hp).toBe(300);
        expect(paid.ammo).toBe(cfg.unlimited?null:3);expect(paid.deployed).toBe(false);
        expect(b.cursor()).toEqual(allowed);expect(b.cursor(false)).toEqual(allowed);
        const deployed=b.deploy(true);expect(deployed.deployed).toBe(true);expect(deployed.ammo).toBe(paid.ammo);
        expect(deployed.deployEvents).toHaveLength(1);paidInvariant(paid,deployed);
        const undeployed=b.deploy(false);expect(undeployed.deployed).toBe(false);expect(undeployed.denials).toEqual([]);
        expect(undeployed.deployEvents.map(e=>e.type)).toEqual(["deploy","undeploy"]);paidInvariant(paid,undeployed);
    }finally{b.dispose();}
},15000);

test("authored inclusive bounds through actual paid ammo changes and reload, both direct commands",()=>{
    const b=deployUnlockBattle({min:"1",max:"2"});
    try {
        const paid=b.buy();expect(paid.ammo).toBe(3);
        expect(b.cursor()).toEqual(denied);expect(b.cursor(false)).toEqual(denied);
        const blocked=b.deploy(true);expect(blocked.deployed).toBe(false);expect(blocked.deployEvents).toEqual([]);
        expect(blocked.denials).toHaveLength(1);expect(blocked.orders).toEqual([]);expect(blocked.tasks).toEqual([]);paidInvariant(paid,blocked);
        const selectedBlocked=b.deploy(false);expect(selectedBlocked.deployed).toBe(false);expect(selectedBlocked.denials).toHaveLength(2);
        expect(selectedBlocked.deployEvents).toEqual([]);expect(selectedBlocked.tasks).toEqual([]);
        const first=b.fire();expect(first.ammo).toBe(2);expect(first.targetHP).toBe(paid.targetHP-9);
        expect(b.cursor()).toEqual(allowed);
        const deploy=b.deploy(true);expect(deploy.deployed).toBe(true);expect(deploy.deployEvents.map(e=>e.type)).toEqual(["deploy"]);
        const second=b.fire();expect(second.ammo).toBe(1);expect(second.deployed).toBe(true);expect(second.targetHP).toBe(first.targetHP-9);
        expect(b.cursor(false)).toEqual(allowed);
        const lower=b.deploy(false);expect(lower.deployed).toBe(false);expect(lower.ammo).toBe(1);
        const redeploy=b.deploy(false);expect(redeploy.deployed).toBe(true);expect(redeploy.ammo).toBe(1);
        const third=b.fire();expect(third.ammo).toBe(0);expect(third.deployed).toBe(true);expect(third.targetHP).toBe(second.targetHP-9);
        expect(b.cursor()).toEqual(denied);expect(b.cursor(false)).toEqual(denied);
        const keepDeployed=b.deploy(false);expect(keepDeployed.deployed).toBe(true);expect(keepDeployed.denials).toHaveLength(3);
        expect(keepDeployed.deployEvents.map(e=>e.type)).toEqual(["deploy","undeploy","deploy"]);
        expect(keepDeployed.tasks).toEqual([]);paidInvariant(paid,keepDeployed);
        b.wait(()=>b.read().ammo===1,350);const reload=b.read();
        expect(reload.deployed).toBe(true);expect(reload.shots).toHaveLength(3);expect(b.cursor()).toEqual(allowed);
        const end=b.deploy(true);expect(end.deployed).toBe(false);expect(end.ammo).toBe(1);expect(end.denials).toHaveLength(3);
        expect(end.deployEvents.map(e=>e.type)).toEqual(["deploy","undeploy","deploy","undeploy"]);paidInvariant(paid,end);
    }finally{b.dispose();}
},15000);

for(const [label,cfg,ammunition] of [
    ["max zero",{max:"0"},0],["min zero and max zero",{min:"0",max:"0"},0],
    ["malformed min with valid max",{min:"bad",max:"2"},2],["negative min with valid max",{min:"-7",max:"2"},2],
] as [string,DeployUnlockConfig,number][])test("independent inclusive authored bound "+label,()=>{
    const b=deployUnlockBattle(cfg);try {
        const paid=b.buy();expect(b.cursor()).toEqual(denied);expect(b.deploy(true).deployed).toBe(false);
        for(let a=3;a>ammunition;a--)expect(b.fire().ammo).toBe(a-1);
        expect(b.cursor()).toEqual(allowed);const end=b.deploy(true);expect(end.deployed).toBe(true);expect(end.ammo).toBe(ammunition);
        expect(end.denials).toHaveLength(1);expect(end.deployEvents).toHaveLength(1);paidInvariant(paid,end);
    }finally{b.dispose();}
},15000);
test("min inclusive, negative max disabled; inverted range cannot toggle",()=>{
    const a=deployUnlockBattle({min:"3",max:"-2"}),b=deployUnlockBattle({min:"3",max:"2"});
    try{
        a.buy();expect(a.cursor()).toEqual(allowed);expect(a.deploy(true).deployed).toBe(true);
        expect(a.fire().ammo).toBe(2);expect(a.cursor()).toEqual(denied);expect(a.deploy(false).deployed).toBe(true);
        b.buy();expect(b.cursor()).toEqual(denied);expect(b.fire().ammo).toBe(2);expect(b.cursor()).toEqual(denied);
        expect(b.deploy(false).deployed).toBe(false);expect(b.read().deployEvents).toEqual([]);
    }finally{a.dispose();b.dispose();}
},15000);

test("real bunker building release preserves same finite-ammo paid unit outside the gate",()=>{
    const b=deployUnlockBattle({min:"1",max:"2",bunker:true});
    try {
        const paid=b.buy(),entered=b.enterBunker();expect(entered.bunkerOccupied).toBe(true);expect(entered.spawned).toBe(false);
        const exited=b.leaveBunker();expect(exited.id).toBe(paid.id);expect(exited.ammo).toBe(3);expect(exited.spawned).toBe(true);
        expect(exited.bunkerOccupied).toBe(false);expect(exited.paid).toBe(120);expect(exited.credits).toBe(880);expect(exited.hp).toBe(300);
        expect(exited.deployEvents).toEqual([]);expect(exited.denials).toEqual([]);
        // No checkpoint/settled-task claim for the existing bunker exit.
    }finally{b.dispose();}
},15000);
test("actual selected Ares conversion remains its own real morph",()=>{
    const b=deployUnlockBattle({min:"1",max:"2",actualConversion:true});
    try{
        const paid=b.buy(),converted=b.conversion();
        expect(paid.ammo).toBe(3);expect(converted.sourcePresent).toBe(false);
        expect(converted.form.name).toBe("ALTFORM");expect(converted.form.hp).toBe(300);
        expect(converted.form.id).not.toBe(paid.id);expect(converted.form.paid).toBe(120);
        expect(converted.credits).toBe(880);expect(converted.denials).toEqual([]);
    }finally{b.dispose();}
},15000);
for(const stock of [false,true])test("queued deploy admitted before actual shot rechecks at execution "+stock,()=>{
    const b=deployUnlockBattle({min:"3",stock});
    try{
        const paid=b.buy();b.queueAttack();b.queueDeploy();b.step();const admitted=b.read();
        expect(admitted.orders).toContainEqual({orderType:9,queued:true});
        b.wait(()=>b.read().shots.length===1,100);b.wait(()=>!b.read().tasks.length&&!b.read().orders.length,100);
        const end=b.read();expect(end.ammo).toBe(2);expect(end.targetHP).toBe(paid.targetHP-9);expect(end.deployed).toBe(stock);
        expect(end.deployEvents).toHaveLength(stock?1:0);paidInvariant(paid,end);
    }finally{b.dispose();}
},15000);
for(const stock of [false,true])test("queued deploy callback rechecks actual reload during ordinary five tick wait "+stock,()=>{
    const b=deployUnlockBattle({max:"2",stock});
    try{
        const paid=b.buy(),shot=b.fire();expect(shot.ammo).toBe(2);
        const reloadTick=shot.shots[0].tick+300;
        b.step(reloadTick-4-b.read().tick);const before=b.read();expect(before.ammo).toBe(2);expect(b.cursor()).toEqual(allowed);
        b.queueDeploy();b.step();const admitted=b.read();expect(admitted.tasks).toContain("WaitTicksTask");
        b.wait(()=>b.read().ammo===3,8);const reloaded=b.read();expect(reloaded.deployed).toBe(false);
        b.wait(()=>!b.read().tasks.length&&!b.read().orders.length,12);const end=b.read();
        expect(end.ammo).toBe(3);expect(end.deployed).toBe(stock);expect(end.deployEvents).toHaveLength(stock?1:0);
        expect(end.denials).toHaveLength(stock?0:1);paidInvariant(paid,end);
    }finally{b.dispose();}
},15000);

test("explicit refused targeted/selected deploy does not cancel a real preceding stationary attack",()=>{
    const b=deployUnlockBattle({max:"2"});try{
        const paid=b.buy();b.queueAttack();b.step();expect(b.read().tasks).toContain("AttackTask");
        expect(b.read().ammo).toBe(3);expect(b.cursor()).toEqual(denied);
        const direct=b.deploy(true);expect(direct.tasks).toContain("AttackTask");expect(direct.denials).toHaveLength(1);
        const selected=b.deploy(false);expect(selected.tasks).toContain("AttackTask");expect(selected.denials).toHaveLength(2);
        b.wait(()=>b.read().shots.length===1,100);b.wait(()=>!b.read().tasks.length,100);
        const end=b.read();expect(end.ammo).toBe(2);expect(end.targetHP).toBe(paid.targetHP-9);
        expect(end.deployed).toBe(false);expect(end.deployEvents).toEqual([]);paidInvariant(paid,end);
    }finally{b.dispose();}
},15000);
test("settled deployed paid magazine replays exact refused/unlocked action and reload continuation",()=>{
    const cfg={min:"1",max:"2"},hot=deployUnlockBattle(cfg);let cold:ReturnType<typeof deployUnlockBattle>|undefined;
    try{
        hot.buy();hot.fire();hot.deploy(true);hot.fire();hot.fire();expect(hot.read().ammo).toBe(0);
        expect(hot.read().deployed).toBe(true);expect(hot.read().tasks).toEqual([]);expect(hot.read().orders).toEqual([]);
        const saved=new Replay();saved.unserialize(hot.snap());cold=deployUnlockBattle(cfg,saved);cold.step(saved.finishedTick);
        expect(cold.state()).toEqual(hot.state());expect(cold.read().ammo).toBe(0);expect(cold.read().deployed).toBe(true);
        expect(hot.cursor(false)).toEqual(denied);expect(cold.cursor(false)).toEqual(denied);
        hot.deploy(false);cold.deploy(false);expect(cold.state()).toEqual(hot.state());
        for(let i=0;i<320;i++){hot.step();cold.step();expect(cold.game.getHash()).toBe(hot.game.getHash());}
        expect(hot.read().ammo).toBe(1);expect(cold.cursor()).toEqual(allowed);
        hot.deploy(true);cold.deploy(true);expect(cold.state()).toEqual(hot.state());expect(cold.read().deployed).toBe(false);
    }finally{cold?.dispose();hot.dispose();}
},25000);
