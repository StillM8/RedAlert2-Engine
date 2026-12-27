import {test,expect} from "bun:test";
import {noManualMoveBattle,type NoManualMoveConfig} from "../helpers/PhobosNoManualMove";
import {Replay} from "@/network/gamestate/Replay";
import {OrderType} from "@/game/order/OrderType";

const variants:[string,NoManualMoveConfig,boolean][]=[
    ["enabled",{tag:"yes"},false],["stock ignores tag",{tag:"yes",stock:true},true],
    ["explicit false",{tag:"no"},true],["omitted",{},true],["malformed",{tag:"invalid"},true]
];
for(const [name,cfg,allowed] of variants)test("real selected vehicle move: "+name,()=>{
    const b=noManualMoveBattle(cfg);
    try{
        b.step(2);const before=b.read();const cursor=b.cursor([0],false,false,true);
        expect(cursor.pointer).toBe(allowed?"Move":"NoMove");
        expect(cursor.delivered?.type).toBe(OrderType.Move);
        if(!allowed)expect(cursor.delivered?.feedback).toBe(cursor.feedbackNone);
        if(allowed)b.until(()=>b.read().subjects[0].cell.join(",")==="24,25");else b.step(100);const after=b.read();
        expect(after.subjects[0].cell).toEqual(allowed?[24,25]:before.subjects[0].cell);
        if(!allowed)expect(after.subjects[0].pos).toEqual(before.subjects[0].pos);
    }finally{b.dispose();}
});
for(const force of [false,true])test("actual ground infantry "+(force?"force move":"move")+" cannot bypass guard",()=>{
    const b=noManualMoveBattle({tag:"yes"});
    try{
        b.step(2);const before=b.read();
        expect(b.cursor([1],force,false).pointer).toBe("NoMove");
        expect(b.cursor([1],force,true).pointer).toBe("NoActionMini");
        b.move([1],24,25,force);b.step(100);const after=b.read();
        expect(after.subjects[1].pos).toEqual(before.subjects[1].pos);
        expect(after.subjects[1].orders).toBe(0);expect(after.subjects[1].taskTypes).toEqual([]);
    }finally{b.dispose();}
});
test("mixed selection excludes locked units before placement, while a free vehicle moves to clicked tile",()=>{
    const b=noManualMoveBattle({tag:"yes"});
    try{
        b.step(2);const before=b.read();expect(b.cursor([0,1,2]).pointer).toBe("Move");
        b.move([0,1,2]);b.step(220);const after=b.read();
        expect(after.subjects.slice(0,2).map(o=>o.pos)).toEqual(before.subjects.slice(0,2).map(o=>o.pos));
        expect(after.subjects[2].cell).toEqual([24,25]);
    }finally{b.dispose();}
});
test("explicit move to enemy is rejected, never reinterpreted as an attack; ordinary attack chases and deals damage",()=>{
    const b=noManualMoveBattle({tag:"yes"});
    try{
        b.step(2);const before=b.read();b.explicitMoveToEnemy(0);b.step(60);const blocked=b.read();
        expect(blocked.subjects[0].pos).toEqual(before.subjects[0].pos);expect(blocked.enemy.hp).toBe(before.enemy.hp);
        b.attack(0);b.until(()=>b.read().enemy.hp<before.enemy.hp);
        const hit=b.read();expect(hit.subjects[0].pos).not.toEqual(before.subjects[0].pos);expect(hit.enemy.hp).toBe(3975);
    }finally{b.dispose();}
});
test("paid locked infantry exits toward real rally; only later direct manual movement is prohibited",()=>{
    const b=noManualMoveBattle({tag:"yes"});
    try{
        b.step(2);b.produce();b.until(()=>b.read().produced.length===1);b.step(220);
        const rally=b.read();expect(rally.credits).toBe(840);expect(rally.rally).toEqual([22,18]);
        expect(rally.produced[0].cell).toEqual([22,18]);b.moveProduced();b.step(100);
        expect(b.read().produced[0].pos).toEqual(rally.produced[0].pos);
    }finally{b.dispose();}
},30000);

