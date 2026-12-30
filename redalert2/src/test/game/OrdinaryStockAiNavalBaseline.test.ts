import {expect,test} from "bun:test";
import {createHash} from "node:crypto";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {LocomotorType} from "@/game/type/LocomotorType";
import {Replay} from "@/network/gamestate/Replay";
import {ORDINARY_NAVAL_AI_POLICY as policy} from "@/game/gameopts/OrdinaryNavalAiPolicy";
import {observeAiNavalBaseline,type AiNavalBaselineScenario} from "@/test/helpers/OrdinaryStockAiNavalBaseline";
const run=(s:AiNavalBaselineScenario)=>observeAiNavalBaseline(s);
const result=(s:AiNavalBaselineScenario)=>run(s).result;
// Exact pre-policy public5ae38602, same recorded projection as earlier112dc; not a regenerated candidate comparison.
// Projection uses every tick hash plus actual pending/processed bot action
// bytes and final economic ledger from the unmarked older scenario.
function legacyProjection(r:ReturnType<typeof result>){
    const {humanShips:_,humanCredits:__,...final}=r.final;
    return createHash("sha256").update(JSON.stringify({hashes:r.hashes,pending:r.pending,processed:r.processed,
        queueCommands:r.queueCommands,finalHash:r.finalHash,final})).digest("hex");
}
function verifyRealAi(r:ReturnType<typeof result>,marked=false){
    expect(r.initial.ai).toBe(true);expect(r.initial.credits).toBe(4000);
    expect(r.queueCommands.some(a=>a.queue===QueueType.Vehicles&&a.command.includes(r.land))).toBe(true);
    expect(r.births.some(a=>a.name===r.land&&a.paid&&a.purchaseValue===80)).toBe(true);
    expect(r.final.ownedLand).toBe(1);expect(r.final.tick).toBe(320);expect(r.final.credits).toBeGreaterThan(2000);
    expect(r.replay.actions).toBe(0);expect(r.replay.checkpoints.map(h=>h.tick)).toEqual([300]);
    expect(r.replay.policyMarkerPresent).toBe(marked);
}
for(const side of ["allied","soviet"] as const){
    test("ready-yard policy deliberately does not introduce autonomous placement: "+side,()=>{
        const r=result({side,mode:"no-yard",policy});verifyRealAi(r,true);
        expect(result({side,mode:"no-yard",policy})).toEqual(r);
        console.log("NAVAL_YARD_RESIDUAL",JSON.stringify({side,initial:{credits:r.initial.credits,available:r.initial.structures,canPlace:r.initial.canPlace,footprint:r.initial.legalFootprint.length,freeFloatBerths:r.initial.freeFloatBerths.length},final:r.final,queueAdds:r.queueCommands,births:r.births,placements:r.placements,replay:r.replay,matchedTicks:r.hashes.length}));
        expect(r.initial.structures).toContain(r.yard);expect(r.initial.canPlace).toBe(true);
        expect(r.final.ownedYards).toBe(0); // only ready-yard support in this scope
    },60000);
    test("actual Standard AI should pay for an available ordinary surface ship at its owned ready yard: "+side,()=>{
        const r=result({side,mode:"ready-yard",policy});verifyRealAi(r,true);
        expect(result({side,mode:"ready-yard",policy})).toEqual(r);
        console.log("NAVAL_SHIP_POLICY",JSON.stringify({side,initial:{credits:r.initial.credits,available:r.initial.ships,yard:r.initial.existing,ready:r.readyWitness,readyTicks:r.readyTicks,footprint:r.initial.legalFootprint.length,freeFloatBerths:r.initial.freeFloatBerths.length},final:r.final,queueAdds:r.queueCommands,births:r.births,placements:r.placements,replay:r.replay,matchedTicks:r.hashes.length}));
        expect(r.initial.ships).toContain(r.ship);expect(r.readyWitness.shipAvailable).toBe(true);expect(r.readyWitness.launchFloat).toBe(true);
        expect(r.queueCommands.filter(a=>a.queue===QueueType.Ships&&a.command.includes(r.ship))).toHaveLength(2);
        expect(r.births.filter(a=>a.name===r.ship&&a.paid&&a.purchaseValue===150&&a.float)).toHaveLength(2);
        expect(r.final.ownedShips).toBe(2);
    },60000);
}
for(const mode of ["land-only","unsupported"] as const)test("actual AI no-water / unsupported-mode baseline control: "+mode,()=>{
    const r=result({side:"soviet",mode});verifyRealAi(r);
    expect(r.queueCommands.some(a=>a.queue===QueueType.Ships||a.command.includes(r.yard))).toBe(false);
    expect(r.final.ownedShips).toBe(0);
    expect(r.final.ownedYards).toBe(mode==="land-only"?0:1);
    expect(legacyProjection(r)).toBe(mode==="land-only"?"c9764abf9d675fa049813c0d27967e136b0e8406426e7dc51956e034c6b56f6f":"f3ead06f311df5fc18dc2766b6b09da0247ec26d316945be13b310628929a4b7");
    expect(result({side:"soviet",mode})).toEqual(r);
    console.log("NAVAL_CONTROL",JSON.stringify({mode,initial:{mode:r.initial.mode,canPlace:r.initial.canPlace,available:r.initial.ships,waterCells:r.initial.waterCells,credits:r.initial.credits},final:r.final,queueAdds:r.queueCommands,births:r.births,matchedTicks:r.hashes.length}));
},60000);
test("unmarked actual coastal AI old replay regenerates exactly the no-naval history and tick hashes",()=>{
    const scenario={side:"soviet",mode:"ready-yard"} as const;
    const first=run(scenario);verifyRealAi(first.result);
    expect(legacyProjection(first.result)).toBe("f3ead06f311df5fc18dc2766b6b09da0247ec26d316945be13b310628929a4b7");
    expect(first.result.queueCommands.some(a=>a.queue===QueueType.Ships)).toBe(false);
    expect(result(scenario)).toEqual(first.result);
    const replay=new Replay();replay.unserialize(first.replay.serialize());
    expect(replay.actionRecords).toEqual([]);expect(replay.hashCheckpoints).toEqual(first.replay.hashCheckpoints);
    const viewer=observeAiNavalBaseline(scenario,replay).result;
    expect(viewer.hashes).toEqual(first.result.hashes);
    expect(viewer.pending).toEqual(first.result.pending);
    expect(viewer.processed).toEqual(first.result.processed);
    expect(viewer.queueCommands).toEqual(first.result.queueCommands);
},60000);

