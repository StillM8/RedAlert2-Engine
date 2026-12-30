import {expect,test} from "bun:test";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {LocomotorType} from "@/game/type/LocomotorType";
import {ORDINARY_COASTAL_YARD_AI_POLICY as policy,ORDINARY_NAVAL_AI_POLICY as prior} from "@/game/gameopts/OrdinaryNavalAiPolicy";
import {observeAiNavalBaseline} from "@/test/helpers/OrdinaryStockAiNavalBaseline";
for(const side of ["allied","soviet"] as const){
    test("new explicit policy genuinely pays, places and operates one legal coastal yard: "+side,()=>{
        const r=observeAiNavalBaseline({side,mode:"no-yard",policy}).result;
        console.log("COASTAL_YARD_V2",JSON.stringify({side,initial:r.initial,core:r.landCoreWitness,ready:r.readyWitness,requests:r.queueCommands,placements:r.placements,births:r.births,final:r.final}));
        expect(r.initial.structures).toContain(r.yard);expect(r.initial.canPlace).toBe(true);
        expect(r.queueCommands.filter(c=>c.queue===QueueType.Structures&&c.command.includes(r.yard))).toHaveLength(1);
        expect(r.placements.filter(p=>p.name===r.yard&&p.purchaseValue===200)).toHaveLength(1);
        expect(r.final.ownedYards).toBe(1);
        expect(r.readyWitness?.shipAvailable).toBe(true);expect(r.readyWitness?.launchFloat).toBe(true);
        expect(r.births.some(b=>b.name===r.ship&&b.paid&&b.float&&b.purchaseValue===150)).toBe(true);
        expect(r.final.ownedShips).toBeGreaterThan(0);
        expect(r.final.ownedLand).toBe(1);
        const old=observeAiNavalBaseline({side,mode:"no-yard",policy:prior}).result;
        expect(old.final.ownedYards).toBe(0);expect(old.final.ownedShips).toBe(0);
    },60000);
}

test("real human boat moves into the originally quoted berth; the paid yard revalidates an exterior alternative",()=>{
    const r=observeAiNavalBaseline({side:"soviet",mode:"moving-berth",policy}).result;
    console.log("MOVING_BERTH",JSON.stringify({plans:r.yardPlans,movement:r.boatMovement,placements:r.placements,ready:r.readyWitness,births:r.births,final:r.final}));
    expect(r.replay.actions).toBeGreaterThan(0);
    expect(r.boatMovement.at(-1)?.pos).toEqual([30,27]);
    expect(r.yardPlans[0].site?.berth).toEqual({rx:30,ry:27});
    expect(r.yardPlans.find(p=>p.committed)?.blocker).toEqual([30,27]);
    expect(r.yardPlans.find(p=>p.committed)?.site?.berth).not.toEqual({rx:30,ry:27});
    expect(r.placements.filter(p=>p.name===r.yard)).toHaveLength(1);
    expect(r.readyWitness.launchFloat).toBe(true);expect(r.readyWitness.launchCell).not.toEqual([30,27]);
    expect(r.births.some(b=>b.name===r.ship&&b.paid&&b.float)).toBe(true);
},60000);

test("a real human boat closes the sole paid yard footprint; one bounded cancellation refunds the same ticket",()=>{
    const r=observeAiNavalBaseline({side:"soviet",mode:"blocked-yard",policy}).result;
    console.log("BLOCKED_YARD",JSON.stringify({plans:r.yardPlans,movement:r.boatMovement,placements:r.placements,
        requests:r.queueCommands,processed:r.processed,queues:r.queues,final:r.final}));
    expect(r.replay.actions).toBeGreaterThan(0);
    expect(r.boatMovement.at(-1)?.pos).toEqual([29,25]);
    expect(r.queueCommands.filter(c=>c.queue===QueueType.Structures&&c.command.includes(r.yard))).toHaveLength(1);
    expect(r.placements).toHaveLength(0);expect(r.final.ownedYards).toBe(0);
    expect(r.processed.filter(l=>l.includes("Cancel")&&l.includes(r.yard))).toHaveLength(1);
    expect(r.queues.some(q=>q.structures.items.some((it:any)=>it[0]===r.yard&&it[2]===200&&it[3]===200))).toBe(true);
    expect(r.final.credits).toBe(3920);
},60000);

