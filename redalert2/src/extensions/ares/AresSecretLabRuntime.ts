import { ObjectType } from "@/engine/type/ObjectType";
import { TriggerAnimEvent } from "@/game/event/TriggerAnimEvent";
import { ObjectType as ObjectTypeEnum } from "@/engine/type/ObjectType";
import { TriggerEvaEvent } from "@/game/event/TriggerEvaEvent";
import { findDeliveryTile, discardUnspawnedObject } from "@/game/superweapon/UnitDeliveryEffect";
import { fnv32aStrings } from "@/util/math";
import {
    getAresSecretLabDefaultBoonMoney,
    isAresSecretLabHouseEligible,
    sortAresSecretLabBoons,
    type AresSecretLabBoon,
    type AresSecretLabRules,
} from "@/extensions/ares/AresSecretLabs";
import {
    getAresSecretLabPresentationHash,
    resolveAresSecretLabPresentation,
    resolveAresSecretLabRevealPresentation,
    type AresSecretLabPresentation,
} from "@/extensions/ares/AresSecretLabPresentation";

/**
 * Per-world bookkeeping for explicitly opted-in historical engine payouts.
 *
 * The payout is rolled from the shared PRNG, so it is canonical state: a peer
 * that rolled a different boon must be detectable. `nextBoonSerial` keeps
 * payouts distinct even when two labs grant the identical boon in sequence, and
 * the granted set is captured so a resumed save does not re-roll.
 */
export interface AresSecretLabGrant {
    serial: number;
    buildingId: number;
    ownerIndex: number;
    boonId: string;
    /**
     * Whether the payout actually reached the house. The roll is canonical
     * either way, so a delivery that found no placement cell still consumes a
     * PRNG value; recording the outcome keeps a silently dropped boon visible
     * instead of looking like a successful payout.
     */
    delivered: boolean;
    /**
     * The presentation the payout emitted.
     *
     * The selection is captured with the grant so a resumed game shows the
     * same lab animation and sound as the save it came from.
     */
    presentation?: AresSecretLabPresentation;
}

export interface AresSecretLabState {
    version: 1;
    nextBoonSerial: number;
    grants: AresSecretLabGrant[];
}

const ARES_SECRET_LAB_STATE_VERSION = 1 as const;

function houseTokensOf(player: any): string[] {
    return [
        player?.houseName,
        player?.mapHouse?.name,
        player?.mapHouse?.sectionName,
        player?.name,
        player?.country?.id,
        player?.country?.name,
    ].filter((token): token is string => typeof token === "string" && token.trim().length > 0);
}

function boonObjectType(boon: AresSecretLabBoon): ObjectType | undefined {
    switch (boon.kind) {
        case "infantry":
            return ObjectTypeEnum.Infantry;
        case "vehicle":
            return ObjectTypeEnum.Vehicle;
        case "aircraft":
            return ObjectTypeEnum.Aircraft;
        case "building":
            return ObjectTypeEnum.Building;
        case "unit":
            // `Unit` is kind-agnostic; resolve from rules rather than guessing.
            return undefined;
        default:
            return undefined;
    }
}

export class AresSecretLabService {
    private readonly game: any;
    private nextBoonSerial = 1;
    private readonly granted = new Map<number, AresSecretLabGrant>();

    constructor(game: any) {
        this.game = game;
    }

    /** True when this building may pay out for the given house. */
    isEligible(rules: AresSecretLabRules | undefined, building: any, owner: any): boolean {
        if (!rules || !building || !owner) return false;
        if (!building.isBuilding?.() || building.isDestroyed) return false;
        if (building.rules?.secretLab !== true && rules.boons.length === 0) return false;
        return isAresSecretLabHouseEligible(rules, houseTokensOf(owner));
    }

    /**
     * Roll and deliver one payout. Eligibility is enforced here as well as by
     * the caller so a future call site cannot bypass the house restriction; the
     * roll happens before any delivery attempt so the PRNG sequence does not
     * depend on whether the delivery succeeded.
     */
    grant(rules: AresSecretLabRules, building: any, owner: any): AresSecretLabGrant | undefined {
        if (!this.isEligible(rules, building, owner)) {
            return undefined;
        }
        const boons = sortAresSecretLabBoons(rules.boons);
        if (boons.length === 0) {
            return undefined;
        }
        const index = this.game.generateRandomInt(0, boons.length - 1);
        const boon = boons[index];
        const serial = this.nextBoonSerial++;
        const grant: AresSecretLabGrant = {
            serial,
            buildingId: building.id,
            ownerIndex: owner.playerListIndex ?? -1,
            boonId: boon.id,
            delivered: false,
        };
        grant.delivered = this.deliver(boon, building, owner);
        grant.presentation = grant.delivered
            ? this.presentationFor(boon, building)
            : undefined;
        if (grant.presentation) {
            this.present(grant.presentation, building, owner);
        }
        this.granted.set(serial, grant);
        return grant;
    }

