import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import { VeteranAbility } from "@/game/gameobject/unit/VeteranAbility";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import { AresVeteranAbilityTrait } from "@/game/gameobject/trait/AresVeteranAbilityTrait";
import { NotifyTick } from "@/game/gameobject/trait/interface/NotifyTick";
import {
    hasAresVeteranAbility,
    parseAresVeteranAbilityRules,
    resolveAresVeteranAbilityState,
} from "@/extensions/ares/AresVeteranAbilities";

/**
 * The Ares veteran abilities that are a state rather than a statistic.
 *
 * Cloak, GuardArea and Crusher do not multiply anything. They change what
 * the unit is: it can cloak, it holds its ground, it crushes what it
 * drives over. The engine has to apply them, and it has to keep the
 * applied state in the unit's canonical fingerprint so that two lockstep
 * peers cannot disagree about it.
 */

function makeUnit(options: {
    veteranAbilities?: VeteranAbility[];
    eliteAbilities?: VeteranAbility[];
    level?: VeteranLevel;
    typeCrusher?: boolean;
    idle?: boolean;
} = {}): any {
    const veteranAbilities = new Set(options.veteranAbilities ?? []);
    const eliteAbilities = new Set(options.eliteAbilities ?? []);
    const unit: any = {
        rules: {
            veteranAbilities,
            eliteAbilities,
            crusher: options.typeCrusher === true,
        },
        veteranLevel: options.level ?? VeteranLevel.None,
        guardMode: false,
        defaultToGuardArea: false,
        crusher: options.typeCrusher === true,
        traits: { find: () => undefined, add: () => { }, getAll: () => [] },
        unitOrderTrait: { isIdle: () => options.idle !== false },
    };
    unit.veteranTrait = {
        hasVeteranAbility: (ability: VeteranAbility) => {
            if (unit.veteranLevel >= VeteranLevel.Elite) {
                return veteranAbilities.has(ability) || eliteAbilities.has(ability);
            }
            return unit.veteranLevel === VeteranLevel.Veteran && veteranAbilities.has(ability);
        },
    };
    return unit;
}

describe("Ares veteran ability parsing", () => {
    test("reads the authored ability lists and names the state abilities", () => {
        const section = new IniSection("MOUnit");
        section.set("VeteranAbilities", "STRONGER,CLOAK");
        section.set("EliteAbilities", "SELF_HEAL,FIREPOWER,CRUSHER");

        const payload = parseAresVeteranAbilityRules(section)!;
        expect(payload.veteranAbilities).toEqual(["STRONGER", "CLOAK"]);
        expect(payload.eliteAbilities).toEqual(["SELF_HEAL", "FIREPOWER", "CRUSHER"]);
        expect(payload.stateAbilities.sort()).toEqual(["CLOAK", "CRUSHER"]);
    });

    test("content that authors no ability list carries no Ares payload", () => {
        expect(parseAresVeteranAbilityRules(new IniSection("Vanilla"))).toBeUndefined();
        expect(parseAresVeteranAbilityRules(undefined)).toBeUndefined();
    });

    test("the rank decides which abilities a unit has, and an elite keeps the veteran set", () => {
        const veteran = makeUnit({
            veteranAbilities: [VeteranAbility.CLOAK],
            level: VeteranLevel.Veteran,
        });
        expect(hasAresVeteranAbility(veteran, VeteranAbility.CLOAK)).toBe(true);
        expect(hasAresVeteranAbility(veteran, VeteranAbility.CRUSHER)).toBe(false);

        const elite = makeUnit({
            veteranAbilities: [VeteranAbility.CLOAK],
            eliteAbilities: [VeteranAbility.CRUSHER],
            level: VeteranLevel.Elite,
        });
        // Antares keeps the veteran abilities once the unit is elite.
        expect(hasAresVeteranAbility(elite, VeteranAbility.CLOAK)).toBe(true);
        expect(hasAresVeteranAbility(elite, VeteranAbility.CRUSHER)).toBe(true);
    });
});

