import { test,expect } from "bun:test";
import { Replay } from "@/network/gamestate/Replay";
import { promoteSpawnsBattle,type PromoteSpawnsConfig } from "../helpers/PhobosPromoteSpawns";
type State=ReturnType<ReturnType<typeof promoteSpawnsBattle>["read"]>;
function paid(r:State){
    expect(r.credits).toBe(880);expect(r.carrier?.paid).toBe(120);expect(r.carrier?.hp).toBe(300);
    expect(r.queue).toBe("Idle");expect(r.carrier?.spawned).toBe(true);expect(r.carrier?.at).toEqual([20,23]);
    expect(r.births).toHaveLength(1);expect(r.children).toHaveLength(1);
}
const configs:[string,PromoteSpawnsConfig,boolean][]=[
    ["selected",{include:"yes",ownerModifier:"100%"},true],
    ["native true alias",{include:"true",ownerModifier:"100%"},true],
    ["native 1 alias",{include:"1",ownerModifier:"100%"},true],
    ["stock",{include:"yes",stock:true,ownerModifier:"100%"},false],
    ["mixed",{include:"yes",npatch:true,ownerModifier:"100%"},false],
    ["stock half Ares owner modifier",{include:"yes",stock:true,ownerModifier:"50%"},false],
    ["mixed half Ares owner modifier",{include:"yes",npatch:true,ownerModifier:"50%"},false],
    ["omitted",{ownerModifier:"100%"},false],
    ["explicit no",{include:"no",ownerModifier:"100%"},false],
    ["not native boolean",{include:"on",ownerModifier:"100%"},false],
    ["without owner credit",{include:"yes"},false],
];
for(const [name,cfg,floor] of configs)test("actual paid carrier and child combat normalized floor "+name,()=>{
    const b=promoteSpawnsBattle(cfg);
    try{
        const first=b.buy();paid(first);
        expect(first.carrier?.rank).toEqual({level:0,xp:0,threshold:121,normalized:0});
        const child=first.children[0];
        expect(child.rank).toEqual({level:0,xp:0,threshold:401,normalized:0});
        expect(first.stored).toEqual([child.id]);expect(child.spawned).toBe(false);
        const after=b.kill(0);paid(after);
        expect(after.targets[0].destroyed).toBe(true);expect(after.children[0].id).toBe(child.id);
        expect(after.children[0].parent).toBe(first.carrier?.id);
        expect(after.kills).toEqual([expect.objectContaining({name:"TARGET1",attacker:child.id,attackerType:"TESTFLYER",linked:true})]);
        expect(after.shots.some(s=>s.unit==="TESTFLYER"&&s.weapon==="ChildProbe"&&s.air)).toBe(true);
        const amount=cfg.npatch||cfg.ownerModifier==="100%"?150:cfg.ownerModifier==="50%"?75:0;
        const level=Math.floor(amount/121),xp=amount-level*121;
        const expectedParent={level,xp,threshold:121,normalized:level+xp/121};
        expect(after.carrier?.rank).toEqual(expectedParent);
        if(floor){
            expect(after.children[0].rank?.level).toBe(1);
            expect(after.children[0].rank?.threshold).toBe(401);
            expect(after.children[0].rank?.xp).toBeCloseTo(29/121*401,9);
            expect(after.children[0].rank?.normalized).toBeCloseTo(expectedParent.normalized,12);
        }else expect(after.children[0].rank).toEqual({level:0,xp:150,threshold:401,normalized:150/401});
        // No second combat promotion or award is manufactured by the floor.
        expect(after.promotions.every(p=>p.id===first.carrier?.id)).toBe(true);
        expect(after.promotions).toHaveLength(expectedParent.level?1:0);
    }finally{b.dispose();}
},20000);

for(const stock of [false,true])test("paid veteran country carrier gives its actual stored child only a floor "+stock,()=>{
    const b=promoteSpawnsBattle({include:"yes",starterVeteran:true,stock});
    try{
        const first=b.buy();paid(first);
        expect(first.carrier?.rank).toEqual({level:1,xp:0,threshold:121,normalized:1});
        expect(first.children[0].rank).toEqual({level:stock?0:1,xp:0,threshold:401,normalized:stock?0:1});
        expect(first.stored).toEqual([first.children[0].id]);expect(first.promotions).toEqual([]);
        const after=b.kill(0);expect(after.carrier?.rank).toEqual(first.carrier?.rank);
        expect(after.children[0].rank?.level).toBe(stock?0:1);expect(after.children[0].rank?.xp).toBe(150);
        const same=b.returnToCarrier();expect(same.stored).toEqual([first.children[0].id]);expect(same.children[0].rank).toEqual(after.children[0].rank);
        expect(same.promotions).toEqual([]);
    }finally{b.dispose();}
},20000);

