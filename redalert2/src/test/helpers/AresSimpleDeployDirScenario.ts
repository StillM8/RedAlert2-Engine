import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { EventType } from "@/game/event/EventType";
import { OrderType } from "@/game/order/OrderType";
import { art, rules, solidOverlayPack } from "./AuthoredRelayContent";
import { startAuthoredNpatchSkirmish } from "./AuthoredNpatchSkirmish";

export type SimpleDeployDirCase = "omitted" | "direction-no-animation" |
    "direction-empty-animation" | "direction-animation" | "direction-land-control" |
    "phobos-selected" | "npatch-selected";

/** A stationary, map-authored ordinary ground vehicle. DeploySelected enters
 * the actual solo order queue; no direction, task, deploy or clock injection.
 * A DeployingAnim declaration is not a claim that a renderer played it. */
export function runAresSimpleDeployDir(mode: SimpleDeployDirCase) {
    const direction = mode === "omitted" ? "" : "DeployDir=0";
    const animation = mode === "direction-animation" ? "DeployingAnim=PHASEART" :
        mode === "direction-empty-animation" ? "DeployingAnim=" : "";
    const config = rules.clone().mergeWith(new IniFile(`[VehicleTypes]
1=TURNPROBE
[TURNPROBE]
Strength=200
Armor=steel
Cost=120
TechLevel=-1
Owner=Indigo,Ochre
Speed=6
ROT=10
Sight=5
SpeedType=Track
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
IsSimpleDeployer=yes
DeployToLand=${mode === "direction-land-control" ? "yes" : "no"}
${direction}
${animation}
[Animations]
0=PHASEART
[Clear]
Track=100%
Foot=100%`));
    const graphics = art.clone().mergeWith(new IniFile("[TURNPROBE]\nVoxel=yes\n[PHASEART]\nStart=0\nEnd=5\nRate=60"));
    const map = new MapFile().fromString(`[Basic]
Name=Authored Ares simple deployment direction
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
0=Blue,DEPOT,256,20,20,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,27,22,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,TURNPROBE,256,22,22,64,Guard,None,0,0,0,0,0,0`);
    const { game, local, actions, turns } = startAuthoredNpatchSkirmish(config, map, mode==="npatch-selected" ? "extended-169" : "none", graphics, false,
        mode==="phobos-selected" ? "0.4.0.2" : "none");
    try {
        const unit = local.getOwnedObjects(true).find(o => o.name === "TURNPROBE") as any;
        if (!unit || !unit.deployerTrait || !unit.isVehicle() || unit.transportTrait || unit.rules.deploysInto) {
            throw Error("Ordinary vehicle fixture mismatch");
        }
        const step = () => turns.doGameTurn(game.currentTick * turns.getTurnMillis());
        const events: Array<{id: number; tick: number; type: string; facing: number}> = [];
        const denials: number[] = [];
        game.events.subscribe(EventType.UnitDeployUndeploy, (e: any) => {
            if (e.unit !== unit) return;
            events.push({id: e.unit.id, tick: game.currentTick, type: e.deployType, facing: unit.direction});
        });
        game.events.subscribe(EventType.DeployNotAllowed, (e: any) => {
            if (e.target === unit) denials.push(game.currentTick);
        });
        for (let i=0; i<5; i++) step();
        const row = () => ({id: unit.id, owner: unit.owner.name, tile: [unit.tile.rx,unit.tile.ry],
            health: unit.healthTrait.getHitPoints(), direction: unit.direction,
            spawned: unit.isSpawned, deployed: unit.deployerTrait.isDeployed()});
        const before = row();
        if (before.direction === 0 || !Number.isFinite(before.direction) || before.deployed || !before.spawned)
            throw Error("Authored starting facing/deployment was not established");
        const deploy = (expected: number) => {
            actions.orderUnits([unit.id], OrderType.DeploySelected);
            for (let i=0; i<100 && events.length<expected; i++) step();
            if (events.length !== expected) throw Error("Real DeploySelected event timeout");
            for (let i=0; i<5; i++) step();
            return row();
        };
        const deployed=deploy(1), undeployed=deploy(2);
        return {before,deployed,undeployed,events,denials};
    } finally {
        turns.dispose(); game.dispose();
    }
}
