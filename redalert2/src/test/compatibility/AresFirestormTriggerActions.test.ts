import { describe, expect, test } from "bun:test";
import { TriggerActionType } from "@/data/map/trigger/TriggerActionType";
import { setAresFirestormActive, setAresFirestormTriggerActive } from "@/extensions/ares/AresFirestorm";
import { Player } from "@/game/Player";
import { NotifyPower } from "@/game/trait/interface/NotifyPower";
import { NotifyTick } from "@/game/trait/interface/NotifyTick";
import { SuperWeaponsTrait as PlayerSuperWeaponsTrait } from "@/game/player/trait/SuperWeaponsTrait";
import { SuperWeaponsTrait as WorldSuperWeaponsTrait } from "@/game/trait/SuperWeaponsTrait";
import { TriggerExecutorFactory } from "@/game/trigger/TriggerExecutorFactory";

function makeOwner(isAi = true) {
    const owner: any = {
        isAi,
        isObserver: false,
        country: { id: "Soviets" },
        aresFirestormActive: false,
        aresFirestormSuperWeaponActive: false,
        aresFirestormTriggerActive: false,
        powerTrait: { isLowPower: () => false },
        buildings: new Set<any>(),
        superWeaponsTrait: new PlayerSuperWeaponsTrait(),
    };
    const weapon: any = {
        owner,
        rules: { name: "FirestormSW", isPowered: false, ares: { extensionType: "Firestorm" } },
        status: "charging",
        update: () => undefined,
    };
    const providerTrait = { getSuperWeapon: () => weapon };
    const building: any = {
        owner,
        superWeaponTraits: [providerTrait],
        poweredTrait: { isPoweredOn: () => true },
    };
    owner.buildings.add(building);
    owner.superWeaponsTrait.add(weapon);
    return { owner, weapon, building };
}

function execute(type: TriggerActionType, owner: any): void {
    const trigger = { id: "t", name: "firestorm", houseName: "Soviets" };
    const executor = new TriggerExecutorFactory().create({ type, triggerId: "t", index: 0, params: [] }, trigger);
    executor.execute({ getAllPlayers: () => [owner] });
}

describe("Ares Firestorm map actions 92/93", () => {
    test("activation source is included in deterministic player state", () => {
        const superweaponOwner = new Player("A");
        const triggerOwner = new Player("B");
        setAresFirestormActive(superweaponOwner, true);
        setAresFirestormTriggerActive(triggerOwner, true);
        expect(superweaponOwner.aresFirestormActive).toBe(true);
        expect(triggerOwner.aresFirestormActive).toBe(true);
        expect(superweaponOwner.getHash()).not.toBe(triggerOwner.getHash());
    });

    test("activate ignores charge readiness, while deactivate clears only the trigger latch", () => {
        const { owner } = makeOwner();

        execute(TriggerActionType.ActivateFirestorm, owner);
        expect(owner.aresFirestormTriggerActive).toBe(true);
        expect(owner.aresFirestormActive).toBe(true);
        expect(owner.aresFirestormSuperWeaponActive).toBe(false);

        setAresFirestormActive(owner, true);
        execute(TriggerActionType.DeactivateFirestorm, owner);
        expect(owner.aresFirestormTriggerActive).toBe(false);
        expect(owner.aresFirestormSuperWeaponActive).toBe(true);
        expect(owner.aresFirestormActive).toBe(true);
    });

    test("both actions ignore human houses and activation needs an operational generator", () => {
        const human = makeOwner(false).owner;
        execute(TriggerActionType.ActivateFirestorm, human);
        expect(human.aresFirestormActive).toBe(false);

        const { owner, building } = makeOwner();
        building.poweredTrait.isPoweredOn = () => false;
        execute(TriggerActionType.ActivateFirestorm, owner);
        expect(owner.aresFirestormActive).toBe(false);
        setAresFirestormTriggerActive(owner, true);
        execute(TriggerActionType.DeactivateFirestorm, owner);
        expect(owner.aresFirestormActive).toBe(false);
    });

    test("power loss and an offline generator shut off trigger-owned activation", () => {
        const { owner, building } = makeOwner();
        setAresFirestormTriggerActive(owner, true);
        new WorldSuperWeaponsTrait()[NotifyPower.onPowerLow](owner, {});
        expect(owner.aresFirestormTriggerActive).toBe(false);
        expect(owner.aresFirestormActive).toBe(false);

        setAresFirestormTriggerActive(owner, true);
        building.poweredTrait.isPoweredOn = () => false;
        const world: any = {
            rules: { superWeaponRules: new Map() },
            currentTick: 0,
            getCombatants: () => [owner],
        };
        new WorldSuperWeaponsTrait()[NotifyTick.onTick](world);
        expect(owner.aresFirestormTriggerActive).toBe(false);
        expect(owner.aresFirestormActive).toBe(false);
    });
});
