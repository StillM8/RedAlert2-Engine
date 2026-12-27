import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { OrderType } from "@/game/order/OrderType";
import { rules, solidOverlayPack } from "@/test/helpers/AuthoredRelayContent";
import { startAuthoredNpatchSkirmish } from "@/test/helpers/AuthoredNpatchSkirmish";
import type { NpatchEdition } from "@/extensions/npatch/Edition";

// Feed actual player orders to the solo turn loop. Neither ownership, XP,
// target health nor the capture relationship is written by the test.
export function startNpatchMindControlScenario(ratio?: string, edition: NpatchEdition = "extended-169",
                subjectTrainable = true, permanentCapture = false, controllerTrainable = true) {
    const cfg = rules.clone();
    cfg.mergeWith(new IniFile(`[General]
VeteranRatio=100
${ratio === undefined ? "" : "MindControllerGainExperienceRatio=" + ratio}
[MECHANIC]
Engineer=no
Sight=9
Primary=TestControl
Trainable=${controllerTrainable ? "yes" : "no"}
Cost=110
CanPassiveAquire=no
[ControlWH]
MindControl=yes
MindControl.Permanent=${permanentCapture ? "yes" : "no"}
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
[TestControl]
Range=9
ROF=600
Damage=1
Speed=100
Projectile=TESTSHOT
Warhead=ControlWH
[TESTSHOT]
Inviso=yes
AG=yes
[VAN]
Primary=TestGun
Cost=120
ROT=10
Turret=yes
Sight=9
IsSelectableCombatant=yes
CanPassiveAquire=no
Trainable=${subjectTrainable ? "yes" : "no"}
[TestGun]
Range=9
ROF=600
Damage=25
Speed=100
Projectile=TESTSHOT
Warhead=DAMAGE
[DEPOT]
Strength=10
Cost=1200`));
    const map = new MapFile().fromString(`[Basic]
Name=Authored capture and kill
MultiplayerOnly=yes
[Map]
Size=0,0,24,24
LocalSize=2,3,19,18
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=19019
1=26026
[Structures]
0=Amber,DEPOT,256,27,22,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Amber,VAN,256,23,22,0,Guard,None,0,0,0,0,0,0
[Infantry]
0=Blue,MECHANIC,256,21,22,1,Guard,0,None,0,0,0,0,0`);
    const {game,local,actions,turns} = startAuthoredNpatchSkirmish(cfg,map,edition);
    const objects = game.world.getAllObjects() as any[];
    const subject = objects.find(x=>x.name==="VAN" && x.owner.name==="Amber");
    const controller = objects.find(x=>x.name==="MECHANIC" && x.owner===local);
    const target = objects.find(x=>x.name==="DEPOT" && x.owner.name==="Amber");
    return {
        read: () => ({
            controlled: subject.owner === local,
            linked: subject.mindControllableTrait?.getController() === controller,
            defeated: target.isDestroyed,
            xp: [controller, subject].map(unit => unit.veteranTrait?.captureState()?.xp ?? 0),
            tick: game.currentTick,
        }),
        capture: () => actions.orderUnits([controller.id], OrderType.Attack, subject.id),
        attack: () => actions.orderUnits([subject.id], OrderType.Attack, target.id),
        step: () => turns.doGameTurn(game.currentTick * turns.getTurnMillis()),
        dispose() { turns.dispose(); game.dispose(); },
    };
}
