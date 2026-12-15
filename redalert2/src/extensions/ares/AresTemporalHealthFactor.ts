/**
 * Antares 3.0p1 `Temporal.HealthFactor`.
 *
 * Antares scales the temporal erase duration by how much of the victim's
 * health is already missing: a healthy victim takes the full time to erase,
 * while a wounded one is erased faster. The reference is the Antares 3.0p1
 * `src/Ext/Techno/Hooks.Temporal.cpp` (`TemporalClass_Fire_HealthFactor`).
 *
 * Antares computes:
 *
 *     factor    = (1 - health / maximum) * Temporal.HealthFactor
 *     duration  = (1 - factor) * (10 * strength)
 *
 * with a floor of one frame. Without the key the erase takes the full
 * duration, so vanilla content is unaffected.
 */

export function resolveAresTemporalEraseTicks(
    baseTicks: number,
    healthFactor: number | undefined,
    currentHealth: number,
    maximumHealth: number,
): number {
    const base = Number.isFinite(baseTicks) ? baseTicks : 0;
    if (healthFactor === undefined || !Number.isFinite(healthFactor) || healthFactor === 0) {
        return base;
    }
    const maximum = Number.isFinite(maximumHealth) && maximumHealth > 0 ? maximumHealth : 0;
    if (maximum <= 0) {
        return base;
    }
    const health = Number.isFinite(currentHealth) ? Math.max(0, Math.min(currentHealth, maximum)) : maximum;
    const missing = 1 - health / maximum;
    const factor = missing * healthFactor;
    const duration = (1 - factor) * base;
    return duration > 1 ? Math.trunc(duration) : 1;
}
