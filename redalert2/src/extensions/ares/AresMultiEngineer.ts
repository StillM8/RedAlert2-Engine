import { BuildStatus } from "@/game/gameobject/Building";

// Eligibility (capturable, enemy, engineer) is checked by the order/task.
// This is their shared decision for an otherwise eligible hostile building.
export type EngineerBuildingAction =
    | { kind: "none" }
    | { kind: "capture" }
    | { kind: "damage"; amount: number };

interface EngineerTarget {
    initialFactoryOwnerId?: string | null;
    buildStatus?: BuildStatus;
    isDestroyed?: boolean;
    isDisposed?: boolean;
    isCrashing?: boolean;
    warpedOutTrait?: { isActive(): boolean };
    healthTrait: { getHitPoints(): number; getMaxHitPoints(): number };
}
interface EngineerContext {
    gameOpts: { multiEngineer: boolean };
    rules: {
        general: { engineerCaptureLevel: number; engineerDamage: number; engineerAlwaysCaptureTech: boolean };
        getCountry(id: string): { isMultiplayerPassive: boolean };
    };
}

function originallyMultiplayerPassive(game: EngineerContext, target: EngineerTarget): boolean {
    const id = target.initialFactoryOwnerId;
    if (!id) return false; // Unknown is not a tech structure; never infer from its current owner.
    try { return game.rules.getCountry(id)?.isMultiplayerPassive === true; }
    catch { return false; } // A legacy save can refer to a country no longer present.
}

export function getEngineerBuildingAction(game: EngineerContext, target: EngineerTarget): EngineerBuildingAction {
    if (target.isDestroyed || target.isDisposed || target.isCrashing || target.buildStatus === BuildStatus.BuildDown ||
        target.warpedOutTrait?.isActive?.()) return { kind: "none" };
    const maxHp = target.healthTrait.getMaxHitPoints();
    const hp = target.healthTrait.getHitPoints();
    if (!(maxHp > 0 && hp > 0)) return { kind: "none" };
    if (!game.gameOpts.multiEngineer) return { kind: "capture" };
    const rules = game.rules.general;
    if (rules.engineerAlwaysCaptureTech && originallyMultiplayerPassive(game, target)) return { kind: "capture" };
    if (hp / maxHp <= rules.engineerCaptureLevel) return { kind: "capture" };
    // Ares uses ceil(strength * fraction), not a percentage of the remaining
    // HP or a floor that forces the next engineer to capture a survivor.
    return rules.engineerDamage > 0
        ? { kind: "damage", amount: Math.ceil(maxHp * rules.engineerDamage) }
        : { kind: "none" };
}
