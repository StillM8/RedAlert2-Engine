/** Distinct authored symbolic unit power feedback, not a simulation modifier.
 * The #169 F03 manual labels legacy EMP onset ActivateSound and recovery
 * DeactivateSound. Preserve that stated pairing; the B20 robot-specific
 * inactive/load example is handled separately. Never resolve a real sample.
 */
export function resolveNpatchPowerCue(game: any, target: any, key: "ActivateSound" | "DeactivateSound"): string | undefined {
    if (game?.rules?.npatchEdition !== "extended-169" || game.rules.phobosEdition !== "none" ||
        !target?.isUnit?.() || !target.isSpawned || target.isDestroyed || target.isDisposed || target.isCrashing) return undefined;
    const type = target.rules?.ini;
    const raw = type?.has(key) ? type.getString(key) : game.rules.getIni()?.getSection("AudioVisual")?.getString(key);
    const sound = typeof raw === "string" ? raw.trim() : "";
    return sound && sound.toLowerCase() !== "none" ? sound : undefined;
}
