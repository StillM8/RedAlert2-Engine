import type { NpatchEdition } from "./Edition";
import {LocomotorType} from "@/game/type/LocomotorType";

/** #169 §3.21: an actual paralyzing parasite on a hover transport
 * prevents a passenger-issued embark order. General disabled movement,
 * ordinary infestation and other carrier locomotors are not this fix. */
export function isNpatchTrappedTransport(edition:NpatchEdition|undefined, host:any): boolean {
    const infestation=host?.parasiteableTrait;
    const parasite=infestation?.getParasite?.();
    return edition==="extended-169" && host?.isVehicle?.()===true &&
        !!host.transportTrait && host.rules?.locomotor===LocomotorType.Hover &&
        !!parasite && !parasite.isDestroyed && infestation.isParalyzed()===true;
}