    /**
     * The presentation a payout emits.
     *
     * The reveal boon uncovers the map and gets the reveal presentation; every
     * other boon gets the ordinary lab presentation.
     */
    private presentationFor(
        boon: AresSecretLabBoon,
        building: any,
    ): AresSecretLabPresentation {
        const authored = this.game.rules?.general?.secretLabPresentation;
        if (boon.kind === "reveal") {
            return resolveAresSecretLabRevealPresentation(authored ?? {});
        }
        return resolveAresSecretLabPresentation(authored ?? {});
    }

    private deliver(boon: AresSecretLabBoon, building: any, owner: any): boolean {
        if (boon.kind === "money") {
            const amount = Number.isFinite(boon.number)
                ? Math.floor(boon.number as number)
                : getAresSecretLabDefaultBoonMoney();
            owner.credits += amount;
            return true;
        }
        if (boon.kind === "reveal") {
            // Ares reveals the map for the capturer. Delegate to the canonical
            // shroud owner so visibility/discovery bookkeeping stays intact.
            const shroud = this.game.mapShroudTrait;
            if (typeof shroud?.revealAllForPlayer === "function") {
                shroud.revealAllForPlayer(owner);
            } else {
                shroud?.getPlayerShroud?.(owner)?.revealAll?.();
            }
            return typeof shroud?.getPlayerShroud === "function"
                ? !!shroud.getPlayerShroud(owner)
                : true;
        }
        if (boon.kind === "veterancy") {
            // A veterancy boon promotes every unit the house owns to the
            // requested rank. The rank is the engine's own scale: 0 is plain,
            // 1 is veteran and 2 is elite.
            const rank = Number.isFinite(boon.number)
                ? Math.max(0, Math.min(2, Math.floor(boon.number as number)))
                : 1;
            const promoted = this.promoteHouseUnits(owner, rank);
            return promoted > 0;
        }
        const type = this.resolveBoonType(boon);
        if (type === undefined) {
            return false;
        }
        const name = boon.argument;
        let rules: any;
        try {
            rules = this.game.rules.getObject(name, type);
        }
        catch {
            return false;
        }
        if (!rules) {
            return false;
        }
        let object: any;
        try {
            object = this.game.createUnitForPlayer(rules, owner);
        }
        catch {
            return false;
        }
        if (!object) {
            return false;
        }
        const tile = findDeliveryTile(this.game, object, building.centerTile ?? building.tile);
        if (!tile) {
            discardUnspawnedObject(object);
            return false;
        }
        this.game.spawnObject(object, tile);
        if (rules.veterancy !== undefined) {
            object.veteranTrait?.gainExperience?.(3);
        }
        return true;
    }

    /**
     * Promote the house's units to a rank.
     *
     * A veterancy boon is the secret lab's way of handing the house a
     * promotion. The units are visited in a stable order (by object id) so
     * the promotion is deterministic across peers.
     */
    private promoteHouseUnits(owner: any, rank: number): number {
        const objects = this.game.world?.getAllObjects?.() ?? [];
        let promoted = 0;
        const owned = objects
            .filter((object: any) => object?.owner === owner && object?.isTechno?.() === true)
            .sort((left: any, right: any) => (left.id ?? 0) - (right.id ?? 0));
        for (const object of owned) {
            const trait = object.veteranTrait;
            if (!trait || typeof trait.promoteToRank !== "function") {
                continue;
            }
            if ((object.veteranLevel ?? 0) >= rank) {
                continue;
            }
            trait.promoteToRank(rank);
            promoted++;
        }
        return promoted;
    }

    private resolveBoonType(boon: AresSecretLabBoon): ObjectType | undefined {
        const explicit = boonObjectType(boon);
        if (explicit !== undefined) {
            return explicit;
        }
        if (boon.kind !== "unit") {
            return undefined;
        }
        for (const type of [ObjectTypeEnum.Infantry, ObjectTypeEnum.Vehicle, ObjectTypeEnum.Aircraft, ObjectTypeEnum.Building]) {
            try {
                if (this.game.rules.getObject(boon.argument, type)) {
                    return type;
                }
            }
            catch {
                // Try the next object kind.
            }
        }
        return undefined;
    }

