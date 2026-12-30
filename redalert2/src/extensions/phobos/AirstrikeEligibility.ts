import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {LocomotorType} from "@/game/type/LocomotorType";
import {MovementZone} from "@/game/type/MovementZone";
import {SpeedType} from "@/game/type/SpeedType";

/** Stable Phobos building airstrike eligibility, not ordinary C4 placement.
 * Narrow the existing human combatant designator admission only. Unsupported
 * mixed, AI, nonstandard, malformed routes preserve the prior behavior. */
export function phobosAirstrikePermitted(source:any,target:any,game:any):boolean {
 if(game?.rules?.phobosEdition!=="0.4.0.2"||game.rules.npatchEdition!=="none"||
    !source?.isVehicle?.()||source.zone!==ZoneType.Ground||source.onBridge||source.owner?.isAi!==false||!source.owner?.isCombatant?.()||
    source.rules?.locomotor!==LocomotorType.Vehicle||source.rules?.movementZone!==MovementZone.Normal||source.rules?.speedType!==SpeedType.Track||
    source.rules?.naval||source.rules?.consideredAircraft||source.rules?.balloonHover||source.rules?.teleporter||source.rules?.organic||
    source.rules?.spawned||source.rules?.missileSpawn||source.transportTrait||source.gunnerTrait||source.deployerTrait||
    !source.airstrikeTrait||!source.rules?.airstrikeTeamType||
    !target?.isBuilding?.()||!target.owner?.isCombatant?.()||target.rules?.wall||
    typeof target.rules?.canC4!=="boolean"||typeof target.rules.ini?.get!=="function")return true;
 const raw=target.rules.ini.get("AllowAirstrike");
 if(raw===undefined||typeof raw==="string"&&!raw.trim())return target.rules.canC4;
 if(typeof raw!=="string")return true;
 const value=raw.trim().toLowerCase();
 if(["yes","true","1","on"].includes(value))return true;
 if(["no","false","0","off"].includes(value))return false;
 return true;
}
