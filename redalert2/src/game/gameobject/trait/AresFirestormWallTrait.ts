import { NotifySpawn } from "@/game/gameobject/trait/interface/NotifySpawn";
import { NotifyTick } from "@/game/gameobject/trait/interface/NotifyTick";
import { NotifyUnspawn } from "@/game/gameobject/trait/interface/NotifyUnspawn";
import { NotifyOwnerChange } from "@/game/gameobject/trait/interface/NotifyOwnerChange";
import {
    getAresFirestormConnectionMask,
    isAresActiveFirestormWall,
    isAresFirestormWall,
} from "@/extensions/ares/AresFirestorm";
import {
    ARES_FIRESTORM_IDLE_ANIM_FRAMES,
    createAresFirestormWallAnimState,
    getAresFirestormWallAnimHash,
    shouldHoldAresFirestormActiveAnim,
    shouldSpawnAresFirestormIdleAnim,
    validateAresFirestormWallAnimState,
    type AresFirestormWallAnimState,
} from "@/extensions/ares/AresFirestormWallAnim";
import { Warhead } from "@/game/Warhead";
import { AresFirestormWallStateChangeEvent } from "@/game/event/AresFirestormWallStateChangeEvent";
import { TriggerAnimEvent } from "@/game/event/TriggerAnimEvent";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { fnv32aStrings } from "@/util/math";

export const ARES_FIRESTORM_WALL_STATE_VERSION = 3 as const;

/** Versioned state for the wall's last-known activation latch. */
export interface AresFirestormWallState {
    readonly version: typeof ARES_FIRESTORM_WALL_STATE_VERSION;
    /**
     * Last known active state. Derived from the charge-drain superweapon,
     * but the state-change event fires only on transitions, so the previous
     * value decides whether a dispatch happens after a snapshot restore.
     */
    readonly active: boolean;
    /**
     * The animation-slot state: which of the two authored animation slots the
     * wall currently holds. The state is canonical, because two peers that
     * disagree about it would show different walls.
     */
    readonly anim: AresFirestormWallAnimState;
}

/**
 * Runtime state for a BuildingType with Firestorm.Wall=yes.
 *
 * This is deliberately a normal building trait: the standalone engine does
 * not need Antares' map hooks to connect walls, maintain contact effects, or
 * keep the presentation-facing connection mask up to date.
 */
export class AresFirestormWallTrait implements NotifySpawn, NotifyUnspawn, NotifyOwnerChange, NotifyTick {
    readonly deterministicStateKey: string = "AresFirestormWallTrait";
    private active = false;
    /**
     * The animation slots the wall holds.
     *
     * Antares keeps the active animation in `BuildingAnimSlot::Special` and
     * the idle animation in `BuildingAnimSlot::SpecialTwo`. The engine has no
     * building animation slots, so the presence of each animation is tracked
     * here and the animation itself is dispatched as a transient effect.
     */
    private anim: AresFirestormWallAnimState = createAresFirestormWallAnimState();

    [NotifySpawn.onSpawn](building: any, game: any): void {
        this.updateActive(building, game);
        this.updateConnections(building, game.map);
        this.updateAnimations(building, game);
    }

    [NotifyUnspawn.onUnspawn](building: any, game: any): void {
        const neighbours = this.getNeighbours(building, game.map);
        building.firestormConnectionMask = 0;
        this.updateActive(building, game);
        this.updateAnimations(building, game);
        for (const neighbour of neighbours) {
            if (isAresFirestormWall(neighbour)) this.updateConnectionMask(neighbour, game.map);
        }
    }

    [NotifyOwnerChange.onChange](building: any, _oldOwner: any, game: any): void {
        // The owner has already changed when this hook runs. Recompute every
        // adjacent wall so former-owner sections lose stale connection bits.
        this.updateActive(building, game);
        this.updateConnections(building, game.map);
        this.updateAnimations(building, game);
    }

    [NotifyTick.onTick](building: any, game: any): void {
        this.updateActive(building, game);
        this.updateAnimations(building, game);
        if (!this.active) return;
        this.immolateVictims(building, game);
    }

    private updateActive(building: any, game: any): void {
        const active = isAresActiveFirestormWall(building);
        if (active === this.active) return;
        this.active = active;
        game.events.dispatch(new AresFirestormWallStateChangeEvent(building, active));
    }

