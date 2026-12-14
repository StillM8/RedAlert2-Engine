/**
 * TEMPORARY (not for commit): how much real content uses the Antares keys
 * the engine still does not read?
 */
import { createMentalOmegaVfs } from "../../scripts/mental-omega-content";
import { IniSourceLoader } from "../src/engine/IniSourceLoader";

const install = process.argv[2] ?? "/mnt/misc/Games/Red Alerts/RA2 MO";
const REMAINING = [
    "VoiceAirstrikeAttack", "VoiceAirstrikeAbort", "ForceShield.Modifier", "Missile",
    "Refinery.UseStorage", "SensorArray.Warn", "Drain.Local", "Drain.Amount",
    "Smoke.Anim", "Smoke.ChanceRed", "Smoke.ChanceDead", "BulletDamage",
    "PercentDamage", "AICanDisabletime", "AICanDigIn", "AIPickupHacker", "AIVeech",
];

const { vfs } = createMentalOmegaVfs(install);
const loader = new IniSourceLoader(vfs);

for (const iniName of ["rulesmo.ini", "artmo.ini", "uimd.ini", "aimo.ini"]) {
    const effective = loader.loadEffectiveIni(iniName);
    if (!effective) {
        console.log(`${iniName}: not loadable`);
        continue;
    }
    const counts = new Map<string, number>();
    const samples = new Map<string, string[]>();
    for (const section of effective.ini.getOrderedSections()) {
        for (const key of section.entries.keys()) {
            const lower = key.toLowerCase();
            for (const candidate of REMAINING) {
                if (lower === candidate.toLowerCase()) {
                    counts.set(candidate, (counts.get(candidate) ?? 0) + 1);
                    if (!samples.has(candidate)) samples.set(candidate, []);
                    if (samples.get(candidate)!.length < 3) samples.get(candidate)!.push(section.name);
                }
            }
        }
    }
    console.log(`\n${iniName}:`);
    if (counts.size === 0) {
        console.log("  (none of the remaining keys are used here)");
    }
    for (const [key, count] of [...counts.entries()].sort((a, b) => b[1] - a[1])) {
        console.log(`  ${String(count).padStart(5)}  ${key.padEnd(26)} e.g. [${samples.get(key)!.join(", ")}]`);
    }
}
