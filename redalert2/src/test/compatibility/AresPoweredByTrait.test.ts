import { describe, expect, test } from "bun:test";
import { AresPoweredByTrait } from "@/game/gameobject/trait/AresPoweredByTrait";
import { NotifyTick } from "@/game/gameobject/trait/interface/NotifyTick";
import { NotifyPower } from "@/game/trait/interface/NotifyPower";

function makeUnit(providerOnline: boolean) {
    const unit: any = {
        rules: {
            ares: {
                poweredBy: { providers: ["PowerCore"], relation: "any" },
            },
        },
        owner: { buildings: new Set<any>() },
        moveTrait: { disabled: false, setDisabled(value: boolean) { this.disabled = value; } },
        attackTrait: { disabled: false, setDisabled(value: boolean) { this.disabled = value; } },
        unitOrderTrait: { getTasks: () => [] },
        isUnit: () => true,
    };
    unit.owner.buildings.add({
        rules: { name: "PowerCore" },
        isBuilding: () => true,
        isSpawned: true,
        isDestroyed: false,
        isCrashing: false,
        isDisposed: false,
        healthTrait: { health: 100 },
        buildStatus: 1,
        warpedOutTrait: { isActive: () => false },
        empTrait: { isUnderEMP: () => false },
        poweredTrait: { isPoweredOn: () => providerOnline },
    });
    return unit;
}

describe("Ares PoweredBy trait", () => {
    test("disables and restores a unit as a matching provider changes power state", () => {
        const unit = makeUnit(false);
        const trait = new AresPoweredByTrait(unit, 0);

        trait[NotifyTick.onTick](unit);
        expect(trait.isOffline()).toBe(true);
        expect(trait.isPowered()).toBe(false);
        expect(unit.moveTrait.disabled).toBe(true);
        expect(unit.attackTrait.disabled).toBe(true);

        unit.owner.buildings.values().next().value.poweredTrait.isPoweredOn = () => true;
        trait[NotifyTick.onTick](unit);
        expect(trait.isOffline()).toBe(false);
        expect(trait.isPowered()).toBe(true);
        expect(unit.moveTrait.disabled).toBe(false);
        expect(unit.attackTrait.disabled).toBe(false);
    });

    test("reconciles immediately on owner power notifications", () => {
        const unit = makeUnit(true);
        const trait = new AresPoweredByTrait(unit, 15);
        trait[NotifyTick.onTick](unit);
        expect(trait.isPowered()).toBe(true);
        unit.owner.buildings.values().next().value.poweredTrait.isPoweredOn = () => false;
        trait[NotifyPower.onPowerLow](unit.owner);
        expect(trait.isOffline()).toBe(true);
        expect(trait.isPowered()).toBe(false);
        unit.owner.buildings.values().next().value.poweredTrait.isPoweredOn = () => true;
        trait[NotifyPower.onPowerRestore](unit.owner);
        expect(trait.isOffline()).toBe(false);
        expect(trait.isPowered()).toBe(true);
    });

    test("does not power down a unit held inside a building", () => {
        const unit = makeUnit(false);
        const building: any = { garrisonTrait: { units: [unit] } };
        unit.owner.buildings.add(building);
        const trait = new AresPoweredByTrait(unit, 0);

        trait[NotifyTick.onTick](unit);
        expect(trait.isOffline()).toBe(false);
        expect(unit.moveTrait.disabled).toBe(false);
    });
});

describe("Ares PoweredBy persistence", () => {
    test("round-trips offline state and provider-check countdown", () => {
        const unit = makeUnit(false);
        const trait = new AresPoweredByTrait(unit, 3);
        trait[NotifyTick.onTick](unit);
        const snapshot = trait.captureState();
        const restored = new AresPoweredByTrait(unit, 3);
        restored.restoreState(snapshot);
        expect(restored.captureState()).toEqual(snapshot);
        expect(restored.getHash()).toBe(trait.getHash());
    });

    test("rejects malformed state without changing the live trait", () => {
        const unit = makeUnit(false);
        const trait = new AresPoweredByTrait(unit, 3);
        trait[NotifyTick.onTick](unit);
        const before = trait.captureState();
        expect(() => trait.restoreState({ version: 1, offline: false, powered: true, ticksUntilCheck: 99 })).toThrow();
        expect(trait.captureState()).toEqual(before);
    });
});
