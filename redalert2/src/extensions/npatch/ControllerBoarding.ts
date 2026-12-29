import type { NpatchEdition } from "./Edition";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";

/** #169 B61's narrow ordinary ground-infantry vehicle entry exception.
 * Being the victim of another controller remains an independent veto. */
export function allowsNpatchControllerBoarding(edition: NpatchEdition | undefined, unit: any, host: any): boolean {
    return edition === "extended-169" && unit?.isInfantry?.() === true &&
        host?.isVehicle?.() === true && unit.zone === ZoneType.Ground &&
        host.zone === ZoneType.Ground && !unit.onBridge && !host.onBridge;
}
