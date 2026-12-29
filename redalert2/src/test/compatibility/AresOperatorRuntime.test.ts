import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniFile";
import { ObjectType } from "@/engine/type/ObjectType";
import { ArmorRegistry } from "@/extensions/ares/AresArmor";
import {
    aresOperatorPassengers,
    findAresOperatorPassenger,
    isAresOperatorAnySentinel,
    isAresOperatorRequirementMet,
    parseAresOperatorRequirement,
} from "@/extensions/ares/AresOperator";
import { AresOperatorTrait, aresOperatorRequirementOf } from "@/game/gameobject/trait/AresOperatorTrait";
import { NotifyTick } from "@/game/gameobject/trait/interface/NotifyTick";
import { TechnoRules } from "@/game/rules/TechnoRules";

function infantry(name: string): any {
    return { name, rules: { name }, isInfantry: () => true };
}

function vehicle(name: string): any {
    return { name, rules: { name }, isInfantry: () => false };
}

function disableable(initial = false): any {
    return {
        disabled: initial,
        isDisabled() { return this.disabled; },
        setDisabled(value: boolean) { this.disabled = value; },
    };
}

describe("Ares Operator runtime", () => {
    test("the _ANY_ sentinel accepts any passenger, not only infantry", () => {
        // Antares' `IsAPromiscuousWhoreAndLetsAnyoneRideIt` only asks whether
        // the passenger list is non-empty, so a vehicle passenger operates a
        // `_ANY_` host too.
        expect(isAresOperatorRequirementMet(
            { operators: [], any: true },
            { transportTrait: { units: [vehicle("Chariot")] } },
        )).toBe(true);
        expect(isAresOperatorRequirementMet(
            { operators: [], any: true },
            { transportTrait: { units: [] } },
        )).toBe(false);
    });

    test("a specific operator is matched by InfantryType, not by display name", () => {
        const driver = infantry("E1");
        // The passenger's authored InfantryType is what decides, so a unit
        // merely NAMED "Driver" but of another type does not operate the host.
        const impostor = { name: "Driver", rules: { name: "F1" }, isInfantry: () => true };
        expect(isAresOperatorRequirementMet(
            { operators: ["E1"], any: false },
            { transportTrait: { units: [driver] } },
        )).toBe(true);
        expect(isAresOperatorRequirementMet(
            { operators: ["E1"], any: false },
            { transportTrait: { units: [impostor] } },
        )).toBe(false);
    });

    test("a TechnoType with no operator key is operated, as in vanilla", () => {
        expect(isAresOperatorRequirementMet(
            undefined,
            { transportTrait: { units: [] } },
        )).toBe(true);
        expect(aresOperatorRequirementOf({ operator: [], operatorAny: false })).toBeUndefined();
        expect(aresOperatorRequirementOf(undefined)).toBeUndefined();
    });

    test("documented none removes the operator requirement in shared parser and effective TechnoRules", () => {
        for(const value of ["none"," NoNe ","NONE",""]) {
            expect(parseAresOperatorRequirement([value])).toEqual({operators:[],any:false});
            expect(aresOperatorRequirementOf({operator:[value],operatorAny:false})).toBeUndefined();
            const section=new IniSection("PlainVehicle");section.set("Operator",value);
            const rules=new TechnoRules(ObjectType.Vehicle,section,0,{},new ArmorRegistry());
            expect(rules.operator).toEqual([]);
            expect(rules.operatorAny).toBe(false);
        }
        expect(parseAresOperatorRequirement(["none","RIDER","rider"])).toEqual({operators:["RIDER"],any:false});
        expect(parseAresOperatorRequirement(["none","_ANY_"])).toEqual({operators:[],any:true});
        expect(parseAresOperatorRequirement(["UNKNOWN"])).toEqual({operators:["UNKNOWN"],any:false});
    });

    test("the garrison passenger list satisfies an operator requirement", () => {
        expect(isAresOperatorRequirementMet(
            { operators: ["E1"], any: false },
            { garrisonTrait: { units: [infantry("E1")] } },
        )).toBe(true);
        expect(isAresOperatorRequirementMet(
            { operators: ["E1"], any: false },
            { garrisonTrait: { units: [infantry("F1")] } },
        )).toBe(false);
    });

    test("the sentinel wins over a specific list, and duplicates collapse", () => {
        expect(parseAresOperatorRequirement(["Driver", "_ANY_"])).toEqual({ operators: [], any: true });
        expect(parseAresOperatorRequirement(["Driver", "driver", "Commander"]))
            .toEqual({ operators: ["Driver", "Commander"], any: false });
        expect(isAresOperatorAnySentinel("_any_")).toBe(true);
        expect(isAresOperatorAnySentinel("Driver")).toBe(false);
        expect(isAresOperatorAnySentinel("")).toBe(false);
    });

    test("the passenger list prefers the transport over the garrison", () => {
        const transported = infantry("E1");
        expect(aresOperatorPassengers({
            transportTrait: { units: [transported] },
            garrisonTrait: { units: [infantry("F1")] },
        })).toEqual([transported]);
    });

    test("the operator passenger resolves to the first passenger for _ANY_", () => {
        const first = infantry("First");
        const second = infantry("Second");
        const host = { transportTrait: { units: [first, second] } };
        expect(findAresOperatorPassenger({ operators: [], any: true }, host)).toBe(first);
        expect(findAresOperatorPassenger({ operators: ["Second"], any: false }, host)).toBe(second);
        expect(findAresOperatorPassenger({ operators: ["Missing"], any: false }, host)).toBeUndefined();
    });

    test("the runtime trait disables a _ANY_ host that carries a non-infantry passenger only when empty", () => {
        const host: any = {
            isSpawned: true,
            isDestroyed: false,
            isCrashing: false,
            rules: { operator: [], operatorAny: true },
            transportTrait: { units: [] },
            moveTrait: disableable(),
            attackTrait: disableable(),
            unitOrderTrait: { getTasks: () => [] },
        };
        const trait = new AresOperatorTrait();
        trait[NotifyTick.onTick](host);
        expect(trait.isOffline()).toBe(true);
        expect(host.moveTrait.isDisabled()).toBe(true);

        host.transportTrait.units = [vehicle("Chariot")];
        trait[NotifyTick.onTick](host);
        expect(trait.isOffline()).toBe(false);
        expect(host.moveTrait.isDisabled()).toBe(false);
    });

    test("the runtime trait resolves the operator passenger for the driver-removal path", () => {
        const driver = infantry("E1");
        const passenger = infantry("F1");
        const host: any = {
            rules: { operator: ["E1"], operatorAny: false },
            transportTrait: { units: [passenger, driver] },
        };
        const trait = new AresOperatorTrait();
        expect(trait.findOperatorPassenger(host)).toBe(driver);
    });

    test("a TechnoType that authors neither key keeps its operator trait inert", () => {
        const section = new IniSection("PlainVehicle");
        const rules = new TechnoRules(ObjectType.Vehicle, section, 0, {}, new ArmorRegistry());
        expect(rules.operatorAny).toBe(false);
        expect(rules.operator).toEqual([]);
        const trait = new AresOperatorTrait();
        expect(trait.isOperated({ rules, transportTrait: { units: [] } })).toBe(true);
    });
});