test("genuinely higher child progress is never downgraded or replaced by poorer parent's XP",()=>{
    const b=promoteSpawnsBattle({include:"yes",childCost:50,ownerModifier:"50%"});
    try{
        const first=b.buy();paid(first);const after=b.kill(0);paid(after);
        expect(after.carrier?.rank).toEqual({level:0,xp:75,threshold:121,normalized:75/121});
        expect(after.children[0].rank).toEqual({level:2,xp:48,threshold:51,normalized:2});
        expect(after.children[0].weapon).toBe("EliteChildProbe");expect(after.children[0].id).toBe(first.children[0].id);
        const stored=b.returnToCarrier();expect(stored.children[0].rank).toEqual(after.children[0].rank);
        const hit=b.hit(2);expect(hit.targets[2].hp).toBe(155);
        expect(hit.shots.filter(s=>s.unit==="TESTFLYER").at(-1)?.weapon).toBe("EliteChildProbe");
        expect(hit.children[0].rank).toEqual(after.children[0].rank);
    }finally{b.dispose();}
},30000);
test("untrainable child has no veteran trait despite veteran paid parent",()=>{
    const b=promoteSpawnsBattle({include:"yes",starterVeteran:true,childTrainable:false,ownerModifier:"100%"});
    try{const first=b.buy();paid(first);expect(first.carrier?.rank?.level).toBe(1);expect(first.children[0].rank).toBeNull();
        const after=b.kill(0);expect(after.children[0].rank).toBeNull();expect(after.carrier?.rank).toEqual(first.carrier?.rank);
    }finally{b.dispose();}
},20000);
test("untrainable parent cannot award a substitute normalized floor",()=>{
    const b=promoteSpawnsBattle({include:"yes",parentTrainable:false,ownerModifier:"100%"});
    try{const first=b.buy();paid(first);expect(first.carrier?.rank).toBeNull();
        const after=b.kill(0);expect(after.carrier?.rank).toBeNull();expect(after.children[0].rank).toEqual({level:0,xp:150,threshold:401,normalized:150/401});
    }finally{b.dispose();}
},20000);
for(const stock of [false,true])test("real repeat launch, actual elite parent and returning child weapon damage "+stock,()=>{
    const b=promoteSpawnsBattle({include:"yes",ownerModifier:"100%",stock});
    try{
        const first=b.buy();paid(first);const id=first.children[0].id;
        const a=b.kill(0);expect(a.carrier?.rank?.level).toBe(1);
        const stored1=b.returnToCarrier();expect(stored1.stored).toEqual([id]);expect(stored1.children[0].spawned).toBe(false);
        expect(stored1.children[0].rank).toEqual(a.children[0].rank);
        const second=b.kill(1);expect(second.carrier?.rank).toEqual({level:2,xp:8,threshold:121,normalized:2});
        expect(second.children[0].rank).toEqual(stock?{level:0,xp:250,threshold:401,normalized:250/401}:{level:2,xp:0,threshold:401,normalized:2});
        expect(second.promotions.map(p=>p.id)).toEqual([first.carrier?.id,first.carrier?.id]);
        const stored2=b.returnToCarrier();expect(stored2.stored).toEqual([id]);expect(stored2.children[0].id).toBe(id);
        const hit=b.hit(2);expect(hit.targets[2].hp).toBe(stock?175:155);
        expect(hit.shots.filter(s=>s.unit==="TESTFLYER").at(-1)?.weapon).toBe(stock?"ChildProbe":"EliteChildProbe");
        expect(hit.children[0].id).toBe(id);expect(hit.credits).toBe(880);
    }finally{b.dispose();}
},30000);
for(const stock of [false,true])test("actual child loss and manager-created replacement receives only current parent floor "+stock,()=>{
    const b=promoteSpawnsBattle({include:"yes",starterVeteran:true,aa:true,stock});
    try {
        const first=b.buy();paid(first);const id=first.children[0].id;
        b.attackTarget(2);b.wait(()=>!!b.read().children[0]?.air,400);
        const airborne=b.read();expect(airborne.children[0].id).toBe(id);
        const loss=b.destroyChild();expect(loss.old).toBe(id);
        expect(loss.new.children[0].id).not.toBe(id);expect(loss.new.stored).toEqual([loss.new.children[0].id]);
        expect(loss.new.children[0].rank).toEqual({level:stock?0:1,xp:0,threshold:401,normalized:stock?0:1});
        expect(loss.new.carrier?.rank?.level).toBe(1);expect(loss.new.credits).toBe(880);
        expect(loss.new.kills).toContainEqual(expect.objectContaining({id,name:"TESTFLYER",attackerType:"INTERCEPT",linked:false}));
        const fresh=b.kill(0);expect(fresh.children[0].id).toBe(loss.new.children[0].id);
        expect(fresh.children[0].rank?.level).toBe(stock?0:1);expect(fresh.children[0].rank?.xp).toBe(150);
        expect(fresh.carrier?.rank).toEqual(loss.new.carrier?.rank);expect(fresh.credits).toBe(880);
    }finally{b.dispose();}
},30000);

