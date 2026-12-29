import { IniSourceLoader } from "@/engine/IniSourceLoader";
import { createMentalOmegaVfs } from "../../../scripts/mental-omega-content";

const installRoot = "/mnt/misc/Games/Red Alerts/RA2 MO";
const { vfs } = createMentalOmegaVfs(installRoot);
const loader = new IniSourceLoader(vfs);
const rules = loader.loadEffectiveIni("rulesmo.ini");

console.log("=== General section ===");
const gen = rules.ini.getSection("General");
if (gen) for (const [k,v] of gen.entries) {
  const t = Array.isArray(v)? v.join(",") : String(v);
  console.log(`  ${k} = ${t.slice(0,100)}`);
}
console.log("=== ParticleSystems list ===");
const ps = rules.ini.getSection("ParticleSystems");
if (ps) for (const [k,v] of ps.entries) console.log(`  ${k} = ${v}`);
console.log("=== Particles list ===");
const pt = rules.ini.getSection("Particles");
if (pt) for (const [k,v] of pt.entries) console.log(`  ${k} = ${v}`);
console.log("=== DamageParticleSystems authored anywhere ===");
for (const section of rules.ini.getOrderedSections()) {
  for (const key of ["DamageParticleSystems","DamageSmokeParticleSystems","DamageSparksParticleSystems","DamageSparks"]) {
    const v = section.entries.get(key);
    if (v !== undefined) console.log(`  [${section.name}] ${key} = ${Array.isArray(v)?v.join(","):v}`);
  }
}
console.log("=== Firestorm.Wall sections + SubjectToFirestorm ===");
for (const section of rules.ini.getOrderedSections()) {
  for (const key of ["Firestorm.Wall","SubjectToFirestorm"]) {
    const v = section.entries.get(key);
    if (v !== undefined) console.log(`  [${section.name}] ${key} = ${Array.isArray(v)?v.join(","):v}`);
  }
}
