import { IniFile } from "@/data/IniFile";
import { startOpenTransportScenario } from "@/test/helpers/OpenTransportScenario";
export function shieldRecovery(options:string,damage=8,initial=30){
    return startOpenTransportScenario("default",new IniFile(`[ShieldTypes]
0=Barrier
[Barrier]
Strength=30
InitialStrength=${initial}
Armor=steel
${options}
[DEPOT]
ShieldType=Barrier
Armor=steel
[OwnShot]
Damage=${damage}
ROF=300`));
}
