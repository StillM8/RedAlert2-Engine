import type { NpatchEdition } from "./Edition";

/** #169 §3.15 is an instance rule: the carrier-controlled child is not a
 * player selection target. A generally valid aircraft type, or an ordinary
 * aircraft present on the map, is not proof of a live spawn relationship. */
export function isNpatchLinkedAircraft(edition: NpatchEdition | undefined, unit: {
    isAircraft?: () => boolean; spawnLinkTrait?: {getParent?: () => unknown};
} | undefined): boolean {
    return edition === "extended-169" && !!unit?.isAircraft?.() && !!unit.spawnLinkTrait?.getParent?.();
}
