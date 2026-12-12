import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import {
    parseAresChronoPrisonTechno,
    parseAresChronoPrisonWeapon,
} from "@/extensions/ares/AresChronoPrisons";

describe("Ares Chrono Prison / Abductor normalization", () => {
    test("parses documented weapon and techno settings case-insensitively", () => {
        const weapon = new IniSection("AbductingWeapon");
        weapon.set("ABDUCTOR", "yes");
        weapon.set("abductor.temporal", "true");
        weapon.set("Abductor.Anim", "ContainmentAnim");
        weapon.set("Abductor.ChangeOwner", "1");
        weapon.set("Abductor.AbductBelowPercent", "75%");
        weapon.set("Abductor.MaxHealth", "1250");

        const techno = new IniSection("AbductableUnit");
        techno.set("PASSENGERTURRET", "on");
        techno.set("ImmuneToAbduction", "false");

        expect(parseAresChronoPrisonWeapon(weapon)).toEqual({
            abductor: true,
            temporal: true,
            animation: "ContainmentAnim",
            changeOwner: true,
            abductBelowPercent: 0.75,
            maxHealth: 1250,
        });
        expect(parseAresChronoPrisonTechno(techno)).toEqual({
            passengerTurret: true,
            immuneToAbduction: false,
        });
    });

    test("carries no Chrono Prison payload when the settings are absent", () => {
        // Content that authors none of the Chrono Prison keys must not carry
        // a Chrono Prison payload at all. Vanilla RA2/YR rules have no such
        // keys, and a payload full of default-false flags would make vanilla
        // content indistinguishable from Ares content that merely left the
        // flags unset.
        expect(parseAresChronoPrisonWeapon(new IniSection("PlainWeapon"))).toBeUndefined();
        expect(parseAresChronoPrisonTechno(new IniSection("PlainTechno"))).toBeUndefined();
    });

    test("uses Ares documented defaults when a related key is present", () => {
        // Once the feature is authored, the documented defaults apply to the
        // keys the author left out.
        const weapon = new IniSection("PartialWeapon");
        weapon.set("Abductor", "yes");
        expect(parseAresChronoPrisonWeapon(weapon)).toEqual({
            abductor: true,
            temporal: false,
            animation: undefined,
            changeOwner: false,
            abductBelowPercent: 1,
            maxHealth: 0,
        });

        const techno = new IniSection("PartialTechno");
        techno.set("ImmuneToAbduction", "yes");
        expect(parseAresChronoPrisonTechno(techno)).toEqual({
            passengerTurret: false,
            immuneToAbduction: true,
        });
    });

    test("falls back safely for malformed booleans, percentages, and health", () => {
        const section = new IniSection("Malformed");
        section.set("Abductor", "sometimes");
        section.set("Abductor.Temporal", "nope");
        section.set("Abductor.AbductBelowPercent", "125%");
        section.set("Abductor.MaxHealth", "12.5");
        section.set("PassengerTurret", "maybe");
        section.set("ImmuneToAbduction", "unknown");

        expect(parseAresChronoPrisonWeapon(section)).toEqual({
            abductor: false,
            temporal: false,
            animation: undefined,
            changeOwner: false,
            abductBelowPercent: 1,
            maxHealth: 0,
        });
        expect(parseAresChronoPrisonTechno(section)).toEqual({
            passengerTurret: false,
            immuneToAbduction: false,
        });
    });

    test("accepts normalized fractions but does not reinterpret bare percentages", () => {
        const section = new IniSection("Fractions");
        section.set("Abductor.AbductBelowPercent", "0.25");
        expect(parseAresChronoPrisonWeapon(section).abductBelowPercent).toBe(0.25);

        section.set("Abductor.AbductBelowPercent", "25");
        expect(parseAresChronoPrisonWeapon(section).abductBelowPercent).toBe(1);
    });
});
