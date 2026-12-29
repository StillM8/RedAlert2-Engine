import "@/setupThreeGlobal";
import { startNpatchMindControlScenario as start } from "@/test/helpers/NpatchMindControlScenario";
import { startNpatchEnemyTargetingScenario } from "@/test/helpers/NpatchEnemyTargetingScenario";
import { startNpatchDeathEffectScenario } from "@/test/helpers/NpatchDeathEffectScenario";
import { startNpatchGattlingScenario } from "@/test/helpers/NpatchGattlingScenario";
import { startNpatchSpawnXPScenario } from "@/test/helpers/NpatchSpawnXPScenario";
import { startNpatchAircraftDeathScenario } from "@/test/helpers/NpatchAircraftDeathScenario";
import { startOpenTransportScenario } from "@/test/helpers/OpenTransportScenario";
const w = window as any;
let g: any;
w.mount = (a: any[]) => { g?.dispose(); g = start(...a as Parameters<typeof start>); return g.read(); };
w.read = () => g.read();
for (const [label, send, until] of [["Capture", "capture", "controlled"], ["Attack", "attack", "defeated"]]) {
    const b = document.createElement("button");
    b.textContent = label;
    b.onclick = () => { g[send](); for (let i = 0; i < 200 && !g.read()[until]; i++)
        g.step(); };
    document.body.append(b);
}
// Full sample trace from an ordinary attack order until the first damage.
// These buttons are test controls; the engine supplies the turn/shot path.
let transport: ReturnType<typeof startOpenTransportScenario> | undefined;
w.turret = (a: {
    hull: number;
    turret?: number;
}) => {
    g?.dispose();
    g = undefined;
    transport?.dispose();
    transport = startOpenTransportScenario("default", { npatchEdition: "extended-169",
        overlay: `[VAN]\nROT=${a.hull}\n${a.turret === undefined ? "" : "TurretROT=" + a.turret}` });
};
const fire = document.createElement("button");
fire.textContent = "Turn and fire";
document.body.append(fire);
fire.onclick = () => {
    if (!transport)
        throw Error("Missing authored vehicle");
    const start = transport.read(), frames = [];
    transport.attack();
    for (let i = 0; i < 128; i++) {
        const s = transport.step();
        frames.push({ facing: s.turret.facing, hull: s.direction, aim: s.turret.desiredFacing, tile: s.tile, hp: s.hp });
        if (s.hp < start.hp)
            break;
    }
    w.trace = frames;
};
let deathEffect: ReturnType<typeof startNpatchDeathEffectScenario> | undefined;
w.beginDeathEffect = (args: Parameters<typeof startNpatchDeathEffectScenario>) => {
    transport?.dispose();
    transport = undefined;
    deathEffect?.dispose();
    deathEffect = startNpatchDeathEffectScenario(...args);
    return deathEffect.read();
};
const hit = document.createElement("button");
hit.textContent = "Engage marked unit";
hit.onclick = () => {
    if (!deathEffect) throw Error("Missing authored target");
    deathEffect.attack();
    for (let tick = 0; tick < 120; tick++) deathEffect.step();
    w.effectResult = deathEffect.read();
};
document.body.append(hit);
w.beginRelations = (args: Parameters<typeof startNpatchEnemyTargetingScenario>) => {
    deathEffect?.dispose();
    deathEffect = startNpatchEnemyTargetingScenario(...args);
    return deathEffect.read();
};
const ground = document.createElement("button");
ground.textContent = "Fire at ground";
ground.onclick = () => {
    if (!deathEffect) throw Error("Missing relation scenario");
    deathEffect.ground();
    for (let tick = 0; tick < 120; tick++) deathEffect.step();
    w.effectResult = deathEffect.read();
};
document.body.append(ground);
let aircraft: ReturnType<typeof startNpatchAircraftDeathScenario> | undefined;
w.beginAircraft = (args: Parameters<typeof startNpatchAircraftDeathScenario>) => {
    deathEffect?.dispose();
    deathEffect=undefined;
    aircraft?.dispose();
    aircraft=startNpatchAircraftDeathScenario(...args);
    return aircraft.read();
};
const aircraftHit=document.createElement("button");
aircraftHit.textContent="Engage aircraft";
aircraftHit.onclick=()=>{
    if(!aircraft) throw Error("Missing aircraft scenario");
    aircraft.attack();
    for(let tick=0;tick<180&&!aircraft.read().destroyed;tick++)aircraft.step();
    w.aircraftResult=aircraft.read();
};
document.body.append(aircraftHit);
let carrier: ReturnType<typeof startNpatchSpawnXPScenario> | undefined;
w.beginCarrier = (args: Parameters<typeof startNpatchSpawnXPScenario>) => {
    aircraft?.dispose();
    aircraft=undefined;
    carrier?.dispose();
    carrier=startNpatchSpawnXPScenario(...args);
    return carrier.read();
};
const sortie=document.createElement("button");
sortie.textContent="Dispatch aircraft";
sortie.onclick=()=>{
    if(!carrier) throw Error("Missing carrier scenario");
    carrier.attack();
    for(let tick=0;tick<350&&!carrier.read().dead;tick++)carrier.step();
    w.carrierResult=carrier.read();
};
document.body.append(sortie);
let staged: ReturnType<typeof startNpatchGattlingScenario> | undefined;
w.beginStages = (args: Parameters<typeof startNpatchGattlingScenario>) => {
    carrier?.dispose();
    carrier=undefined;
    staged?.dispose();
    staged=startNpatchGattlingScenario(...args);
    return staged.read();
};
const stagedAttack=document.createElement("button");
stagedAttack.textContent="Sustain stage attack";
stagedAttack.onclick=()=>{
    if(!staged)throw Error("Missing staged scenario");
    const before=staged.read();
    const transitions=[{stage:before.stage,counter:before.counter,gun:before.primary,air:before.secondary}];
    staged.attack();
    for(let i=0;i<210;i++){
        staged.step();
        const f=staged.read();
        if(f.stage!==transitions.at(-1)!.stage)
            transitions.push({stage:f.stage,counter:f.counter,gun:f.primary,air:f.secondary});
    }
    w.stagedResult={transitions,engaged:staged.read()};
};
document.body.append(stagedAttack);
const stagedStop=document.createElement("button");
stagedStop.textContent="Stop staged attack";
stagedStop.onclick=()=>{
    if(!staged)throw Error("Missing staged scenario");
    staged.stop();
    for(let i=0;i<100;i++)staged.step();
    w.stagedStopped=staged.read();
};
document.body.append(stagedStop);
w.shutdown = () => { g?.dispose(); transport?.dispose(); deathEffect?.dispose(); aircraft?.dispose(); carrier?.dispose(); staged?.dispose(); };