    /**
     * Keep the two authored animation slots in step with the wall's state.
     *
     * The active animation follows the wall's activation: it exists while the
     * wall burns and is removed when the wall stops burning. The idle
     * animation is a periodic flourish on a wall that burns and is not part
     * of a straight section.
     *
     * Neither decision consumes the shared PRNG, so two lockstep peers always
     * agree on which walls carry which animation.
     */
    private updateAnimations(building: any, game: any): void {
        if (!isAresFirestormWall(building)) {
            return;
        }
        const connectionMask = typeof building.firestormConnectionMask === "number"
            ? building.firestormConnectionMask
            : 0;
        const wantsActive = shouldHoldAresFirestormActiveAnim(this.active, connectionMask);
        if (wantsActive !== this.anim.activeAnim) {
            this.anim = { ...this.anim, activeAnim: wantsActive };
            if (wantsActive) {
                this.dispatchAnim(game, building, game.rules?.audioVisual?.firestormActiveAnim);
            }
        }
        const frame = typeof game.currentTick === "number" ? game.currentTick : 0;
        if (!this.active) {
            if (this.anim.idleAnimUntilFrame !== 0) {
                this.anim = { ...this.anim, idleAnimUntilFrame: 0 };
            }
            return;
        }
        const holdsIdle = this.anim.idleAnimUntilFrame > frame;
        if (holdsIdle) {
            return;
        }
        const wantsIdle = shouldSpawnAresFirestormIdleAnim(
            this.active,
            connectionMask,
            frame,
            false,
        );
        if (!wantsIdle) {
            return;
        }
        this.anim = { ...this.anim, idleAnimUntilFrame: frame + ARES_FIRESTORM_IDLE_ANIM_FRAMES };
        this.dispatchAnim(game, building, game.rules?.audioVisual?.firestormIdleAnim);
    }

    /**
     * Dispatch one of the authored wall animations.
     *
     * An animation the content does not author is skipped: the wall then
     * simply has no flourish, which is what a ruleset without the animation
     * files looks like.
     */
    private dispatchAnim(game: any, building: any, animation: string | undefined): void {
        if (!animation || typeof animation !== "string" || animation.length === 0) {
            return;
        }
        const tile = building.centerTile ?? building.tile;
        if (!tile) {
            return;
        }
        game.events?.dispatch?.(new TriggerAnimEvent(
            animation,
            tile,
            undefined,
            building.owner,
            building,
        ));
    }

    getHash(): number {
        return fnv32aStrings([
            "AresFirestormWallTrait",
            this.active ? 1 : 0,
            getAresFirestormWallAnimHash(this.anim),
        ]);
    }

    serializeState(): AresFirestormWallState {
        return {
            version: ARES_FIRESTORM_WALL_STATE_VERSION,
            active: this.active,
            anim: { ...this.anim },
        };
    }

    /**
     * Replaces both fields only after the payload validates. An invalid
     * payload throws instead of mutating, so a corrupt snapshot cannot leave
     * the trait half-restored.
     */
    restoreState(state: unknown): void {
        if (typeof state !== "object" || state === null) {
            throw new Error("Invalid Ares Firestorm wall state: expected an object");
        }
        const candidate = state as Record<string, unknown>;
        if (candidate.version !== 1 && candidate.version !== 2 && candidate.version !== ARES_FIRESTORM_WALL_STATE_VERSION) {
            throw new Error(`Unsupported Ares Firestorm wall state version: ${String(candidate.version)}`);
        }
        if (typeof candidate.active !== "boolean") {
            throw new Error("Invalid Ares Firestorm wall state: active must be a boolean");
        }
        if (candidate.version === 1 || candidate.version === 2) {
            const cooldown = candidate.flickerCooldownTicks;
            if (!Number.isSafeInteger(cooldown) || (cooldown as number) < 0) {
                throw new Error("Invalid Ares Firestorm wall state: flickerCooldownTicks must be a non-negative integer");
            }
            if (candidate.version === 2) {
                const idleCooldown = candidate.idleFlickerCooldownTicks;
                if (!Number.isSafeInteger(idleCooldown) || (idleCooldown as number) < 0) {
                    throw new Error("Invalid Ares Firestorm wall state: idleFlickerCooldownTicks must be a non-negative integer");
                }
            }
        }
        // Version 3 carries the animation slots; the earlier versions did not
        // and therefore restore with both slots empty.
        const anim = candidate.version === ARES_FIRESTORM_WALL_STATE_VERSION
            ? validateAresFirestormWallAnimState(candidate.anim)
            : undefined;
        if (candidate.version === ARES_FIRESTORM_WALL_STATE_VERSION && anim === undefined) {
            throw new Error("Invalid Ares Firestorm wall state: anim must be a valid animation state");
        }
        this.active = candidate.active;
        this.anim = anim ?? createAresFirestormWallAnimState();
    }