test("unmarked settled coastal AI ordinary strict snapshot resumes exact legacy policy",()=>{
    const scenario={side:"soviet",mode:"ready-yard"} as const;
    const capture=observeAiNavalBaseline(scenario,undefined,"viewer",true);verifyRealAi(capture.result);
    expect(legacyProjection(capture.result)).toBe("f3ead06f311df5fc18dc2766b6b09da0247ec26d316945be13b310628929a4b7");
    expect(capture.replay.worldState).toBeTruthy();expect(capture.replay.extensionState).toBeTruthy();
    const persisted=new Replay();persisted.unserialize(capture.replay.serialize());
    const resumed=observeAiNavalBaseline(scenario,persisted,"resume").result;
    expect(resumed.restoreCalls).toEqual({world:1,extension:1});
    expect(resumed.hashes).toEqual(capture.result.hashes);
    expect(resumed.pending).toEqual(capture.result.pending);
    expect(resumed.processed).toEqual(capture.result.processed);
    expect(resumed.finalHash).toBe(capture.result.finalHash);
    expect(resumed.final).toEqual(capture.result.final);
},60000);


test("marked no-water Standard leaves exact legacy AI actions and hashes unchanged",()=>{
    const s={side:"soviet",mode:"land-only"} as const;
    const old=result(s),marked=result({...s,policy});verifyRealAi(marked,true);
    expect(legacyProjection(old)).toBe("c9764abf9d675fa049813c0d27967e136b0e8406426e7dc51956e034c6b56f6f");
    expect(marked.final).toEqual(old.final);
    expect(marked.hashes).toEqual(old.hashes);
    expect(marked.pending).toEqual(old.pending);
    expect(marked.processed).toEqual(old.processed);
},60000);

