import { expect, test } from "bun:test";
import { IniFile } from "@/data/IniFile";
import { EventType } from "@/game/event/EventType";
import { SuperWeaponStatus as Status } from "@/game/SuperWeapon";
import { Replay } from "@/network/gamestate/Replay";
import { startBranchingCampaign } from "@/test/helpers/BranchingCampaign";

// A fictional two-house supply relay with an authored van and no external assets or clients.
// Money.Amount and one recorded player order expose each actual successful activation.
function relay(minutes?: string, restored?: Replay, initialReady = false, ordinary = false) {
    const ini = new IniFile(`[DEPOT]
SuperWeapon=Signal
[SuperWeaponTypes]
1=Signal
[Signal]
${ordinary ? "Type=PsychicReveal" : "Type=UnitDelivery\nDeliver.Types=VAN\nDeliver.Owner=invoker"}
IsPowered=no
DisableableFromShell=no
${minutes === undefined ? "" : "RechargeTime=" + minutes}
${ordinary ? "" : `Money.Amount=7\nSW.Deferment=0\nSW.FireIntoShroud=yes\nSW.InitialReady=${initialReady ? "yes" : "no"}`}`);
    const battle = startBranchingCampaign(restored, undefined, 1, s => s
        .replace("[Structures]", "[Structures]\n1=Lead,DEPOT,256,18,18,0,None,0,0,1,Lead,0,0,0,0,0"), {
        edition: "none", rulesOverlay: ini,
    });
    const ready: number[] = [];
    battle.game.events.subscribe(EventType.SuperWeaponReady, e => {
        if (e.target.owner === battle.local && e.target.name === "Signal") ready.push(battle.game.currentTick);
    });
    const weapon = () => battle.local.superWeaponsTrait.get("Signal")!;
    return { ...battle, ready, weapon,
        fire() { battle.actions.activateSuperWeapon("Signal", {rx: 22, ry: 22}); },
        state() { return { tick: battle.game.currentTick, budget: weapon().rechargeTicks,
            timer: weapon().serializeAresState(), wallet: battle.local.credits, hash: battle.game.getHash() }; },
    };
}

for (const [minutes, ticks] of [[".0001", 1], [".005", 4], [".01", 9], [".57", 513], ["1", 900], [undefined, 4500]] as const) {
    test(`authored ${minutes ?? "default"}-minute recharge has a serializable ${ticks}-frame budget`, () => {
        const battle = relay(minutes);
        try {
            const w = battle.weapon();
            expect(w.rechargeTicks).toBe(ticks);
            expect(w.chargeTicks).toBe(ticks);
            expect(battle.state().timer.status).toBe(Status.Charging);
            if (ticks > 20) return;
            battle.step(ticks - 1);
            expect(w.status).toBe(Status.Charging);
            expect(battle.ready).toEqual([]);
            battle.step();
            expect(w.status).toBe(Status.Ready);
            expect(w.chargeTicks).toBe(0);
            expect(battle.ready).toHaveLength(1);
            battle.step(2);
            expect(battle.ready).toHaveLength(1);
            const before = battle.local.credits;
            // Two commands consumed in the same simulation frame cannot spend a single charge twice.
            battle.fire(); battle.fire(); battle.step();
            expect(battle.local.credits - before).toBe(7);
            expect(w.shotsFired).toBe(1);
            battle.step(ticks);
            expect(w.status).toBe(Status.Ready);
            expect(battle.ready).toHaveLength(2);
            expect(battle.local.getOwnedObjects().filter(o => o.name === "VAN")).toHaveLength(1);
            battle.fire(); battle.step();
            expect(w.shotsFired).toBe(2);
            expect(battle.local.credits - before).toBe(14);
        } finally { battle.dispose(); }
    });
}

test("a fresh world resumes mid-charge, then reaches readiness, pays and recharges on the same ticks", () => {
    const live = relay(".025");
    let cold: ReturnType<typeof relay> | undefined;
    try {
        live.step(6);
        const checkpoint = new Replay();
        checkpoint.unserialize(live.checkpoint());
        cold = relay(".025", checkpoint); cold.step(checkpoint.finishedTick);
        expect(live.state().timer.chargeTicks).toBe(16);
        expect(cold.state()).toEqual(live.state());
        live.fire(); cold.fire(); // rejected before the 22-frame charge completes
        const before = live.local.credits;
        for (let i=0; i<48; ++i) {
            if (i===16 || i===38) { live.fire(); cold.fire(); }
            live.step(); cold.step();
            expect(cold.state()).toEqual(live.state());
            if (i === 0) expect(live.local.credits).toBe(before);
        }
        expect(live.ready).toHaveLength(2);
        expect(cold.ready).toEqual(live.ready);
        expect(live.weapon().shotsFired).toBe(2);
        expect(live.local.credits - before).toBe(14);
    } finally { cold?.dispose(); live.dispose(); }
});

test("InitialReady still waives only the first timer; a positive sub-frame recharge still consumes a charge", () => {
    const battle = relay(".0001", undefined, true);
    try {
        const w = battle.weapon();
        expect(w.status).toBe(Status.Ready);
        const balance = battle.local.credits;
        battle.fire(); battle.fire(); battle.step();
        expect(w.shotsFired).toBe(1);
        expect(battle.local.credits - balance).toBe(7);
        expect(w.status).toBe(Status.Ready);
        expect(battle.ready).toHaveLength(1);
    } finally { battle.dispose(); }
});


test("a stock integer-frame reveal stays on its normal cadence, with no delivery or reward", () => {
    const battle = relay(".02", undefined, false, true);
    try {
        const w = battle.weapon();
        const before = battle.local.credits;
        battle.step(17);
        expect(w.status).toBe(Status.Charging);
        battle.step(); expect(w.status).toBe(Status.Ready);
        battle.fire(); battle.step();
        expect(w.status).toBe(Status.Charging);
        expect(w.shotsFired).toBe(1);
        expect(battle.local.credits).toBe(before);
        expect(battle.local.getOwnedObjects().filter(o => o.name === "VAN")).toHaveLength(0);
    } finally { battle.dispose(); }
});
