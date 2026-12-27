import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { EventType } from "@/game/event/EventType";
import { OrderType } from "@/game/order/OrderType";
import { art, rules, solidOverlayPack } from "@/test/helpers/AuthoredRelayContent";
import { startAuthoredNpatchSkirmish } from "@/test/helpers/AuthoredNpatchSkirmish";
import type { NpatchEdition } from "@/extensions/npatch/Edition";

// A single-target hit destroys a unit next to a test building. Only the
// victim's own destruction effect can reach that building; neither is edited.
export function startNpatchDeathEffectScenario(
    edition:NpatchEdition, kind:"infantry"|"vehicle", suppress?:boolean, armedVictim=true, hit=25,
    extra: { rulesOverlay?:string; alliedWitness?:boolean } = {},
) {
    const config=rules.clone(), graphics=art.clone();
    config.mergeWith(new IniFile(`[VAN]
Primary=TestSingle
Sight=9
ROT=15
Turret=yes
CanPassiveAquire=no
[TestSingle]
Damage=${hit}
ROF=600
Range=9
Speed=100
Projectile=Instant
Warhead=SingleWH
[SingleWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
${suppress === undefined ? "" : "SuppressesInfantryDeathWeapon="+(suppress?"yes":"no")}
[Instant]
Inviso=yes
AG=yes
[VehicleTypes]
1=TESTVEH
[TESTVEH]
Speed=6
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Owner=Indigo,Ochre
Strength=10
Armor=steel
Explodes=${armedVictim?"yes":"no"}
DeathWeapon=TestDeath
[MECHANIC]
Strength=10
Engineer=no
Explodes=${armedVictim?"yes":"no"}
DeathWeapon=TestDeath
[TestDeath]
Damage=40
ROF=400
Range=5
Speed=100
Projectile=Instant
Warhead=AreaWH
[AreaWH]
CellSpread=2
PercentAtMax=1
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
[DEPOT]
Strength=100
`));
    if (extra.rulesOverlay) config.mergeWith(new IniFile(extra.rulesOverlay));
    graphics.mergeWith(new IniFile("[TESTVEH]\nVoxel=yes\n"));
    const map = new MapFile().fromString(`[Basic]
Name=Authored destruction effect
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
${extra.alliedWitness?"2=22030":""}
[Structures]
0=${extra.alliedWitness?"Azure":"Blue"},DEPOT,256,27,22,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,31,24,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,VAN,256,22,22,0,Guard,None,0,0,0,0,0,0
${kind==="vehicle"?"1=Amber,TESTVEH,256,26,22,0,Guard,None,0,0,0,0,0,0":""}
[Infantry]
${kind==="infantry"?"0=Amber,MECHANIC,256,26,22,1,Guard,0,None,0,0,0,0,0":""}`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(config,map,edition,graphics,extra.alliedWitness);
    const objects=game.world.getAllObjects() as any[];
    const shooter=objects.find(x=>x.name==="VAN"&&x.owner===local);
    const victim=objects.find(x=>x.name===(kind==="vehicle"?"TESTVEH":"MECHANIC")&&x.owner!==local);
    const witness=objects.find(x=>x.name==="DEPOT"&&x.owner.name===(extra.alliedWitness?"Azure":"Blue"));
    const fired:string[] = [];
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===shooter)fired.push(e.weapon.name);});
    return {
        read:()=>({tick:game.currentTick, dead:victim.isDestroyed, victimHealth:victim.healthTrait.getHitPoints(),
            witnessHealth:witness.healthTrait.getHitPoints(), shots:fired.slice(), allied:game.areFriendly(shooter,witness)}),
        ground:()=>actions.orderUnits([shooter.id],OrderType.ForceAttack,26,23),
        attack:()=>actions.orderUnits([shooter.id],OrderType.Attack,victim.id),
        step:()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis()),
        dispose(){ turns.dispose();game.dispose(); },
    };
}
