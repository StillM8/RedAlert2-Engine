import { describe, expect, test } from "bun:test";
import { BuildStatus } from "@/game/gameobject/Building";
import { countryStartSkirmish } from "../helpers/AresCountryStartSkirmish";

describe("the starting units of a skirmish", () => {
    test("the base unit is looked up among the vehicles", () => {
        const { blue } = countryStartSkirmish("", "", "", 0);
        expect(blue.units).toEqual(["VAN"]);
        expect(blue.yards).toEqual([]);
    });

    test("the construction yard of a country is looked up among the buildings", () => {
        const { blue } = countryStartSkirmish("StartInMultiplayer.WithConst=yes", "", "", 0);
        expect(blue.yards.map(({ name, status }) => [name, status])).toEqual([["INDIGOHQ", BuildStatus.Ready]]);
        expect(blue.units).toEqual([]);
    });
});
