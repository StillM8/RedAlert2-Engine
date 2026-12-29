import { NotifyTick } from "./interface/NotifyTick";
import { AresSpotlightDetection, aresSpotlightDetections } from "@/extensions/ares/AresSpotlight";
import { AresSpotlightDiscoveryEvent } from "@/game/event/AresSpotlightDiscoveryEvent";

/**
 * The Ares spotlight.
 *
 * A TechnoType that authors `HasSpotlight=yes` carries a light cone that
 * reaches in front of the unit. An enemy inside the cone is uncovered for
 * the owner, and the owner's triggers are told about it, so the trigger
 * events 35 and 66 fire.
 *
 * The discovery is a discrete occurrence rather than a per-tick state: an
 * enemy that stays in the cone is found once, and the triggers that ask
 * "is it in the spotlight now" are answered by the live check.
 */
export class AresSpotlightTrait implements NotifyTick {
    readonly deterministicStateKey: string = "AresSpotlightTrait";
    /** The enemies the spotlight has found and not lost again. */
    private readonly found = new Set<number>();

    constructor(private readonly gameObject: any) {}

    /**
     * The enemies the spotlight uncovers this tick.
     *
     * An enemy that was already found is not found again until it leaves
     * the cone, so the discovery is an occurrence.
     */
    private detect(world: any): AresSpotlightDetection[] {
        const rules = this.gameObject?.rules?.aresSpotlight;
        if (!rules?.enabled) {
            return [];
        }
        const owner = this.gameObject?.owner;
        if (!owner) {
            return [];
        }
        // An enemy is a hostile Techno. The game's own hostility check
        // decides, so an ally is not uncovered by a friendly spotlight.
        const enemies = (world?.world?.getAllObjects?.() ?? []).filter((candidate: any) =>
            candidate?.isTechno?.() === true &&
            !!candidate.owner &&
            world?.areFriendly?.(this.gameObject, candidate) === false);
        const detections = aresSpotlightDetections(this.gameObject, enemies, this.found);
        // Anything that was found and is no longer in the cone is forgotten,
        // so it is found again when it comes back.
        const stillInside = new Set<number>();
        for (const enemy of enemies) {
            const detection = aresSpotlightDetections(this.gameObject, [enemy], new Set());
            if (detection.length > 0) {
                stillInside.add(enemy.id ?? 0);
            }
        }
        for (const id of [...this.found]) {
            if (!stillInside.has(id)) {
                this.found.delete(id);
            }
        }
        for (const detection of detections) {
            this.found.add(detection.enemy?.id ?? 0);
        }
        return detections;
    }

    [NotifyTick.onTick](_gameObject?: any, world?: any): void {
        if (!world) {
            return;
        }
        const detections = this.detect(world);
        for (const detection of detections) {
            world?.events?.dispatch?.(new AresSpotlightDiscoveryEvent(detection.owner, detection.enemy));
            // The enemy is uncovered for the owner, so the spotlight is
            // what the player sees it through.
            const shroud = world?.mapShroudTrait?.getPlayerShroud?.(detection.owner?.owner);
            shroud?.revealObject?.(detection.enemy);
        }
    }

    /** The state, for the save and the lockstep fingerprint. */
    captureState(): { version: 1; found: number[] } {
        return { version: 1, found: [...this.found].sort((a, b) => a - b) };
    }

    restoreState(state: unknown): void {
        if (!state || typeof state !== "object" || (state as any).version !== 1 ||
            !Array.isArray((state as any).found)) {
            throw new Error("Invalid Ares spotlight state");
        }
        this.found.clear();
        for (const id of (state as any).found as number[]) {
            if (!Number.isSafeInteger(id)) {
                throw new Error("Invalid Ares spotlight state");
            }
            this.found.add(id);
        }
    }

    getHash(): number {
        let hash = 0x811c9dc5;
        for (const id of [...this.found].sort((a, b) => a - b)) {
            hash ^= id & 0xff;
            hash += (hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24);
        }
        return hash >>> 0;
    }
}
