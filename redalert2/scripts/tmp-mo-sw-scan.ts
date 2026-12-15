import { createMentalOmegaVfs } from "../../scripts/mental-omega-content";
import { IniSourceLoader } from "../src/engine/IniSourceLoader";
const install = "/mnt/misc/Games/Red Alerts/RA2 MO";
const { vfs } = createMentalOmegaVfs(install);
const loader = new IniSourceLoader(vfs);
const effective = loader.loadEffectiveIni("rulesmo.ini");
if (!effective) { console.log("not loadable"); process.exit(0); }
// All superweapon sections and the keys they author
const swSections: string[] = [];
for (const section of effective.ini.getOrderedSections()) {
    const t = section.getString("Type");
    if (t) swSections.push(section.name);
}
console.log("superweapon sections:", swSections.length);
// Which keys appear across those sections
const counts = new Map<string, number>();
for (const section of effective.ini.getOrderedSections()) {
    if (!swSections.includes(section.name)) continue;
    for (const key of section.entries.keys()) {
        counts.set(key, (counts.get(key) ?? 0) + 1);
    }
}
console.log("keys across SW sections:");
for (const [k, v] of [...counts.entries()].sort((a,b)=>b[1]-a[1])) console.log(`  ${v}  ${k}`);