for(const force of [false,true])test("queued "+(force?"ForceMove":"Move")+" action cannot create orders or waypoints for locked human units",()=>{
    const b=noManualMoveBattle({tag:"yes"});
    try{
        b.step(2);const before=b.read();b.queuedMove([0,1],force);b.step(30);
        expect(b.read().subjects.slice(0,2)).toEqual(before.subjects.slice(0,2));
        // The same encoded queued action still reaches an untagged teammate.
        const start=b.read();b.queuedMove([2],force);b.until(()=>b.read().subjects[2].pos.join(",")!==start.subjects[2].pos.join(","));
        expect(b.read().subjects.slice(0,2)).toEqual(before.subjects.slice(0,2));
        expect(b.read().subjects[2].waypointPath).not.toBeNull();
    }finally{b.dispose();}
});
test("forced move to an enemy is not reinterpreted as attack; legitimate infantry attack still approaches target",()=>{
    const b=noManualMoveBattle({tag:"yes"});
    try{
        b.step(2);const before=b.read();b.explicitMoveToEnemy(1,true);b.step(70);
        expect(b.read().subjects[1].pos).toEqual(before.subjects[1].pos);expect(b.read().enemy.hp).toBe(4000);
        b.attack(1);b.until(()=>b.read().enemy.hp===3975);
        expect(b.read().subjects[1].pos).not.toEqual(before.subjects[1].pos);
    }finally{b.dispose();}
},30000);
test("stock ForceMove still uses expected cursor/world and minimap; infantry can travel",()=>{
    const b=noManualMoveBattle({stock:true,tag:"yes"});
    try{
        b.step(2);const before=b.read();expect(b.cursor([1],true,false).pointer).toBe("Move");
        expect(b.cursor([1],true,true).pointer).toBe("MoveMini");b.move([1],24,25,true);
        b.until(()=>b.read().subjects[1].cell.join(",")==="24,25");
        expect(b.read().subjects[1].pos).not.toEqual(before.subjects[1].pos);
    }finally{b.dispose();}
},30000);
test("strict mixed-selection checkpoint while free vehicle is already moving and tagged units never moved",()=>{
    const cfg={tag:"yes"},b=noManualMoveBattle(cfg);let cold:ReturnType<typeof noManualMoveBattle>|undefined;
    try{
        b.step(2);const before=b.read();const c=b.cursor([0,1,2],false,false,true);
        expect(c.pointer).toBe("Move");expect(c.delivered?.type).toBe(OrderType.Move);
        b.until(()=>b.read().subjects[2].pos.join(",")!==before.subjects[2].pos.join(","));
        const moving=b.read();expect(moving.subjects.slice(0,2)).toEqual(before.subjects.slice(0,2));
        const r=new Replay();r.unserialize(b.snapshot());cold=noManualMoveBattle(cfg,r);cold.step(moving.tick);
        expect(cold.read()).toEqual(moving);
        for(let i=0;i<180;i++){b.step();cold.step();expect(cold.read()).toEqual(b.read());}
        expect(b.read().subjects[2].cell).toEqual([24,25]);expect(b.read().subjects.slice(0,2)).toEqual(before.subjects.slice(0,2));
        b.move([0,1],25,23,true);cold.move([0,1],25,23,true);
        for(let i=0;i<30;i++){b.step();cold.step();expect(cold.read()).toEqual(b.read());}
        expect(b.read().subjects.slice(0,2)).toEqual(before.subjects.slice(0,2));
    }finally{b.dispose();cold?.dispose();}
},30000);
test("strict attack-pursuit checkpoint: rejected manual direction must not cancel a legitimate ongoing attack",()=>{
    const cfg={tag:"yes"},b=noManualMoveBattle(cfg);let cold:ReturnType<typeof noManualMoveBattle>|undefined;
    try{
        b.step(2);const before=b.read();b.attack(0);
        b.until(()=>b.read().subjects[0].pos.join(",")!==before.subjects[0].pos.join(","));
        const chasing=b.read();expect(chasing.enemy.hp).toBe(4000);
        expect(chasing.subjects[0].taskTypes).toContain("attack");
        b.move([0],19,20,true);b.step();const first=b.read();
        expect(first.subjects[0].taskTypes).toContain("attack");expect(first.enemy.hp).toBe(4000);
        const r=new Replay();r.unserialize(b.snapshot());cold=noManualMoveBattle(cfg,r);cold.step(first.tick);expect(cold.read()).toEqual(first);
        let time=0;
        for(;time<450&&b.read().enemy.hp===4000;time++){b.step();cold.step();expect(cold.read()).toEqual(b.read());}
        expect(time).toBeLessThan(450);expect(b.read().enemy.hp).toBe(3975);
        expect(b.read().subjects[0].pos).not.toEqual(before.subjects[0].pos);
    }finally{b.dispose();cold?.dispose();}
},30000);
