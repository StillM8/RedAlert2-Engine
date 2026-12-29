import { describe, expect, test } from "bun:test";
import { IniFile } from "@/data/IniFile";
import { resolvePackageProfile, resolveInstalledPackageProfile, readPackageProfileDeclaration, mergePackageProfileDeclarations, PackageProfileError } from "@/content/PackageProfile";

describe("generic package profile descriptor", () => {
    test("old packages retain filename detection and valid base-only declarations", () => {
        expect(resolvePackageProfile({}, "ra2")).toEqual({baseProfile:"ra2",runtimeProfile:"ra2",extensions:[]});
        expect(resolvePackageProfile({}, "mental-omega")).toEqual({baseProfile:"yr",runtimeProfile:"mental-omega",extensions:["ares"]});
        expect(resolvePackageProfile({baseProfile:"yr"}, "mental-omega")).toEqual({baseProfile:"yr",runtimeProfile:"mental-omega",extensions:["ares"]});
        expect(resolvePackageProfile({baseProfile:"YR"}, "ra2")).toEqual({baseProfile:"yr",runtimeProfile:"yr",extensions:[]});
        expect(resolveInstalledPackageProfile({schemaVersion:1,id:"fixture",name:"Fixture",baseProfile:"yr"}, "fixture"))
            .toEqual({baseProfile:"yr",runtimeProfile:"yr",extensions:[]});
    });
    test("explicit aliases and declarations are data-only and normalized", () => {
        expect(resolvePackageProfile({baseProfile:"yr", runtimeProfile:"YR", profileId:"yr",profile:" yr ",
            extensions:["PHOBOS","Custom.1","phobos"]}, "ra2"))
            .toEqual({baseProfile:"yr",runtimeProfile:"yr",extensions:["phobos","custom.1"]});
        expect(resolvePackageProfile(readPackageProfileDeclaration(new IniFile("[General]\nExtensions=\n").getSection("General")), "ra2"))
            .toEqual({baseProfile:"ra2",runtimeProfile:"ra2",extensions:[]});
        expect(resolvePackageProfile(mergePackageProfileDeclarations({baseProfile:"yr",runtimeProfile:"yr",extensions:["a"]},
            {extensions:undefined},{extensions:["custom"]}), "ra2"))
            .toEqual({baseProfile:"yr",runtimeProfile:"yr",extensions:["custom"]});
        // Requiring expansion data while using RA2 is a valid stronger base requirement.
        expect(resolvePackageProfile({baseProfile:"yr",runtimeProfile:"ra2"})).toEqual({baseProfile:"yr",runtimeProfile:"ra2",extensions:[]});
    });
    test.each([
        [{runtimeProfile:"unregistered"}, "invalid-runtime"],
        [{runtimeProfile:"constructor"}, "invalid-runtime"],
        [{runtimeProfile:"__proto__"}, "invalid-runtime"],
        [{runtimeProfile:null}, "invalid-runtime"],
        [{profile:"yr",runtimeProfile:"ra2"}, "conflicting-runtime"],
        [{baseProfile:"unknown"}, "invalid-base"],
        [{runtimeProfile:"yr",baseProfile:"ra2"}, "base-mismatch"],
        [{extensions:"ares"}, "invalid-extensions"],
        [{extensions:[""]}, "invalid-extensions"],
        [{extensions:["../dll"]}, "invalid-extensions"],
    ] as const)("invalid explicit descriptor %j is rejected before fallback", (declaration, issue) => {
        try { resolvePackageProfile(declaration, "ra2"); throw new Error("unexpected success"); }
        catch (error) { expect(error).toBeInstanceOf(PackageProfileError); expect((error as PackageProfileError).issue).toBe(issue); }
    });
});

test("all localized metadata issues are user-readable; no raw declarations are reflected", async () => {
    const { Strings } = await import("@/data/Strings");
    const { packageProfileIssueText, rejectedPackageText } = await import("@/gui/screen/mainMenu/modSel/ModProfileDiagnostics");
    for (const name of ["en-US","zh-CN"]) {
        const data=await Bun.file(new URL(`../../../public/res/locale/${name}.json`,import.meta.url)).json();
        const strings=new Strings(data);
        for (const issue of ["invalid-record","unsupported-schema","id-mismatch","invalid-base","invalid-runtime",
            "conflicting-runtime","base-mismatch","missing-profile","invalid-extensions"] as const) {
            expect(packageProfileIssueText(strings,issue)).not.toMatch(/^GUI:/i);
            expect(rejectedPackageText(strings,{modId:"fixture",issue})).toContain("fixture");
        }
    }
});
