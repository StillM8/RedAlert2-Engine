import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { IniFile } from "@/data/IniFile";
import { MpDialogSettings } from "@/game/rules/MpDialogSettings";
import { PreferredHostOpts } from "@/gui/screen/mainMenu/lobby/PreferredHostOpts";

describe("PreferredHostOpts", () => {
    test("keeps normalized game speed in the local slider domain", () => {
        expect(new PreferredHostOpts().applyMpDialogSettings({ gameSpeed: 6 }).gameSpeed).toBe(6);
        expect(new PreferredHostOpts().applyMpDialogSettings({ gameSpeed: 3 }).gameSpeed).toBe(3);
    });

    test("honors native and mod-authored defaults through the bundled overrides", () => {
        const overlay = new IniFile(readFileSync(new URL("../../../public/res/rulescd.ini", import.meta.url),"utf8"));
        for (const [units, raw, crates, supers] of [[10,1,true,true],[3,4,false,false],[0,0,true,true]] as const) {
            const owned = new IniFile({MultiplayerDialogSettings:{
                UnitCount:String(units),GameSpeed:String(raw),Crates:crates?"yes":"no",SuperWeapons:supers?"yes":"no"}});
            owned.mergeWith(overlay);
            const normalized = new MpDialogSettings().readIni(owned.getSection("MultiplayerDialogSettings")!);
            const pref = new PreferredHostOpts().applyMpDialogSettings(normalized);
            expect([pref.unitCount,pref.gameSpeed,pref.cratesAppear,pref.superWeapons]).toEqual([units,6-raw,crates,supers]);
            expect(new PreferredHostOpts().unserialize(pref.serialize()).gameSpeed).toBe(pref.gameSpeed);
        }
        const missing = new MpDialogSettings().readIni(new IniFile({MultiplayerDialogSettings:{}}).getSection("MultiplayerDialogSettings")!);
        expect(missing.gameSpeed).toBeUndefined(); expect(new PreferredHostOpts().applyMpDialogSettings(missing).superWeapons).toBe(true);
    });
});
