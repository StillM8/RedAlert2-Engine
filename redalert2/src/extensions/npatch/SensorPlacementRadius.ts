import type { NpatchEdition } from "./Edition";

/** #169 B53: the already-requested sensor-array placement radius is the
 * actual cloak detection sight, not the unrelated cloak-generator radius.
 * Preserve explicit Antares radius and ordinary non-array rules. */
export function getNpatchSensorPlacementRadius(edition: NpatchEdition | undefined, rules: any): number | undefined {
    if (edition !== "extended-169" || rules?.sensorArray !== true ||
        !Number.isFinite(rules.sensorsSight) || rules.sensorsSight <= 0 ||
        Number.isFinite(rules.aresAntaresType?.radialIndicatorRadius)) return;
    if (rules.hasRadialIndicator || rules.primary) return rules.sensorsSight;
}
