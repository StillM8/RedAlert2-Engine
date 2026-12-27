import type { NpatchEdition } from "./Edition";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";

/** Extended #169 F19: an authored AircraftType Explodes=yes bypasses falling
 * wreck behavior for an airborne destruction. Other edition/ground/crate-rank
 * effects retain their existing routes. Keep the crash trait installed for
 * separate non-lethal-hit mechanisms (docking, EMP, flight housekeeping).
 */
export function npatchImmediateAirborneDeath(edition: NpatchEdition | undefined, object: {
    isAircraft?(): boolean;
    zone?: ZoneType;
    rules?: { explodes?: boolean };
}): boolean {
    return edition === "extended-169" && object.isAircraft?.() === true &&
        object.zone === ZoneType.Air && object.rules?.explodes === true;
}
