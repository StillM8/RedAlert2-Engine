import { IniSourceLoader } from "@/engine/IniSourceLoader";
import { createMentalOmegaVfs } from "../../../scripts/mental-omega-content";

const installRoot = "/mnt/misc/Games/Red Alerts/RA2 MO";
const { vfs } = createMentalOmegaVfs(installRoot);
const loader = new IniSourceLoader(vfs);
const rules = loader.loadEffectiveIni("rulesmo.ini");
const art = loader.loadEffectiveIni("artmo.ini");

function scan(ini: any, keys: string[]) {
  for (const section of ini.ini.getOrderedSections()) {
    for (const key of keys) {
      const v = section.entries.get(key);
      if (v !== undefined) {
        console.log(`[${section.name}] ${key} = ${Array.isArray(v) ? v.join(",") : v}`);
      }
    }
  }
}
console.log("=== ART: cameo keys ===");
scan(art, ["CameoPCX", "AltCameoPCX", "SidebarPCX"]);
console.log("=== RULES: insignia ===");
scan(rules, ["Insignia", "Insignia.Rookie", "Insignia.Veteran", "Insignia.Elite", "InsigniaFrame", "InsigniaFrame.Rookie", "InsigniaFrame.Veteran", "InsigniaFrame.Elite", "Insignia.ShowEnemy"]);
console.log("=== RULES: particles ===");
scan(rules, ["DamageSparks", "DamageSmokeParticleSystems", "DamageSparksParticleSystems"]);
console.log("=== RULES: firestorm ===");
scan(rules, ["Firestorm.Wall", "SubjectToFirestorm", "IgnoresFirestorm"]);
console.log("=== RULES: veteran abilities ===");
const va = new Map<string,number>();
for (const section of rules.ini.getOrderedSections()) {
  const v = section.entries.get("VeteranAbilities");
  const e = section.entries.get("EliteAbilities");
  if (v !== undefined) { const s = String(Array.isArray(v)?v[0]:v); va.set(`V:${s}`, (va.get(`V:${s}`) ?? 0) + 1); }
  if (e !== undefined) { const s = String(Array.isArray(e)?e[0]:e); va.set(`E:${s}`, (va.get(`E:${s}`) ?? 0) + 1); }
}
for (const [k, v] of va) console.log(k, "count=", v);
