import type { NpatchEdition } from "@/extensions/npatch/Edition";
import { startNpatchDeathEffectScenario } from "@/test/helpers/NpatchDeathEffectScenario";

export function startNpatchEnemyTargetingScenario(edition:NpatchEdition, disallow:boolean|undefined, allowAllies=true, fallback=false, registered=false) {
    const overlay=`[MultiplayerDialogSettings]
AlliesAllowed=yes
[SingleWH]
${disallow===undefined?"":"DoesntAffectEnemies="+(disallow?"yes":"no")}
CellSpread=2
PercentAtMax=1
AffectsAllies=${allowAllies?"yes":"no"}
${registered?"[Warheads]\n1=SingleWH":""}
${fallback?`[VAN]
Secondary=TestAlternate
[TestAlternate]
Damage=4
ROF=600
Range=9
Speed=100
Projectile=Instant
Warhead=DAMAGE`:""}`;
    return startNpatchDeathEffectScenario(edition,"infantry",undefined,false,3,{rulesOverlay:overlay,alliedWitness:true});
}
