import { IniSourceLoader } from "@/engine/IniSourceLoader";
import { createMentalOmegaVfs } from "../../../scripts/mental-omega-content";

const installRoot = "/mnt/misc/Games/Red Alerts/RA2 MO";
const { vfs } = createMentalOmegaVfs(installRoot);
const loader = new IniSourceLoader(vfs);
const art = loader.loadEffectiveIni("artmo.ini");
for (const name of ["GI", "E1", "HTNK", "WEEDGUY"]) {
  const s = art.ini.getSection(name);
  console.log(`--- [${name}] ---`);
  if (!s) { console.log("  (missing)"); continue; }
  for (const [k, v] of s.entries) {
    const t = Array.isArray(v) ? v.join(",") : String(v);
    if (t.length > 60) continue;
    console.log(`  ${k} = ${t}`);
  }
}
