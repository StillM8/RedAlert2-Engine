import { expect, test } from "bun:test";
import { IniFile } from "@/data/IniFile";
import { IniParser } from "@/data/IniParser";
import { VirtualFile } from "@/data/vfs/VirtualFile";
import { MapManifest } from "@/engine/MapManifest";
import type { GameModeEntry } from "@/game/ini/GameModes";

const requested = ["Basic", "Waypoints"];
const standard = { mapFilter: "standard" } as GameModeEntry;
const noBases = { mapFilter: "no bases" } as GameModeEntry;
const encode = (v: string) => new TextEncoder().encode(v);
const read = (ini: IniFile, section: string) => {
    const resolved = ini.getSection(section);
    return resolved && { name: resolved.name, entries: [...resolved.entries] };
};
const project = (text: string) => {
    const raw = new IniParser().parseSelectedSections(text, requested);
    expect(Object.keys(raw).every(name => requested.some(section => name.toLowerCase() === section.toLowerCase()))).toBe(true);
    const selected = new IniFile().fromJson(raw);
    const full = new IniFile(text);
    for (const section of requested) expect(read(selected, section)).toEqual(read(full, section));
    return selected;
};
const manifest = (text: string) => {
    const bytes = encode(text);
    const file = VirtualFile.fromBytes(bytes, "Nested/Maps/Metadata.MAP");
    const parsed = new MapManifest().fromMapFile(file, [standard, noBases]);
    expect(file.getBytes()).toEqual(bytes);
    return parsed;
};

for (const ending of ["\n", "\r\n", "\r"]) test(`selected metadata uses canonical header/comment boundaries with ${JSON.stringify(ending)} line endings`, () => {
    const text = [
        "Name=Root not available", "; [Basic]", "# [Waypoints]", "[Unrelated]", "Name=Value with [Basic]",
        "  \t[ bAsIc ] // header comment", "Name=Canonical ; value comment", "Official=yes", "GameMode=STANDARD,No Bases",
        "  [BasicMore] ; distinct section", "Name=Wrong", "[WaypointsMore]", "0=9999", "1=9999",
        " [wAyPoInTs] # header comment", "0=19019", "1=26026", "9=9999", "  [Other]", "2=9999",
    ].join(ending);
    const selected = project(text);
    expect(selected.getSection("Basic")?.getString("Name")).toBe("Canonical");
    expect([...selected.getSection("Waypoints")!.entries.keys()]).toEqual(["0", "1", "9"]);
    expect(selected.getOrderedSections().map(s => s.name.toLowerCase())).toEqual(["basic", "waypoints"]);
    expect(manifest(text)).toMatchObject({fileName:"Nested/Maps/Metadata.MAP",uiName:"NOSTR:Canonical",maxSlots:2,official:true,gameModes:[standard,noBases]});
});

test("repeated exact and mixed-case sections preserve the canonical full parser's merge and key ordering", () => {
    const text = `[BaSiC]\nName=First\nValues[]=one\n[Unrelated]\nName=Not admitted\n[basic]\nName=Second\nValues[]=two\n[BaSiC]\nName=Third\nValues[]=three\n[WayPoints]\n0=19019\n[Other]\n1=9999\n[waypoints]\n0=26026\n[WayPoints]\n1=27027\n`;
    const selected = project(text);
    const full = new IniFile(text), basic = full.getSection("Basic")!, points = full.getSection("Waypoints")!;
    // The normal IniFile merges case variants in its existing section insertion
    // order; do not invent a different last-header-wins policy here.
    expect(read(selected, "Basic")).toEqual(read(full, "Basic"));
    expect(read(selected, "Waypoints")).toEqual(read(full, "Waypoints"));
    const result = manifest(text);
    expect(result.uiName).toBe(`NOSTR:${basic.getString("Name")}`);
    expect(result.maxSlots).toBe([...points.entries.keys()].filter(k => Number(k) < 8).length);
});

test("malformed headers, comment decoys and similar section names never create a Basic section", () => {
    const text = `[Other]\n; [Basic]\n# [Basic]\nName=literal [Basic]\n[BasicExtra]\nName=not Basic\n[Basic] trailing invalid text\nName=not a header\n[Waypoints]\n0=19019\n1=26026\n`;
    const selected = project(text);
    expect(selected.getSection("Basic")).toBeUndefined();
    expect(() => manifest(text)).toThrow(/missing the \[Basic\] section content/);
});

test("malformed header-like keys and missing Waypoints retain existing parser and slot behavior", () => {
    const text = `[Basic]\nName=Before\n[Broken] trailing text\nName=After\n[WaypointsMore]\n0=19019\n1=26026\n`;
    const selected = project(text);
    expect(selected.getSection("Basic")?.getString("Name")).toBe("After");
    expect(selected.getSection("Waypoints")).toBeUndefined();
    expect(manifest(text)).toMatchObject({uiName:"NOSTR:After",maxSlots:0,official:false,gameModes:[standard]});
});

test("large unrelated map packs are not materialized as selected sections and do not leak metadata", () => {
    const payload = "A".repeat(1024 * 1024);
    const text = `[IsoMapPack5]\n1=${payload}\nName=Decoy\n[Basic]\nName=Authored\n[OverlayPack]\n1=${payload}\n2=1111\n[Waypoints]\n0=19019\n[PreviewPack]\n0=${payload}\n[Waypoints]\n1=26026\n`;
    const selected = project(text);
    expect(selected.getOrderedSections().map(s => s.name)).toEqual(["Basic", "Waypoints"]);
    expect(selected.getSection("IsoMapPack5")).toBeUndefined();
    expect(selected.getSection("OverlayPack")).toBeUndefined();
    expect(selected.getSection("PreviewPack")).toBeUndefined();
    expect(manifest(text)).toMatchObject({uiName:"NOSTR:Authored",maxSlots:2,gameModes:[standard]});
});
