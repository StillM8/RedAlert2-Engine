import { IniFile } from "@/data/IniFile";
import { startOpenTransportScenario } from "@/test/helpers/OpenTransportScenario";

export function shieldLimitsEncounter(poolRules: string, warheadRules = "", initial = 30) {
    return startOpenTransportScenario("default", new IniFile(`[ShieldTypes]
0=Barrier
[Barrier]
Strength=30
InitialStrength=${initial}
Armor=light
${poolRules}
[DEPOT]
ShieldType=Barrier
Armor=steel
[OwnShot]
ROF=40
Damage=40
[DAMAGE]
Verses=100%,100%,100%,50%,100%,100%,100%,100%,100%,100%,100%
${warheadRules}`));
}
