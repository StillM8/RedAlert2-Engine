import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import { ObjectType } from "@/engine/type/ObjectType";
import { ArmorRegistry } from "@/extensions/ares/AresArmor";
import { AgentTrait } from "@/game/gameobject/trait/AgentTrait";
import { EnterRecyclerTask } from "@/game/gameobject/task/EnterRecyclerTask";
import { EventType } from "@/game/event/EventType";
import { Production } from "@/game/player/production/Production";
import { TechnoRules } from "@/game/rules/TechnoRules";

function rules(type: ObjectType, section: IniSection): TechnoRules {
    return new TechnoRules(type, section, 0, {}, new ArmorRegistry());
}

function production(): any {
    const result = Object.create(Production.prototype) as any;
    result.reverseEngineeredPlans = new Set<string>();
    result.stolenTech = new Set();
    result.permanentFactoryOwnerPlans = new Set();
    result.player = { buildings: new Set() };
    return result;
}

describe("Ares Reverse Engineer", () => {
    test("parses facility, victim defaults, overrides, and spy reset flags", () => {
        const facilitySection = new IniSection("ReverseFacility");
        facilitySection.set("Grinding", "yes");
        facilitySection.set("ReverseEngineersVictims", "yes");
        facilitySection.set("SpyEffect.Custom", "yes");
        facilitySection.set("SpyEffect.UndoReverseEngineer", "yes");
        const facility = rules(ObjectType.Building, facilitySection);

        expect(facility.grinding).toBe(true);
        expect(facility.reverseEngineersVictims).toBe(true);
        expect(facility.spyEffectCustom).toBe(true);
        expect(facility.spyEffectUndoReverseEngineer).toBe(true);

        const defaultVictim = rules(ObjectType.Infantry, new IniSection("DefaultVictim"));
        expect(defaultVictim.canBeReversed).toBe(true);
        expect(defaultVictim.reversedAs).toBeUndefined();

        const overrideSection = new IniSection("OverrideVictim");
        overrideSection.set("CanBeReversed", "no");
        overrideSection.set("ReversedAs", "ARCH");
        const override = rules(ObjectType.Vehicle, overrideSection);
        expect(override.canBeReversed).toBe(false);
        expect(override.reversedAs).toBe("ARCH");

        const resetSection = new IniSection("ResetVictim");
        resetSection.set("ReversedAs", "none");
        expect(rules(ObjectType.Infantry, resetSection).reversedAs).toBeUndefined();
    });

    test("records a reverse plan through the actual recycler entry path", () => {
        const owner = { production: production() };
        const facility = {
            owner,
            rules: { grinding: true, cloning: false, reverseEngineersVictims: true },
            isDestroyed: false,
            buildStatus: 1,
        };
        const victim = {
            owner,
            rules: {
                movementZone: 0,
                locomotor: 0,
                engineer: false,
                canBeReversed: true,
                reversedAs: "ARCH",
                name: "AICLEG",
            },
            isInfantry: () => true,
            isVehicle: () => false,
        };
        const sold: any[] = [];
        const dispatched: any[] = [];
        const game = {
            sellTrait: {
                computeRefundValue: () => 0,
                sell: (object: any) => sold.push(object),
            },
            events: { dispatch: (event: any) => dispatched.push(event) },
        };

        const task = new EnterRecyclerTask(game, facility);
        expect(task.isAllowed(victim)).toBe(true);
        expect(task.isAllowed({
            ...victim,
            owner: { production: production() },
        })).toBe(false);
        task.onEnter(victim);
        // A different victim category that resolves to the same output plan
        // is still not a second unlock for this house.
        victim.rules.reversedAs = "arch";
        victim.isInfantry = () => false;
        victim.isVehicle = () => true;
        task.onEnter(victim);

        expect(owner.production.hasReverseEngineeredPlan("arch")).toBe(true);
        expect(sold).toEqual([victim, victim]);
        expect(dispatched.filter((event) => event.soundId).map((event) => [event.soundIds, event.owner, event.queue])).toEqual([
            [["EVA_ReverseEngineeredInfantry", "EVA_NewTechnologyAcquired"], owner, true],
        ]);
        expect(dispatched.filter((event) => event.type === EventType.AresReverseEngineering)
            .map((event) => [event.kind, event.owner, event.target, event.source])).toEqual([
                ["type", owner, facility, victim],
                ["anything", owner, facility, victim],
            ]);

        const secondOwner = { production: production() };
        const secondOwnerEvents: any[] = [];
        const secondFacility = {
            owner: secondOwner,
            rules: { grinding: true, cloning: false, reverseEngineersVictims: true },
            isDestroyed: false,
            buildStatus: 1,
        };
        const secondVictim = {
            owner: secondOwner,
            rules: {
                movementZone: 0,
                locomotor: 0,
                engineer: false,
                canBeReversed: true,
                reversedAs: "ARCH",
                name: "VEHICLE_B",
            },
            isInfantry: () => false,
            isVehicle: () => true,
        };
        new EnterRecyclerTask({
            sellTrait: game.sellTrait,
            events: { dispatch: (event: any) => secondOwnerEvents.push(event) },
        }, secondFacility).onEnter(secondVictim);
        expect(secondOwner.production.hasReverseEngineeredPlan("ARCH")).toBe(true);
        expect(secondOwnerEvents.filter((event) => event.soundId).map((event) => [event.soundIds, event.owner])).toEqual([
            [["EVA_ReverseEngineeredVehicle", "EVA_NewTechnologyAcquired"], secondOwner],
        ]);
    });

    test("keeps ordinary grinding behavior when reverse engineering is not configured", () => {
        const owner = { production: production() };
        const facility = {
            owner,
            rules: { grinding: true, cloning: false, reverseEngineersVictims: false },
            isDestroyed: false,
            buildStatus: 1,
        };
        const victim = {
            owner,
            rules: {
                movementZone: 0,
                locomotor: 0,
                engineer: false,
                canBeReversed: true,
                reversedAs: undefined,
                name: "AICLEG",
            },
            isInfantry: () => true,
            isVehicle: () => false,
        };
        const sold: any[] = [];
        const game = {
            sellTrait: {
                computeRefundValue: () => 100,
                sell: (object: any) => sold.push(object),
            },
            events: { dispatch: () => undefined },
        };

        const task = new EnterRecyclerTask(game, facility);
        expect(task.isAllowed(victim)).toBe(true);
        task.onEnter(victim);

        expect(owner.production.getReverseEngineeredPlans()).toEqual([]);
        expect(sold).toEqual([victim]);
    });

    test("reverse plans bypass ordinary gates but retain factory and extension gates", () => {
        const state = production();
        state.player = {
            country: { name: "Alpha" },
            buildings: new Set(),
            isAi: false,
            getBuildLimitCount: () => 0,
        };
        state.maxTechLevel = 1;
        state.gameOpts = { superWeapons: true };
        state.rules = {
            general: { genericPrerequisites: new Map(), genericPrerequisiteAlternates: new Map() },
        };
        state.hasFactoryFor = () => true;
        state.meetsPrerequisites = () => false;
        state.meetsStolenTech = () => false;
        state.addReverseEngineeredPlan("ARCH");

        const object = {
            name: "ARCH",
            techLevel: -1,
            buildLimit: 1,
            negativePrerequisite: [],
            requiredTheaters: [],
            isAvailableTo: () => false,
        };
        expect(state.isAvailableForProduction(object)).toBe(true);

        object.requiredTheaters = ["SNOW"];
        state.theater = "TEMPERATE";
        expect(state.isAvailableForProduction(object)).toBe(false);
        state.theater = "SNOW";
        state.hasFactoryFor = () => false;
        expect(state.isAvailableForProduction(object)).toBe(false);
        state.hasFactoryFor = () => true;
        state.player.getBuildLimitCount = () => 1;
        expect(state.isAvailableForProduction(object)).toBe(false);

        state.player.getBuildLimitCount = () => 0;
        object.requiredTheaters = [];
        object.negativePrerequisite = ["YACOMD"];
        state.meetsReverseEngineeredPrerequisites = () => false;
        expect(state.isAvailableForProduction(object)).toBe(false);
    });

    test("serializes and restores reverse plans deterministically", () => {
        const source = production();
        expect(source.addReverseEngineeredPlan(" arch ")).toBe(true);
        expect(source.addReverseEngineeredPlan("ARCH")).toBe(false);
        const serialized = source.serializeState();

        expect(serialized.reverseEngineeredPlans).toEqual(["arch"]);

        const restored = production();
        restored.restoreState(serialized);
        expect(restored.hasReverseEngineeredPlan("ARCH")).toBe(true);
        expect(restored.serializeState()).toEqual(serialized);

        expect(restored.clearReverseEngineeredPlans()).toBe(true);
        expect(restored.hasReverseEngineeredPlan("ARCH")).toBe(false);
        expect(restored.clearReverseEngineeredPlans()).toBe(false);
    });

    test("custom spy infiltration clears the infiltrated player's reverse plans", () => {
        const productionState = production();
        productionState.addReverseEngineeredPlan("ARCH");
        const targetOwner = {
            production: productionState,
            buildings: new Set(),
            credits: 0,
        };
        const agentProduction = production();
        agentProduction.addReverseEngineeredPlan("ATTACKER_TECH");
        const agentOwner = { credits: 0, production: agentProduction };
        const target = {
            owner: targetOwner,
            name: "NAPRIS",
            rules: {
                spyEffectCustom: true,
                spyEffectUndoReverseEngineer: true,
                radar: false,
                power: 0,
                storage: 0,
            },
        };

        const dispatched: any[] = [];
        const game = {
            rules: { ai: { buildTech: [] }, general: { spyPowerBlackout: 0, spyMoneyStealPercent: 0 } },
            events: { dispatch: (event: any) => dispatched.push(event) },
        };
        const agentTrait = new AgentTrait();
        agentTrait.infiltrate({ owner: agentOwner }, target, game);

        expect(productionState.hasReverseEngineeredPlan("ARCH")).toBe(false);
        expect(dispatched.map((event) => [event.soundId, event.owner, event.queue])).toEqual([
            ["EVA_TechnologyStolen", targetOwner, true],
        ]);
        expect(agentProduction.hasReverseEngineeredPlan("ATTACKER_TECH")).toBe(true);

        agentTrait.infiltrate({ owner: agentOwner }, target, game);
        expect(dispatched.filter((event) => event.soundId).map((event) => event.soundId)).toEqual([
            "EVA_TechnologyStolen",
            "EVA_TechnologyStolen",
        ]);
    });
});
