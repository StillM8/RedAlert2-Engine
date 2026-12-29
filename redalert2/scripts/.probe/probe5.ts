import { IniSourceLoader } from "@/engine/IniSourceLoader";
import { createMentalOmegaVfs } from "../../../scripts/mental-omega-content";

const installRoot = "/mnt/misc/Games/Red Alerts/RA2 MO";
const { vfs } = createMentalOmegaVfs(installRoot);
const loader = new IniSourceLoader(vfs);
const rules = loader.loadEffectiveIni("rulesmo.ini");
for (const name of ["SparkSys", "SmallGreySSys", "GasCloudSys", "FirestormSparkSys", "YellowSmallSys", "SmallIceSSys"]) {
  const s = rules.ini.getSection(name);
  console.log(`--- [${name}] ---`);
  if (!s) { console.log("  (missing)"); continue; }
  for (const [k,v] of s.entries) {
    const t = Array.isArray(v)? v.join(",") : String(v);
    console.log(`  ${k} = ${t.slice(0,90)}`);
  }
}
console.log("=== systems with BehavesLike ===");
const ps = rules.ini.getSection("ParticleSystems");
if (ps) {
  for (const v of ps.entries.values()) {
    const id = Array.isArray(v) ? String(v[0]) : String(v);
    const s = rules.ini.getSection(id);
    if (!s) { console.log(`  ${id}: (no section)`); continue; }
    const bl = s.entries.get("BehavesLike");
    if (bl !== undefined) console.log(`  ${id}: BehavesLike = ${Array.isArray(bl)?bl.join(","):bl}`);
  }
}