import {Replay} from "@/network/gamestate/Replay";
import type {AiNavalBaselineScenario} from "@/test/helpers/OrdinaryStockAiNavalBaseline";
function unchanged(r:any,old:any){
    expect(r.hashes).toEqual(old.hashes);expect(r.pending).toEqual(old.pending);
    expect(r.processed).toEqual(old.processed);expect(r.final).toEqual(old.final);
}
for(const [name,extra] of Object.entries({
    "dry map":{mode:"land-only"},
    "legal isolated footprint with no exterior berth":{mode:"no-yard-no-berth"},
    "low bank including ordinary committed costs and first hull":{mode:"no-yard",bank:1350},
    "yard would create low power":{mode:"no-yard",yardPower:-650},
    "yard is unavailable":{mode:"no-yard",yardTech:-1},
    "actual forbidden house owner":{mode:"no-yard",yardForbidden:true},
    "water outside ordinary legal adjacency":{mode:"no-yard",yardAdjacent:0},
    "water remains in authored AI shroud":{mode:"no-yard",coreSight:1},
    "zero BuildLimit":{mode:"no-yard",yardLimit:0},
    "no ordinary candidate hull unlocked":{mode:"no-yard",shipTech:-1},
    "surface spawner is not a viable ordinary hull":{mode:"no-yard",hullVariant:"spawner"},
    "underwater candidate excluded":{mode:"no-yard",hullVariant:"underwater"},
    "passenger candidate excluded":{mode:"no-yard",hullVariant:"passenger"},
    "Ship-locomotor surface candidate remains excluded":{mode:"no-yard",hullVariant:"ship"},
    "no ready refinery core":{mode:"no-yard",omitRefinery:true},
})){
    test("V2 declines without disturbing existing AI history: "+name,()=>{
        const s={side:"soviet",...extra} as AiNavalBaselineScenario;
        const old=observeAiNavalBaseline({...s,policy:prior}).result,r=observeAiNavalBaseline({...s,policy}).result;
        expect(r.queueCommands.some(c=>c.queue===QueueType.Structures&&c.command.includes(r.yard))).toBe(false);
        expect(r.final.ownedYards).toBe(0);expect(r.final.ownedShips).toBe(0);
        if(s.mode==="no-yard-no-berth"){expect(r.initial.canPlace).toBe(true);expect(r.initial.freeFloatBerths).toHaveLength(0);}
        if(s.yardAdjacent===0||s.coreSight===1){expect(r.initial.canPlace).toBe(false);expect(r.initial.structures).toContain(r.yard);}
        if(s.yardForbidden)expect(r.initial.structures).not.toContain(r.yard);
        if(s.hullVariant==="ship")expect(r.initial.hull.locomotor).toBe(LocomotorType.Ship);
        unchanged(r,old);
    },60000);
}
test("already owned ready yard does not create new naval construction, and V1 behavior is unchanged",()=>{
    const s={side:"soviet",mode:"ready-yard"} as const;
    const old=observeAiNavalBaseline({...s,policy:prior}).result,r=observeAiNavalBaseline({...s,policy}).result;
    expect(r.final.ownedYards).toBe(1);expect(r.final.ownedShips).toBe(2);expect(r.placements).toHaveLength(0);
    unchanged(r,old);
},60000);
test("weighted same-pass ordinary land purchase takes priority over the discretionary new yard",()=>{
    const r=observeAiNavalBaseline({side:"soviet",mode:"no-yard",policy,landLimit:2,buildupTime:0.07}).result;
    const land=r.queueCommands.filter(a=>a.queue===QueueType.Vehicles),yard=r.queueCommands.filter(a=>a.queue===QueueType.Structures&&a.command.includes(r.yard));
    console.log("YARD_PRIORITY",JSON.stringify({core:r.landCoreWitness,land,yard,plans:r.yardPlans,paid:r.placements}));
    expect(land).toHaveLength(2);expect(yard).toHaveLength(1);
    expect(land[1].tick).toBeLessThan(yard[0].tick);
},60000);
test("new policy deterministic repeat and ordinary record-only viewer rebuild the actual yard and hulls",()=>{
    const s={side:"soviet",mode:"no-yard",policy} as const;
    const first=observeAiNavalBaseline(s),repeat=observeAiNavalBaseline(s);
    unchanged(first.result,repeat.result);
    expect(first.result.yardPlans).toEqual(repeat.result.yardPlans);
    expect(first.result.placements).toEqual(repeat.result.placements);expect(first.result.births).toEqual(repeat.result.births);
    const replay=new Replay();replay.unserialize(first.replay.serialize());
    expect(replay.gameOpts.ordinaryNavalAi).toBe(policy);
    const viewer=observeAiNavalBaseline(s,replay).result;
    unchanged(viewer,first.result);
    expect(viewer.placements).toEqual(first.result.placements);expect(viewer.births).toEqual(first.result.births);
},60000);
test("strict V2 cold frontier before new yard and isolated actual active paid yard buildup preserve exact continuation",()=>{
    for(const [ticks,landTech] of [[47,1],[110,-1]]){
        const s={side:"soviet",mode:"no-yard",policy,landTech} as const;
        const continuous=observeAiNavalBaseline(s).result;
        const capture=observeAiNavalBaseline({...s,ticks},undefined,"viewer",true);
        expect(capture.replay.worldState).toBeTruthy();expect(capture.replay.extensionState).toBeTruthy();
        expect(capture.result.hashes).toEqual(continuous.hashes.slice(0,ticks));
        if(ticks===110){
            expect(capture.result.placements).toHaveLength(1);
            expect(capture.result.readyWitness).toBeUndefined();
        }
        const replay=new Replay();replay.unserialize(capture.replay.serialize());
        const resumed=observeAiNavalBaseline(s,replay,"resume").result;
        expect(resumed.restoreCalls).toEqual({world:1,extension:1});
        unchanged(resumed,continuous);
        expect(resumed.placements).toEqual(continuous.placements);expect(resumed.births).toEqual(continuous.births);
        console.log("V2_COLD",JSON.stringify({ticks,landTech,hash:capture.result.finalHash,continued:resumed.finalHash,restore:resumed.restoreCalls}));
    }
},90000);
test("unqualified concurrent AI land exit remains strict-rejected; genuinely recorded-only active V2 history continues",()=>{
    const s={side:"soviet",mode:"no-yard",policy} as const;
    const capture=observeAiNavalBaseline({...s,ticks:110},undefined,"viewer",true);
    expect(capture.replay.worldState).toBeTruthy();expect(capture.result.placements).toHaveLength(1);
    const rejected=new Replay();rejected.unserialize(capture.replay.serialize());
    expect(()=>observeAiNavalBaseline(s,rejected,"resume")).toThrow("unclassified-move-subclass");
    const history=observeAiNavalBaseline({...s,ticks:110}).replay;
    expect(history.worldState).toBeUndefined();expect(history.extensionState).toBeUndefined();
    const persisted=new Replay();persisted.unserialize(history.serialize());
    const resumed=observeAiNavalBaseline(s,persisted,"resume").result;
    expect(resumed.restoreCalls).toEqual({world:0,extension:0});
    unchanged(resumed,observeAiNavalBaseline(s).result);
},90000);
test("settled V2 actual paid yard and launched ships preserve strict cold snapshot and further turns",()=>{
    const s={side:"soviet",mode:"no-yard",policy,ticks:640} as const;
    const capture=observeAiNavalBaseline({...s,ticks:500},undefined,"viewer",true);
    expect(capture.result.final.ownedYards).toBe(1);expect(capture.result.final.ownedShips).toBe(2);
    expect(capture.replay.worldState).toBeTruthy();expect(capture.replay.extensionState).toBeTruthy();
    const persisted=new Replay();persisted.unserialize(capture.replay.serialize());
    const resumed=observeAiNavalBaseline(s,persisted,"resume").result;
    expect(resumed.restoreCalls).toEqual({world:1,extension:1});
    unchanged(resumed,observeAiNavalBaseline(s).result);
    console.log("V2_SETTLED_COLD",JSON.stringify({frontier:capture.result.finalHash,tick:500,final:resumed.finalHash,continued:640,restore:resumed.restoreCalls}));
},90000);
test("a strictly restored blocked paid yard regenerates its exact bounded cancel and refund after a recorded human move",()=>{
    const s={side:"soviet",mode:"blocked-yard",policy} as const;
    const capture=observeAiNavalBaseline({...s,ticks:130},undefined,"viewer",true);
    expect(capture.replay.worldState).toBeTruthy();expect(capture.replay.actionRecords.length).toBeGreaterThan(0);
    expect(capture.result.queues.at(-1).structures.items[0]).toEqual(["NAYARD",1,200,200]);
    const persisted=new Replay();persisted.unserialize(capture.replay.serialize());
    const resumed=observeAiNavalBaseline(s,persisted,"resume").result;
    expect(resumed.restoreCalls).toEqual({world:1,extension:1});
    unchanged(resumed,observeAiNavalBaseline(s).result);
},90000);
for(const [name,extra] of [["existing cloning facility",{existingCloning:true}],["cloning yard",{yardCloning:true}]] as const){
    test("V2 never buys a yard whose ordinary future hull route is excluded by cloning: "+name,()=>{
        const s={side:"soviet",mode:"no-yard",...extra} as const;
        const old=observeAiNavalBaseline({...s,policy:prior}).result,r=observeAiNavalBaseline({...s,policy}).result;
        expect(r.initial.structures).toContain(r.yard);expect(r.initial.canPlace).toBe(true);
        expect(r.final.ownedYards).toBe(0);expect(r.queueCommands.some(a=>a.command.includes(r.yard))).toBe(false);
        unchanged(r,old);
    },60000);
}
test("actual stock-style spy theft and refinery loss cancel one income-dead partial yard and rebuild the ordinary refinery",()=>{
    const r=observeAiNavalBaseline({side:"soviet",mode:"income-dead",policy}).result;
    console.log("INCOME_DEAD",JSON.stringify({income:r.incomeRows,plans:r.yardPlans,orders:r.queueCommands,processed:r.processed,
        placements:r.placements,final:r.final}));
    expect(r.replay.actions).toBeGreaterThanOrEqual(4);
    const stuck=r.incomeRows.find(x=>!x.originalRefAlive&&x.harvesters===0&&x.refinery===0&&x.yardAvailable&&
        x.structures.items[0]?.[0]===r.yard&&x.structures.items[0][2]>0&&x.structures.items[0][2]<200&&x.bank<200-x.structures.items[0][2]);
    expect(stuck).toBeTruthy();expect(stuck.human).toBeGreaterThan(4000);
    const cleared=r.incomeRows.find(x=>x.tick>stuck.tick&&x.structures.size===0);
    expect(cleared).toBeTruthy();expect(cleared.bank-stuck.bank).toBe(stuck.structures.items[0][2]);
    expect(r.processed.filter(x=>x.includes("Cancel")&&x.includes(r.yard))).toHaveLength(1);
    expect(r.queueCommands.some(c=>c.queue===QueueType.Structures&&c.command.includes("NAREFN"))).toBe(true);
    expect(r.placements.some(p=>p.name==="NAREFN"&&p.purchaseValue===50)).toBe(true);
    expect(r.incomeRows.at(-1).refinery).toBe(1);expect(r.final.ownedYards).toBe(0);
},60000);
test("a real temporary empty bank with a live refinery preserves the same partially paid yard and completes after actual income",()=>{
    const r=observeAiNavalBaseline({side:"soviet",mode:"income-temporary",policy,ticks:420}).result;
    console.log("TEMPORARY_INCOME",JSON.stringify({income:r.incomeRows,plans:r.yardPlans,orders:r.queueCommands,processed:r.processed,placements:r.placements,final:r.final}));
    expect(r.incomeRows.some(x=>x.bank===0&&x.refinery===1&&x.structures.items[0]?.[0]===r.yard&&x.structures.items[0][2]<200)).toBe(true);
    expect(r.processed.filter(x=>x.includes("Cancel")&&x.includes(r.yard))).toHaveLength(0);
    expect(r.queueCommands.filter(c=>c.queue===QueueType.Structures&&c.command.includes(r.yard))).toHaveLength(1);
    expect(r.placements.filter(p=>p.name===r.yard&&p.purchaseValue===200)).toHaveLength(1);
    expect(r.final.ownedYards).toBe(1);
},60000);