describe("Ares veteran ability runtime", () => {
    test("the guard-area ability actually puts the unit into the guard posture", () => {
        const unit = makeUnit({
            veteranAbilities: [VeteranAbility.GUARD_AREA],
            level: VeteranLevel.Veteran,
        });
        const trait = new AresVeteranAbilityTrait(unit);
        trait[NotifyTick.onTick](unit, {} as any);

        expect(trait.isGuardArea()).toBe(true);
        expect(unit.guardMode).toBe(true);
        expect(unit.defaultToGuardArea).toBe(true);
    });

    test("a unit without the ability does not take the guard posture", () => {
        const unit = makeUnit({ level: VeteranLevel.Veteran });
        const trait = new AresVeteranAbilityTrait(unit);
        trait[NotifyTick.onTick](unit, {} as any);

        expect(trait.isGuardArea()).toBe(false);
        expect(unit.guardMode).toBe(false);
    });

    test("a unit that is busy with an order keeps the order", () => {
        // An order in flight is a stronger statement of intent than the
        // posture the promotion grants.
        const unit = makeUnit({
            veteranAbilities: [VeteranAbility.GUARD_AREA],
            level: VeteranLevel.Veteran,
            idle: false,
        });
        const trait = new AresVeteranAbilityTrait(unit);
        trait[NotifyTick.onTick](unit, {} as any);

        expect(trait.isGuardArea()).toBe(true);
        expect(unit.guardMode).toBe(false);
    });

    test("the crusher ability lets the unit crush what it drives over", () => {
        const unit = makeUnit({
            eliteAbilities: [VeteranAbility.CRUSHER],
            level: VeteranLevel.Elite,
        });
        const trait = new AresVeteranAbilityTrait(unit);
        trait[NotifyTick.onTick](unit, {} as any);

        expect(trait.isCrusher()).toBe(true);
        expect(unit.crusher).toBe(true);
    });

    test("a type that is a crusher keeps being one whatever its rank", () => {
        const unit = makeUnit({ typeCrusher: true, level: VeteranLevel.None });
        const trait = new AresVeteranAbilityTrait(unit);
        trait[NotifyTick.onTick](unit, {} as any);

        expect(trait.isCrusher()).toBe(true);
        expect(unit.crusher).toBe(true);
    });

    test("the trait reports the cloak without taking the cloak over", () => {
        // The cloak belongs to the VeteranTrait, which creates the
        // CloakableTrait. This trait only observes it.
        const unit = makeUnit({
            veteranAbilities: [VeteranAbility.CLOAK],
            level: VeteranLevel.Veteran,
        });
        const trait = new AresVeteranAbilityTrait(unit);
        trait[NotifyTick.onTick](unit, {} as any);

        expect(trait.hasCloak()).toBe(true);
        expect(unit.cloakableTrait).toBeUndefined();
    });
});

describe("Ares veteran ability canonical state", () => {
    test("the trait's hash changes with the state it owns", () => {
        const unit = makeUnit({
            veteranAbilities: [VeteranAbility.GUARD_AREA, VeteranAbility.CRUSHER],
            level: VeteranLevel.Veteran,
        });
        const trait = new AresVeteranAbilityTrait(unit);
        trait[NotifyTick.onTick](unit, {} as any);
        const granted = trait.getHash();

        const plain = makeUnit({ level: VeteranLevel.Veteran });
        const plainTrait = new AresVeteranAbilityTrait(plain);
        plainTrait[NotifyTick.onTick](plain, {} as any);

        expect(granted).not.toBe(plainTrait.getHash());
        // The hash is a pure function of the state, so two peers that agree
        // about the state agree about the hash.
        expect(trait.getHash()).toBe(granted);
    });

    test("the state survives a capture and restore round trip", () => {
        const unit = makeUnit({
            veteranAbilities: [VeteranAbility.GUARD_AREA, VeteranAbility.CRUSHER],
            level: VeteranLevel.Veteran,
        });
        const trait = new AresVeteranAbilityTrait(unit);
        trait[NotifyTick.onTick](unit, {} as any);

        const state = trait.captureState();
        expect(state).toEqual({ version: 1, guardArea: true, crusher: true });

        const restored = makeUnit({ level: VeteranLevel.None });
        const restoredTrait = new AresVeteranAbilityTrait(restored);
        restoredTrait.restoreState(state);

        expect(restoredTrait.isGuardArea()).toBe(true);
        expect(restoredTrait.isCrusher()).toBe(true);
        expect(restored.crusher).toBe(true);
        expect(restored.guardMode).toBe(true);
        expect(restoredTrait.getHash()).toBe(trait.getHash());
    });

    test("an invalid payload is refused instead of half-restoring the trait", () => {
        const unit = makeUnit({ level: VeteranLevel.Veteran });
        const trait = new AresVeteranAbilityTrait(unit);
        trait[NotifyTick.onTick](unit, {} as any);
        const before = trait.getHash();

        expect(() => trait.restoreState({ version: 99, guardArea: true, crusher: true })).toThrow();
        expect(() => trait.restoreState({ version: 1, guardArea: "yes", crusher: true })).toThrow();
        expect(() => trait.restoreState(null)).toThrow();
        expect(trait.getHash()).toBe(before);
    });

    test("the derived state needs nothing but the rank and the authored lists", () => {
        // The derivation is what makes the ability lockstep-safe: the rank
        // and the authored lists are already canonical, so two peers derive
        // the same state without exchanging it.
        const unit = makeUnit({
            veteranAbilities: [VeteranAbility.GUARD_AREA],
            level: VeteranLevel.Veteran,
        });
        expect(resolveAresVeteranAbilityState(unit)).toEqual({
            guardArea: true,
            crusher: false,
            cloak: false,
        });
    });
});