    private announce(animation: string, building: any, owner: any, payload: string): void {
        this.game.events?.dispatch?.(new TriggerAnimEvent(
            animation,
            building.centerTile ?? building.tile,
            undefined,
            owner,
            building,
        ));
    }

    /**
     * Emit the payout's presentation.
     *
     * The animation plays on the lab and the sound announces the payout. The
     * reveal boon plays the same flourish but also announces the map reveal,
     * so the player can tell a lab that paid money from a lab that paid
     * information.
     */
    private present(presentation: AresSecretLabPresentation | undefined, building: any, owner: any): void {
        if (!presentation) {
            return;
        }
        const tile = building.centerTile ?? building.tile;
        if (presentation.animation) {
            this.game.events?.dispatch?.(new TriggerAnimEvent(
                presentation.animation,
                tile,
                undefined,
                owner,
                building,
            ));
        }
        if (presentation.sound) {
            this.game.events?.dispatch?.(new TriggerEvaEvent(presentation.sound, owner));
        }
    }

    captureState(): AresSecretLabState {
        return {
            version: ARES_SECRET_LAB_STATE_VERSION,
            nextBoonSerial: this.nextBoonSerial,
            grants: [...this.granted.values()].sort((left, right) => left.serial - right.serial),
        };
    }

    validateState(state: unknown): AresSecretLabState {
        if (!state || typeof state !== "object" ||
            (state as any).version !== ARES_SECRET_LAB_STATE_VERSION ||
            !Number.isSafeInteger((state as any).nextBoonSerial) ||
            (state as any).nextBoonSerial < 1 ||
            !Array.isArray((state as any).grants)) {
            throw new Error("Invalid Ares secret lab state");
        }
        const serials = new Set<number>();
        for (const grant of (state as any).grants as AresSecretLabGrant[]) {
            if (!grant || !Number.isSafeInteger(grant.serial) || grant.serial < 1 ||
                serials.has(grant.serial) ||
                !Number.isSafeInteger(grant.buildingId) ||
                !Number.isSafeInteger(grant.ownerIndex) ||
                typeof grant.boonId !== "string" || !grant.boonId ||
                typeof grant.delivered !== "boolean") {
                throw new Error("Invalid Ares secret lab grant");
            }
            if (grant.presentation !== undefined) {
                const presentation = grant.presentation as any;
                if (!presentation || typeof presentation !== "object" ||
                    (presentation.animation !== undefined && typeof presentation.animation !== "string") ||
                    (presentation.sound !== undefined && typeof presentation.sound !== "string")) {
                    throw new Error("Invalid Ares secret lab grant presentation");
                }
            }
            serials.add(grant.serial);
        }
        return state as AresSecretLabState;
    }

    restoreState(state: unknown, options: { strict?: boolean } = {}): void {
        const parsed = this.validateState(state);
        if (options.strict === true) {
            for (const grant of parsed.grants) {
                let building: any;
                try {
                    building = this.game.world?.getObjectById?.(grant.buildingId);
                }
                catch {
                    building = undefined;
                }
                if (!building) {
                    throw new Error(
                        `Cannot restore Ares secret lab grant ${grant.serial}: building ${grant.buildingId} is unresolved`,
                    );
                }
            }
        }
        this.nextBoonSerial = parsed.nextBoonSerial;
        this.granted.clear();
        for (const grant of parsed.grants) {
            this.granted.set(grant.serial, { ...grant });
        }
    }

    getHash(): number {
        return fnv32aStrings([
            "AresSecretLabService",
            this.nextBoonSerial,
            ...[...this.granted.values()]
                .sort((left, right) => left.serial - right.serial)
                .flatMap(grant => [
                    grant.serial,
                    grant.buildingId,
                    grant.ownerIndex,
                    grant.boonId,
                    grant.delivered ? 1 : 0,
                    // The presentation selection is part of what a save
                    // carries, so a divergence in it is a divergence in the
                    // canonical fingerprint.
                    grant.presentation
                        ? getAresSecretLabPresentationHash(grant.presentation)
                        : 0,
                ]),
        ]);
    }

    dispose(): void {
        this.granted.clear();
    }
}