test("same-rank fractional floor uses each actual threshold without repeated awards",()=>{
    const b=promoteSpawnsBattle({include:"yes",ownerModifier:"50%"});
    try{
        const first=b.buy();paid(first);const after=b.kill(0);paid(after);
        expect(after.carrier?.rank).toEqual({level:0,xp:75,threshold:121,normalized:75/121});
        expect(after.children[0].rank?.level).toBe(0);expect(after.children[0].rank?.threshold).toBe(401);
        expect(after.children[0].rank?.xp).toBeCloseTo(75/121*401,9);
        expect(after.children[0].rank?.normalized).toBeCloseTo(after.carrier!.rank!.normalized,12);
        expect(after.children[0].rank?.xp).not.toBe(after.carrier?.rank?.xp);
        expect(after.promotions).toEqual([]);
        const stored=b.returnToCarrier();b.step(40);
        expect(b.read().children[0].rank).toEqual(stored.children[0].rank);
        expect(b.read().promotions).toEqual([]);expect(b.read().kills).toEqual(after.kills);
    }finally{b.dispose();}
},20000);
test("ordinary authored rank cap one remains the maximum and does not manufacture elite weapons",()=>{
    const b=promoteSpawnsBattle({include:"yes",starterVeteran:true,veteranCap:1,ownerModifier:"100%"});
    try{
        const first=b.buy();paid(first);
        expect(first.carrier?.rank).toEqual({level:1,xp:0,threshold:121,normalized:1});
        expect(first.children[0].rank).toEqual({level:1,xp:0,threshold:401,normalized:1});
        const after=b.kill(0);expect(after.carrier?.rank).toEqual(first.carrier?.rank);
        expect(after.children[0].rank).toEqual(first.children[0].rank);
        expect(after.children[0].weapon).toBe("ChildProbe");expect(after.promotions).toEqual([]);
    }finally{b.dispose();}
},20000);
for(const [label,cfg] of [["conversion",{conversionTag:true}],["special ability",{specialPromotion:true}]] as const)
test("unqualified authored child promotion route retains existing behavior "+label,()=>{
    const b=promoteSpawnsBattle({include:"yes",starterVeteran:true,...cfg});
    try{
        const first=b.buy();paid(first);expect(first.carrier?.rank?.level).toBe(1);
        expect(first.children[0].rank?.level).toBe(0);const after=b.kill(0);
        expect(after.children[0].rank).toEqual({level:0,xp:150,threshold:401,normalized:150/401});
        expect(after.children[0].id).toBe(first.children[0].id);expect(after.promotions).toEqual([]);
    }finally{b.dispose();}
},20000);
test("both actual stored manager children receive one independent own-threshold floor",()=>{
    const b=promoteSpawnsBattle({include:"yes",starterVeteran:true,spawnCount:2});
    try{
        const first=b.buy();expect(first.credits).toBe(880);expect(first.children).toHaveLength(2);
        expect(first.stored).toEqual(first.children.map(c=>c.id));expect(new Set(first.stored).size).toBe(2);
        expect(first.children.every(c=>c.rank?.level===1&&c.rank.xp===0&&c.rank.threshold===401)).toBe(true);
        expect(first.promotions).toEqual([]);
        const hit=b.hit(2);expect(hit.targets[2].hp).toBe(175);expect(hit.children).toHaveLength(2);
        expect(hit.children.every(c=>first.stored.includes(c.id)&&c.rank?.level===1)).toBe(true);
        expect(hit.shots.some(s=>s.unit==="TESTFLYER"&&first.stored.includes(s.id)&&s.air)).toBe(true);
        expect(hit.credits).toBe(880);
    }finally{b.dispose();}
},20000);
test("strict settled paid prelaunch stored child floor replays and launches through the actual manager",()=>{
    const cfg={include:"yes",starterVeteran:true},hot=promoteSpawnsBattle(cfg);let cold:ReturnType<typeof promoteSpawnsBattle>|undefined;
    try{
        const first=hot.buy();expect(first.stored).toEqual([first.children[0].id]);
        expect(first.carrier?.tasks).toEqual([]);expect(first.children[0].tasks).toEqual([]);
        expect(first.children[0].rank?.level).toBe(1);
        const saved=new Replay();saved.unserialize(hot.snap());cold=promoteSpawnsBattle(cfg,saved);cold.step(saved.finishedTick);
        expect(cold.state()).toEqual(hot.state());expect(cold.read().children).toEqual(first.children);expect(cold.read().stored).toEqual(first.stored);
        hot.attackTarget(2);cold.attackTarget(2);
        for(let i=0;i<150;i++){hot.step();cold.step();expect(cold.game.getHash()).toBe(hot.game.getHash());}
        expect(cold.state()).toEqual(hot.state());expect(cold.read().children).toEqual(hot.read().children);
        expect(cold.read().targets).toEqual(hot.read().targets);
        expect(cold.read().shots.some(s=>s.unit==="TESTFLYER"&&s.rank?.level===1)).toBe(true);
    }finally{cold?.dispose();hot.dispose();}
},30000);
