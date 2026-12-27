import { DeathType } from "@/game/gameobject/common/DeathType";
import { BuildStatus } from "@/game/gameobject/Building";
import { GameSpeed } from "@/game/GameSpeed";
import { NotifyTick } from "@/game/gameobject/trait/interface/NotifyTick";
import { fnv32aStrings } from "@/util/math";

/** Ares defaults civilian occupiable structures and types refusing ordinary
 * C4 to sabotage immunity; an explicit override wins. */
export function isAresBuildingSabotagable(buildingRules: {
    canC4?: boolean;
    canBeOccupied?: boolean;
    techLevel?: number;
    aresBuilding?: { immuneToSaboteurs?: boolean };
} | undefined): boolean {
    if (!buildingRules) return false;
    const civOccupiable = !!buildingRules.canBeOccupied && buildingRules.techLevel === -1;
    const defaultSabotagable = !!buildingRules.canC4 && !civOccupiable;
    return !(buildingRules.aresBuilding?.immuneToSaboteurs ?? !defaultSabotagable);
}

/** Agent/spy action is separate; conflicting combinations are documented
 * unsupported. The ordinary C4 ability includes veterancy grants. */
export function requestsAresSabotage(unit: any): boolean {
    return !!unit?.isInfantry?.() && !!unit.rules?.saboteur && !unit.rules.agent;
}
export function hasAresSabotageCharge(building: any): boolean {
    return !!building?.traits?.find?.(AresSabotageChargeTrait)?.hasCharge();
}
export function canAresSabotage(unit: any, building: any, game: any): boolean {
    if (!requestsAresSabotage(unit) || !unit.isSpawned || unit.isDestroyed || unit.isDisposed ||
        !unit.rules.infiltrate || unit.rules.occupier ||
        unit.rules.vehicleThief || unit.rules.canDrive || unit.c4 || unit.rules.c4) return false;
    return !!building?.isBuilding?.() && building.isSpawned &&
        !building.isDestroyed && !building.isDisposed &&
        !game.areFriendly(unit, building) &&
        building.buildStatus !== BuildStatus.BuildDown &&
        !building.invulnerableTrait?.isActive?.() &&
        !building.warpedOutTrait?.isActive?.() &&
        isAresBuildingSabotagable(building.rules) &&
        !!building.traits?.find?.(AresSabotageChargeTrait) &&
        !building.c4ChargeTrait?.hasCharge?.() && !hasAresSabotageCharge(building);
}

interface SabotageState {
    version: 1;
    remaining: number;
    playerIndex: number | null;
}

/** A separate charge slot allows an explicitly sabotageable CanC4=no
 * building to be targeted without exposing the ordinary C4 attack cursor.
 * The infiltrator is consumed on entry; only its house is needed at expiry. */
export class AresSabotageChargeTrait {
    readonly deterministicStateKey = "ares-sabotage-charge";
    private remaining = 0;
    private attacker?: any;

    arm(attacker: any, ticks: number): boolean {
        if (this.hasCharge()) return false;
        this.attacker = attacker;
        this.remaining = ticks;
        return true;
    }
    hasCharge(): boolean { return this.remaining > 0; }
    [NotifyTick.onTick](target: any, game: any): void {
        if (this.remaining <= 0) return;
        if (--this.remaining !== 0) return;
        const player = this.attacker;
        this.attacker = undefined;
        if (target.isDestroyed || target.isDisposed || target.invulnerableTrait?.isActive?.()) return;
        if (target.cabHutTrait) target.cabHutTrait.demolishBridge(game, { player });
        else {
            target.deathType = DeathType.Demolish;
            game.destroyObject(target, { player }, true);
        }
    }
    captureState(): SabotageState {
        return { version: 1, remaining: this.remaining, playerIndex: this.attacker?.playerListIndex ?? null };
    }
    restoreState(state: unknown, context: {resolvePlayerByIndex?(index:number):any} = {}): void {
        const value = state as SabotageState;
        if (value?.version !== 1 || !Number.isSafeInteger(value.remaining) || value.remaining < 0 ||
            (value.remaining === 0 && value.playerIndex !== null) ||
            (value.remaining > 0 && (!Number.isSafeInteger(value.playerIndex) || value.playerIndex < 0))) {
            throw Error("Invalid Ares sabotage charge state");
        }
        const player = value.playerIndex === null ? undefined : context.resolvePlayerByIndex?.(value.playerIndex);
        if (value.playerIndex !== null && !player) throw Error("Unresolved Ares sabotage attribution");
        this.remaining = value.remaining;
        this.attacker = player;
    }
    getHash(): number {
        return fnv32aStrings([this.deterministicStateKey, this.remaining, this.attacker?.playerListIndex ?? -1]);
    }
}

export function applyAresSabotage(saboteur: any, building: any, game: any): boolean {
    if (!canAresSabotage(saboteur, building, game)) return false;
    const delay = Math.floor(60 * game.rules.combatDamage.c4Delay * GameSpeed.BASE_TICKS_PER_SECOND);
    const ticks = Number.isSafeInteger(delay) && delay > 0 ? delay : 1;
    return building.traits.find(AresSabotageChargeTrait).arm(saboteur.owner, ticks);
}
