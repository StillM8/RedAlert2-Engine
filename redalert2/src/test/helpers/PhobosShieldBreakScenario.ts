import {IniFile} from "@/data/IniFile";
import {startOpenTransportScenario} from "@/test/helpers/OpenTransportScenario";
export function shieldBreakEncounter(effects:string, damage=8, verses="100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%"){
    return startOpenTransportScenario("default",new IniFile(`[ShieldTypes]
0=Barrier
[Barrier]
Strength=30
Respawn=50%
Respawn.Rate=.01
Armor=light
[DEPOT]
ShieldType=Barrier
Armor=steel
[OwnShot]
ROF=300
Damage=${damage}
[DAMAGE]
Shield.Break=yes
Verses=${verses}
${effects}`));
}