test("marked yard with no genuine Float launch berth never queues an unpaid hopeful ship",()=>{
    const s={side:"soviet",mode:"no-berth"} as const;
    const old=result(s),marked=result({...s,policy});verifyRealAi(marked,true);
    expect(marked.initial.waterCells).toBe(16);
    expect(marked.readyWitness.launchFloat).toBe(false);
    expect(marked.readyWitness.shipAvailable).toBe(true);
    expect(marked.final.ownedShips).toBe(0);
    expect(marked.pending).toEqual(old.pending);
    expect(marked.hashes).toEqual(old.hashes);
},60000);

test("marked ready yard with insufficient spare bank does not spend the boomer reserve",()=>{
    const s={side:"soviet",mode:"ready-yard",bank:1000} as const;
    const old=result(s),marked=result({...s,policy});
    expect(marked.readyWitness.shipAvailable).toBe(true);expect(marked.readyWitness.launchFloat).toBe(true);
    expect(marked.final.credits).toBe(1000);expect(marked.final.ownedShips).toBe(0);
    expect(marked.pending).toEqual(old.pending);expect(marked.hashes).toEqual(old.hashes);
},60000);

test("marked legal yard honors actual unavailable TechLevel",()=>{
    const s={side:"soviet",mode:"ready-yard",shipTech:-1} as const;
    const old=result(s),marked=result({...s,policy});verifyRealAi(marked,true);
    expect(marked.readyWitness.shipAvailable).toBe(false);expect(marked.readyWitness.launchFloat).toBe(true);
    expect(marked.final.ownedShips).toBe(0);expect(marked.pending).toEqual(old.pending);expect(marked.hashes).toEqual(old.hashes);
},60000);

test("marked ready yard honors authored lower BuildLimit and independent policy cap even when still offered",()=>{
    const s={side:"soviet",mode:"ready-yard",policy} as const;
    const one=result({...s,buildLimit:1}),five=result({...s,buildLimit:5});
    expect(one.births.filter(a=>a.name===one.ship&&a.paid&&a.float)).toHaveLength(1);
    expect(one.final.ownedShips).toBe(1);expect(one.final.shipsAvailable).not.toContain(one.ship);
    expect(five.births.filter(a=>a.name===five.ship&&a.paid&&a.float)).toHaveLength(2);
    expect(five.final.ownedShips).toBe(2);expect(five.final.shipsAvailable).toContain(five.ship);
    expect(five.queueCommands.filter(a=>a.queue===QueueType.Ships)).toHaveLength(2);
},60000);

test("ordinary human paid ship at the same legal fixture is unchanged by AI policy",()=>{
    const s={side:"soviet",mode:"human-yard"} as const;
    const old=result(s),marked=result({...s,policy});
    expect(marked.humanBirths.filter(a=>a.name===marked.ship&&a.paid&&a.float&&a.purchaseValue===150)).toHaveLength(1);
    expect(marked.final.humanShips).toBe(1);expect(marked.final.humanCredits).toBe(3850);
    expect(marked.replay.actions).toBeGreaterThan(0);
    expect(marked.humanBirths).toEqual(old.humanBirths);expect(marked.final).toEqual(old.final);
    expect(marked.hashes).toEqual(old.hashes);expect(marked.pending).toEqual(old.pending);
},60000);

test("marked paid coastal naval AI replay persists policy and exactly regenerates ordinary actions and hashes",()=>{
    const s={side:"soviet",mode:"ready-yard",policy} as const;
    const first=run(s);expect(first.result.final.ownedShips).toBe(2);
    const replay=new Replay();replay.unserialize(first.replay.serialize());expect(replay.gameOpts.ordinaryNavalAi).toBe(policy);
    const viewer=observeAiNavalBaseline(s,replay).result;
    expect(viewer.hashes).toEqual(first.result.hashes);expect(viewer.pending).toEqual(first.result.pending);
    expect(viewer.processed).toEqual(first.result.processed);expect(viewer.births).toEqual(first.result.births);
},60000);

