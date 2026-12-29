import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import { Warhead } from "@/game/Warhead";
import { WarheadRules } from "@/game/rules/WarheadRules";
import { PointerType } from "@/engine/type/PointerType";
import { CaptureOrder } from "@/game/order/CaptureOrder";
import { RepairOrder } from "@/game/order/RepairOrder";
import { CaptureBuildingTask } from "@/game/gameobject/task/CaptureBuildingTask";
import { HealthTrait } from "@/game/gameobject/trait/HealthTrait";
import { BuildingCaptureEvent } from "@/game/event/BuildingCaptureEvent";
import { BuildingRepairFullEvent } from "@/game/event/BuildingRepairFullEvent";
import { ObjectAttackedEvent } from "@/game/event/ObjectAttackedEvent";

function house(id: string, passive = false) {
    return { country: { id }, isNeutral: passive, isCombatant: () => !passive, buildingsCaptured: 0 };
}
function fixture(maxHp = 100) {
    const red = house("Artisans"), blue = house("Designers"), neutral = house("Surveyors", true);
    const consumed: any[] = [], deaths: any[] = [], events: any[] = [], plans: any[] = [], trueOwners: any[] = [];
    const traits = { filter: () => [] };
    const general = { engineerCaptureLevel: 0.25, engineerDamage: 0.25, engineerAlwaysCaptureTech: true };
    const c4 = { verses: new Map([["fixtureArmor", 0]]), cellSpread: 8, preventScatter: true };
    const game = {
        gameOpts: { multiEngineer: true }, rules: { general, combatDamage: { c4Warhead: "FixtureC4" },
            getWarhead(id: string) { expect(id).toBe("FixtureC4"); return c4; },
            getCountry(id: string) {
                if (![red, blue, neutral].some(h => h.country.id === id)) throw new Error("Unknown country");
                return { isMultiplayerPassive: id === neutral.country.id };
            } },
        events: { dispatch(event: unknown) { events.push(event); } }, traits,
        areFriendly: (a: any, b: any) => a.owner === b.owner,
        unspawnObject(unit: any) { consumed.push(unit); },
        changeObjectOwner(object: any, owner: any) { object.owner = owner; },
        destroyObject(object: any, killer: any, _silent?: boolean, incidental = false) {
            object.isDestroyed = true; deaths.push({ object, killer, incidental });
        },
    };
    const target: any = {
        owner: blue, initialFactoryOwnerId: blue.country.id, traits,
        rules: { capturable: true, repairable: true, factoryOwnersPermanent: true, needsEngineer: false, armor: "fixtureArmor" },
        isDestroyed: false, isBuilding: () => true, isTechno: () => true, isVehicle: () => false,
        isAircraft: () => false, isInfantry: () => false, isUnit: () => false, onAttack() {},
        garrisonTrait: { setTrueOwner(owner: unknown) { trueOwners.push(owner); } },
    };
    target.healthTrait = new HealthTrait(maxHp, target, 0.5, 0.25);
    Object.assign(red, { production: { addPermanentFactoryOwnerPlans(id: string) { plans.push(id); } } });
    const engineer = (owner = red) => ({ owner, rules: { engineer: true }, isInfantry: () => true, isTechno: () => true });
    const order = (unit = engineer()) => { const o = new CaptureOrder(game); o.set(unit, { obj: target }); return o; };
    const task = () => order().process()[0] as CaptureBuildingTask;
    return { red, blue, neutral, consumed, deaths, events, plans, trueOwners, general, game, target, c4, engineer, order, task };
}