test("non-Structures stock-name yard paid action keeps the prior authored behavior outside the V2 autonomous policy",()=>{
    // Deliberately issue a controlled ordinary paid bot-owner Add/Place
    // through the real bot action queue, not an autonomous V2 request and
    // not a fabricated Ready ticket. This valid authored Armory yard has
    // the legal full Float footprint but no exterior berth.
    const s={side:"soviet",mode:"armory-yard"} as const;
    const old=observeAiNavalBaseline({...s,policy:prior}).result,r=observeAiNavalBaseline({...s,policy}).result;
    console.log("ARMORY_SCOPE",JSON.stringify({old:old.placements,new:r.placements,requests:r.queueCommands,failed:r.failedPlacements,final:r.final}));
    expect(r.initial.structures).not.toContain(r.yard);expect(r.initial.canPlace).toBe(true);expect(r.initial.freeFloatBerths).toHaveLength(0);
    expect(r.queueCommands.filter(c=>c.queue===QueueType.Armory&&c.command.includes(r.yard))).toHaveLength(1);
    expect(r.placements).toEqual(old.placements);expect(r.placements.filter(p=>p.name===r.yard&&p.purchaseValue===200)).toHaveLength(1);
    expect(r.final.ownedYards).toBe(1);expect(r.final.ownedShips).toBe(0);
    unchanged(r,old);
},60000);