    private updateConnections(building: any, map: any): void {
        if (!isAresFirestormWall(building)) {
            building.firestormConnectionMask = 0;
            return;
        }
        this.updateConnectionMask(building, map);
        for (const neighbour of this.getNeighbours(building, map)) {
            if (isAresFirestormWall(neighbour)) this.updateConnectionMask(neighbour, map);
        }
    }

    private updateConnectionMask(building: any, map: any): void {
        building.firestormConnectionMask = getAresFirestormConnectionMask(building, {
            getTileByMapCoords: (x: number, y: number) => map.tiles.getByMapCoords(x, y),
            getObjectsOnTile: (tile: any) => map.getObjectsOnTile(tile),
        });
    }

    private getNeighbours(building: any, map: any): any[] {
        if (!building?.tile) return [];
        const neighbours: any[] = [];
        for (const direction of [
            { x: 0, y: -1 },
            { x: 1, y: 0 },
            { x: 0, y: 1 },
            { x: -1, y: 0 },
        ]) {
            const tile = map.tiles.getByMapCoords(
                building.tile.rx + direction.x,
                building.tile.ry + direction.y,
            );
            if (!tile) continue;
            const tileNeighbours = map.getObjectsOnTile(tile).filter((object: any) =>
                object.isBuilding?.() &&
                isAresFirestormWall(object),
            );
            neighbours.push(...tileNeighbours);
        }
        return neighbours;
    }

    private immolateVictims(building: any, game: any): void {
        const tiles = game.map.tileOccupation.calculateTilesForGameObject(
            building.tile,
            building,
        );
        const affected = new Set<any>();
        for (const tile of tiles) {
            for (const object of game.map.getObjectsOnTile(tile)) {
                if (affected.has(object) || !this.isVictim(object, building)) continue;
                affected.add(object);
                this.immolateVictim(building, object, tile, game);
            }
        }
    }

    private isVictim(object: any, wall: any): boolean {
        return object !== wall &&
            object.isUnit?.() === true &&
            object.isBuilding?.() !== true &&
            object.isDestroyed !== true &&
            object.isCrashing !== true &&
            object.isSpawned !== false &&
            object.rules?.ignoresFirestorm !== true &&
            !!object.healthTrait;
    }

    private immolateVictim(wall: any, victim: any, tile: any, game: any): void {
        const warheadName = game.rules.combatDamage.firestormWarhead ||
            game.rules.combatDamage.c4Warhead;
        let warheadRules: any;
        try {
            warheadRules = game.rules.getWarhead(warheadName);
        }
        catch {
            console.warn(`Firestorm wall references missing warhead "${warheadName}"; contact effect skipped.`);
            return;
        }
        const warhead = new Warhead(warheadRules);
        const zone = victim.zone ?? game.map.getTileZone(tile);
        if (!warhead.canDamage(victim, tile, zone)) return;
        const damage = warhead.computeDamage(victim.healthTrait.getHitPoints(), victim, game);
        if (damage <= 0) return;
        warhead.inflictDamage(damage, victim, {
            player: wall.owner,
            obj: wall,
        } as any, game, true);
        const animation = zone === ZoneType.Air
            ? game.rules.audioVisual.firestormAirAnim
            : game.rules.audioVisual.firestormGroundAnim;
        if (animation) {
            game.events.dispatch(new TriggerAnimEvent(
                animation,
                tile,
                undefined,
                wall.owner,
                wall,
            ));
        }
    }
}