describe("Ares engineer cursor, eligibility and entry", () => {
    test("damage only the chosen building; round up from full strength, preserve attribution and then capture", () => {
        const f = fixture(101);
        f.target.healthTrait.setHitPoints(51);
        const unit = f.engineer(), order = f.order(unit);
        expect(order.isValid()).toBe(true); expect(order.isAllowed()).toBe(true);
        expect(order.getPointerType(false)).toBe(PointerType.EngineerDamage);
        const task = order.process()[0] as CaptureBuildingTask;
        expect(task.isAllowed(unit)).toBe(true);
        task.onEnter(unit);
        expect(f.target.healthTrait.getHitPoints()).toBe(25); // ceil(101 * 25%) = 26, regardless of armor.
        expect(f.target.owner).toBe(f.blue); expect(f.red.buildingsCaptured).toBe(0);
        const attack = f.events.find(e => e instanceof ObjectAttackedEvent);
        expect(attack.attacker.obj).toBe(unit); expect(attack.incidental).toBe(false);
        const next = f.engineer();
        expect(f.order(next).getPointerType(false)).toBe(PointerType.Occupy);
        f.task().onEnter(next);
        expect(f.target.owner).toBe(f.red); expect(f.red.buildingsCaptured).toBe(1);
        expect(f.trueOwners).toEqual([f.red]); expect(f.plans).toEqual(["Designers"]);
        expect(f.events.filter(e => e instanceof BuildingCaptureEvent).map(e => e.oldOwner)).toEqual([f.blue]);
        expect(f.consumed).toEqual([unit, next]);
    });

    test("a custom C4 culling roll cannot replace fixed engineer damage; ordinary hits still cull", () => {
        const f = fixture(), unit = f.engineer();
        const ini = new IniSection("FixtureC4");
        ini.set("Culling", "yes"); ini.set("Culling.BelowHealth", "100"); ini.set("Culling.Chance", "100");
        const rules = new WarheadRules(ini);
        Object.assign(f.c4, rules);
        let rolls = 0;
        Object.assign(f.game, { generateRandomInt: () => { rolls++; return 0; } });
        f.task().onEnter(unit);
        expect(rolls).toBe(0); expect(f.target.healthTrait.getHitPoints()).toBe(75);
        new Warhead(rules as any).inflictDamage(1, f.target, { player: f.red, obj: unit } as any, f.game as any);
        expect(rolls).toBe(1); expect(f.target.healthTrait.getHitPoints()).toBe(0);
    });

    test("equal to threshold captures; zero damage above it is NoEnter even for a queued order, without consuming", () => {
        const f = fixture(); f.general.engineerCaptureLevel = 0.6; f.general.engineerDamage = 0;
        const unit = f.engineer(), order = f.order(unit);
        f.target.healthTrait.setHitPoints(60);
        expect(order.getPointerType(false)).toBe(PointerType.Occupy);
        const task = order.process()[0] as CaptureBuildingTask;
        f.target.healthTrait.setHitPoints(61); // healed between targeting and entry
        expect(order.isValid()).toBe(true); expect(order.isAllowed()).toBe(false);
        expect(order.getPointerType(false)).toBe(PointerType.NoOccupy); expect(order.getPointerType(true)).toBe(PointerType.NoActionMini);
        expect(task.isAllowed(unit)).toBe(false); expect(task.onEnter(unit)).toBe(false);
        expect(f.consumed).toEqual([]); expect(f.events).toEqual([]);
        f.target.healthTrait.setHitPoints(60);
        task.onEnter(unit); expect(f.target.owner).toBe(f.red);
    });

    test("tech exemption follows original MultiplayPassive country across recaptures, never current neutrality or NeedsEngineer", () => {
        const f = fixture();
        f.target.initialFactoryOwnerId = f.neutral.country.id;
        expect(f.order().getPointerType(false)).toBe(PointerType.Occupy);
        f.task().onEnter(f.engineer());
        const rival = f.engineer(f.blue), retake = f.order(rival);
        expect(retake.getPointerType(false)).toBe(PointerType.Occupy);
        (retake.process()[0] as CaptureBuildingTask).onEnter(rival);
        expect(f.target.owner).toBe(f.blue); expect(f.blue.buildingsCaptured).toBe(1);
        f.general.engineerAlwaysCaptureTech = false;
        expect(f.order().getPointerType(false)).toBe(PointerType.EngineerDamage);
        f.general.engineerAlwaysCaptureTech = true;
        f.target.owner = f.neutral; f.target.rules.needsEngineer = true;
        for (const original of [f.blue.country.id, "MissingCountry", null]) {
            f.target.initialFactoryOwnerId = original;
            expect(f.order().getPointerType(false)).toBe(PointerType.EngineerDamage);
        }
    });

    test("can destroy the target; direct hits retain normal death events and never grant a capture", () => {
        const f = fixture(); f.general.engineerDamage = 0.5; f.target.healthTrait.setHitPoints(40);
        const unit = f.engineer(); f.task().onEnter(unit);
        expect(f.target.healthTrait.getHitPoints()).toBe(0);
        expect(f.deaths).toEqual([{ object: f.target, killer: { player: f.red, obj: unit, weapon: undefined }, incidental: false }]);
        expect(f.red.buildingsCaptured).toBe(0); expect(f.target.owner).toBe(f.blue);
        expect(f.events.some(e => e instanceof BuildingCaptureEvent)).toBe(false);
    });

    test("disabled option captures healthy enemies; a newly friendly target is left to the ordinary repair order", () => {
        const f = fixture();
        f.game.gameOpts.multiEngineer = false;
        const unit = f.engineer(), order = f.order(unit), task = order.process()[0] as CaptureBuildingTask;
        expect(order.getPointerType(false)).toBe(PointerType.Occupy);
        f.target.owner = f.red; // captured by a teammate on the way
        expect(order.isValid()).toBe(false); expect(task.onEnter(unit)).toBe(false); expect(f.consumed).toEqual([]);
        f.target.healthTrait.setHitPoints(35);
        const repair = new RepairOrder(f.game); repair.set(unit, { obj: f.target });
        expect(repair.isValid()).toBe(true); expect(repair.getPointerType(false)).toBe(PointerType.RepairMove);
        repair.process()[0].onEnter(unit);
        expect(f.target.healthTrait.getHitPoints()).toBe(100);
        expect(f.events.some(e => e instanceof BuildingRepairFullEvent)).toBe(true); expect(f.red.buildingsCaptured).toBe(0);
    });
});
