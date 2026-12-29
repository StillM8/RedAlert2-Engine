import { expect, test } from "bun:test";
import { IniFile } from "@/data/IniFile";
import { Rules } from "@/game/rules/Rules";
import { ObjectType } from "@/engine/type/ObjectType";
import { exerciseRulesRelease } from "../../../scripts/rulesReleaseScenario";
import { rules as fixture, art } from "@/test/helpers/AuthoredRelayContent";
function testRules(candidates: string, extra = "") {
    const ini = fixture.clone().mergeWith(new IniFile(`[General]\nBaseUnit=${candidates}\n${extra}`));
    const messages: string[] = [];
    return { parsed: new Rules(ini,{ debug(m: string) {messages.push(m);} }), messages };
}
test("skip only wholly undefined BaseUnit IDs in source order and report them", () => {
    const {parsed:p,messages}=testRules("ABSENT,VAN,LATER");
    expect(p.general.baseUnit).toEqual(["ABSENT","VAN","LATER"]);
    expect(p.baseUnitCandidates).toEqual(["VAN"]);
    expect(p.baseUnitDiagnostics).toEqual(["ABSENT","LATER"].map(id=>({code:"UNDEFINED_BASE_UNIT",section:"General",key:"BaseUnit",id})));
    expect(messages.some(m=>m.includes("ABSENT"))).toBe(true);
    expect(p.getObject("VAN", ObjectType.Vehicle)).toMatchObject({strength: 40});
});
test("never instantiate a declared unregistered section or substitute an unlisted vehicle", () => {
    const {parsed:p}=testRules("ABSENT,DECLARED","[DECLARED]\nOwner=Indigo\nStrength=99");
    expect(p.baseUnitCandidates).toEqual(["DECLARED"]);
    expect(p.baseUnitDiagnostics.map(d=>d.code)).toEqual(["UNDEFINED_BASE_UNIT","UNREGISTERED_BASE_UNIT"]);
    expect(p.hasObject("DECLARED",ObjectType.Vehicle)).toBe(false);
    expect(()=>p.getObject(p.baseUnitCandidates[0],ObjectType.Vehicle)).toThrow('Missing rules for object "DECLARED"');
    expect(p.baseUnitCandidates).not.toContain("VAN");
    expect(testRules("ABSENT").parsed.baseUnitCandidates).toEqual([]);
});

test("fresh match fails closed without a registered owner-eligible starting unit", () => {
    for (const replacement of [
        "[General]\nBaseUnit=UNDEFINED",
        "[General]\nBaseUnit=UNDEFINED,VAN\n[VAN]\nOwner=Ochre",
    ]) {
        const ini=fixture.clone().mergeWith(new IniFile(replacement));
        expect(()=>exerciseRulesRelease(ini,art,"Indigo","VAN","Ochre")).toThrow("No suitable MCV found");
    }
});
test("do not skip a declared but unregistered candidate even if a later unit could spawn", () => {
    const ini=fixture.clone().mergeWith(new IniFile("[General]\nBaseUnit=DECLARED,VAN\n[DECLARED]\nOwner=Indigo"));
    expect(()=>exerciseRulesRelease(ini,art,"Indigo","VAN","Ochre")).toThrow('Missing rules for object "DECLARED"');
});
test("legitimate owner receives its listed registered vehicle beyond an undefined entry and it obeys an order", () => {
    const ini=fixture.clone().mergeWith(new IniFile("[General]\nBaseUnit=UNDEFINED,VAN\n[VAN]\nROT=5\nSpeedType=Track\n[Clear]\nTrack=100%"));
    const result=exerciseRulesRelease(ini,art,"Indigo","VAN","Ochre");
    expect(result.vehicle).toBe("VAN");expect(result.target.x).toBe(result.original.x+2);
    expect(result.hp).toBe(40);expect(result.tick).toBeGreaterThan(1);
});

test("do not silently skip a registered reference with no vehicle definition", () => {
    const {parsed:p}=testRules("PARTIAL,VAN","[VehicleTypes]\n99=PARTIAL");
    expect(p.baseUnitCandidates).toEqual(["PARTIAL","VAN"]);
    expect(p.baseUnitDiagnostics).toEqual([{code:"MISSING_BASE_UNIT_SECTION",section:"General",key:"BaseUnit",id:"PARTIAL"}]);
    expect(p.hasObject("PARTIAL",ObjectType.Vehicle)).toBe(false);
});
