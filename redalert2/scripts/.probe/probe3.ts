import { IniSourceLoader } from "@/engine/IniSourceLoader";
import { createMentalOmegaVfs } from "../../../scripts/mental-omega-content";

const installRoot = "/mnt/misc/Games/Red Alerts/RA2 MO";
const { vfs } = createMentalOmegaVfs(installRoot);
const loader = new IniSourceLoader(vfs);
const art = loader.loadEffectiveIni("artmo.ini");
const names = ["giicon.pcx", "giuico.pcx", "htnkicon.pcx", "htnkuico.pcx"];
for (const n of names) {
  console.log(n, "exists:", vfs.fileExists(n));
}
// how many art sections have CameoPCX
let count = 0;
const missing: string[] = [];
for (const section of art.ini.getOrderedSections()) {
  const v = section.entries.get("CameoPCX");
  if (v !== undefined) {
    count++;
    const s = Array.isArray(v) ? String(v[0]) : String(v);
    if (!vfs.fileExists(s)) missing.push(`${section.name}:${s}`);
  }
}
console.log("sections with CameoPCX:", count, "missing files:", missing.length);
console.log(missing.slice(0, 20).join("\n"));
