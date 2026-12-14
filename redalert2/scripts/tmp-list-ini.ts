import { createMentalOmegaVfs } from "../../scripts/mental-omega-content";
import { IniSourceLoader } from "../src/engine/IniSourceLoader";
const { vfs } = createMentalOmegaVfs("/mnt/misc/Games/Red Alerts/RA2 MO");
const loader = new IniSourceLoader(vfs);
for (const name of ["mapsmo03.mix", "maps01.mix", "mapsmd03.mix", "multimo.mix", "expandmo99.mix"]) {
  try {
    const entries = await vfs.listEntries?.(name);
    console.log(`${name}: ${JSON.stringify(entries)?.slice(0, 400)}`);
  } catch (e) { console.log(`${name}: ${String(e).slice(0, 80)}`); }
}
