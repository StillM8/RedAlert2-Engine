import { describe, expect, test } from "bun:test";
import { ArmorRegistry, canUseArmorVersus, parseAresWarheadVerses } from "@/extensions/ares/AresArmor";
import { IniFile } from "@/data/IniFile";
import { ArmorType } from "@/game/type/ArmorType";

describe("Ares armor targeting", () => {
    test("honors the documented 0%, 1%, and 2% acquisition gates", () => {
        const ini = new IniFile(`
[WH0]
Versus.magic=0%

[WH1]
Versus.magic=1%

[WH2]
Versus.magic=2%
`);
        const registry = new ArmorRegistry();
        const magic = registry.register("magic");
        const parsed0 = parseAresWarheadVerses(ini.getSection("WH0")!, registry);
        const parsed1 = parseAresWarheadVerses(ini.getSection("WH1")!, registry);
        const parsed2 = parseAresWarheadVerses(ini.getSection("WH2")!, registry);

        expect(canUseArmorVersus(parsed0.verses, parsed0.behavior, magic, { forceFire: true })).toBe(false);
        expect(canUseArmorVersus(parsed0.verses, parsed0.behavior, magic, { retaliate: true })).toBe(false);
        expect(canUseArmorVersus(parsed0.verses, parsed0.behavior, magic, { passiveAcquire: true })).toBe(false);

        expect(canUseArmorVersus(parsed1.verses, parsed1.behavior, magic, { forceFire: true })).toBe(true);
        expect(canUseArmorVersus(parsed1.verses, parsed1.behavior, magic, { retaliate: true })).toBe(false);
        expect(canUseArmorVersus(parsed1.verses, parsed1.behavior, magic, { passiveAcquire: true })).toBe(false);

        expect(canUseArmorVersus(parsed2.verses, parsed2.behavior, magic, { retaliate: true })).toBe(true);
        expect(canUseArmorVersus(parsed2.verses, parsed2.behavior, magic, { passiveAcquire: true })).toBe(false);
    });

    test("ignores a Versus entry that names an undeclared armour", () => {
        // A Versus entry for an armour the content never declared must not be
        // applied to some other armour. Resolving it to the "none" armour
        // overwrote the real none verse, so a warhead that ignored
        // everything ended up with a wrong damage multiplier against it.
        const ini = new IniFile(`
[WarheadWithUnknownVersus]
Verses="100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%"
Versus.not_an_armour=-50%
`);
        const registry = new ArmorRegistry();
        const parsed = parseAresWarheadVerses(ini.getSection("WarheadWithUnknownVersus")!, registry);

        // The declared Verses array still applies to every vanilla armour.
        expect(parsed.verses.get(ArmorType.None)).toBe(1);
        expect(parsed.verses.get(ArmorType.Medium)).toBe(1);
        // And the unknown name changed nothing.
        expect([...parsed.verses.values()].every((value) => value === 1)).toBe(true);
    });

    test("allows an explicit zero-damage targetability override", () => {
        const ini = new IniFile(`
[IceBlast]
Versus.magic=0%
Versus.magic.ForceFire=yes
Versus.magic.Retaliate=yes
Versus.magic.PassiveAcquire=yes
`);
        const registry = new ArmorRegistry();
        const magic = registry.register("magic");
        const parsed = parseAresWarheadVerses(ini.getSection("IceBlast")!, registry);

        expect(canUseArmorVersus(parsed.verses, parsed.behavior, magic, { forceFire: true })).toBe(true);
        expect(canUseArmorVersus(parsed.verses, parsed.behavior, magic, { retaliate: true })).toBe(true);
        expect(canUseArmorVersus(parsed.verses, parsed.behavior, magic, { passiveAcquire: true })).toBe(true);
    });
});


test("named verses establish defaults before explicit case-insensitive flags; unrelated armor retains inherited values",()=>{
    const ini=new IniFile(`[ArmorTypes]
mist=steel
paper=steel
[Probe]
Verses=100%,100%,100%,100%,100%,100%,100%,2%,100%,100%,100%
vErSuS.MIST.PaSsIvEaCqUiRe=no
Versus.mist.Retaliate=yes
Versus.mist=0%
Versus.mist.ForceFire=yes`);
    const registry=ArmorRegistry.fromIni(ini),parsed=parseAresWarheadVerses(ini.getSection("Probe")!,registry);
    const mist=registry.resolve("mist"),paper=registry.resolve("paper");
    expect(parsed.verses.get(mist)).toBe(0);
    expect(parsed.behavior.get(mist)).toEqual({forceFire:true,retaliate:true,passiveAcquire:false});
    expect(parsed.verses.get(paper)).toBe(0.02);
    expect(parsed.behavior.get(paper)).toEqual({forceFire:true,retaliate:true,passiveAcquire:false});
    expect(parsed.verses.get(ArmorType.Steel)).toBe(0.02);
    expect(parsed.behavior.get(ArmorType.Steel)).toEqual(parsed.behavior.get(paper));
});

test("one enabled named mode at zero never changes other requested-mode gates or negative efficiency",()=>{
 const registry=new ArmorRegistry();const magic=registry.register("magic");
 const section=new IniFile(`[Modes]
Versus.magic=0%
Versus.magic.ForceFire=no
Versus.magic.PassiveAcquire=yes
Versus.magic.Retaliate=yes`).getSection("Modes")!;
 const parsed=parseAresWarheadVerses(section,registry);
 const {verses,behavior}=parsed;
 expect(canUseArmorVersus(verses,behavior,magic,{passiveAcquire:true})).toBe(true);
 expect(canUseArmorVersus(verses,behavior,magic,{retaliate:true})).toBe(true);
 expect(canUseArmorVersus(verses,behavior,magic,{passiveAcquire:true,retaliate:true})).toBe(true);
 expect(canUseArmorVersus(verses,behavior,magic,{forceFire:true,passiveAcquire:true})).toBe(false);
 expect(canUseArmorVersus(verses,behavior,magic,{})).toBe(false);
 section.set("Versus.magic","-50%");
 const neg=parseAresWarheadVerses(section,registry);
 expect(canUseArmorVersus(neg.verses,neg.behavior,magic,{passiveAcquire:true})).toBe(false);
 expect(canUseArmorVersus(neg.verses,neg.behavior,magic,{retaliate:true})).toBe(false);
});