test("marked settled coastal naval AI strict snapshot preserves the recorded naval policy",()=>{
    const s={side:"soviet",mode:"ready-yard",policy} as const;
    const first=observeAiNavalBaseline(s,undefined,"viewer",true);expect(first.result.final.ownedShips).toBe(2);
    expect(first.replay.worldState).toBeTruthy();expect(first.replay.extensionState).toBeTruthy();
    const replay=new Replay();replay.unserialize(first.replay.serialize());expect(replay.gameOpts.ordinaryNavalAi).toBe(policy);
    const resumed=observeAiNavalBaseline(s,replay,"resume").result;
    expect(resumed.restoreCalls).toEqual({world:1,extension:1});expect(resumed.finalHash).toBe(first.result.finalHash);
    expect(resumed.hashes).toEqual(first.result.hashes);expect(resumed.pending).toEqual(first.result.pending);
    expect(resumed.processed).toEqual(first.result.processed);expect(resumed.final).toEqual(first.result.final);
},60000);

test("GameFactory rejects explicitly unknown or non-Standard naval AI policy",()=>{
    expect(()=>result({side:"soviet",mode:"ready-yard",policy:"future-v9"})).toThrow("Invalid ordinary naval AI policy marker");
    expect(()=>result({side:"soviet",mode:"unsupported",policy})).toThrow("Invalid ordinary naval AI policy marker");
});


test("normal pending land purchase and reserve take precedence over a genuinely offered naval ship",()=>{
    const s={side:"soviet",mode:"ready-yard",bank:1350} as const;
    const old=result(s),marked=result({...s,policy});
    expect(marked.readyWitness.shipAvailable).toBe(true);expect(marked.readyWitness.launchFloat).toBe(true);
    expect(marked.readyWitness.credits).toBeLessThan(1350);
    expect(marked.queueCommands.filter(a=>a.queue===QueueType.Vehicles)).toHaveLength(1);
    expect(marked.final.ownedLand).toBe(1);expect(marked.final.ownedShips).toBe(0);expect(marked.final.credits).toBe(1270);
    expect(marked.pending).toEqual(old.pending);expect(marked.hashes).toEqual(old.hashes);
},60000);

test("same-pass weighted ordinary ground order wins before a discretionary navy order",()=>{
    const s={side:"soviet",mode:"ready-yard",policy,landLimit:2,buildupTime:0.07} as const;
    const r=result(s),land=r.queueCommands.filter(a=>a.queue===QueueType.Vehicles),navy=r.queueCommands.filter(a=>a.queue===QueueType.Ships);
    expect(r.readyWitness.shipAvailable).toBe(true);expect(r.readyWitness.launchFloat).toBe(true);
    expect(land).toHaveLength(2);expect(navy).toHaveLength(2);
    const landPass=land[1].tick,navyReady=r.readyWitness.tick;
    console.log("NAVAL_LAND_PRECEDENCE",JSON.stringify({ready:navyReady,landPass,navy:navy.map(a=>a.tick),land:land.map(a=>a.tick),bank:r.final.credits}));
    expect(navyReady).toBeGreaterThanOrEqual(landPass-6);expect(navyReady).toBeLessThanOrEqual(landPass);
    expect(navy[0].tick).toBeGreaterThan(landPass);
    expect(r.final.ownedLand).toBe(2);expect(r.final.ownedShips).toBe(2);
},60000);

for(const hullVariant of ["spawner","underwater","passenger","ship"] as const)test("marked ready yard does not request a genuinely offered excluded stock-name hull: "+hullVariant,()=>{
    const scenario={side:"allied",mode:"ready-yard",hullVariant} as const;
    const old=result(scenario),marked=result({...scenario,policy});
    expect(marked.initial.ships).toContain(marked.ship);expect(marked.readyWitness.shipAvailable).toBe(true);
    expect(marked.readyWitness.launchFloat).toBe(true);
    if(hullVariant==="spawner")expect(marked.initial.hull.spawns).toBe("TESTNAVALFLYER");
    if(hullVariant==="underwater")expect(marked.initial.hull.underwater).toBe(true);
    if(hullVariant==="passenger")expect(marked.initial.hull.passengers).toBe(1);
    if(hullVariant==="ship")expect(marked.initial.hull.locomotor).toBe(LocomotorType.Ship);
    expect(marked.queueCommands.filter(a=>a.queue===QueueType.Ships)).toHaveLength(0);
    expect(marked.final.ownedShips).toBe(0);expect(marked.pending).toEqual(old.pending);expect(marked.hashes).toEqual(old.hashes);
},60000);
