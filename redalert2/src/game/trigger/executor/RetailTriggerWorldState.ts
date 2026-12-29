import { fnv32aStrings } from "@/util/math";
import { NotifyTick } from "@/game/trait/interface/NotifyTick";

/**
 * The world-level state the retail trigger actions own.
 *
 * The retail actions that were still missing change state that lives outside
 * the object graph: the shroud growth, the light flashes, the ion storm, the
 * radar blackout, the paused clock, the map's growth flags, and the house's
 * AI targeting ratios. None of that state is reachable from a `GameObject`.
 *
 * The state is therefore kept in a game trait. A game trait is ticked by the
 * game loop and its `getHash()` is folded into the canonical fingerprint by
 * `Game.getHash()`, so the state advances the simulation and two lockstep
 * clients that disagree about it drift apart.
 *
 * The per-house slices are keyed by the canonical `PlayerList` index, so they
 * survive a world rebuild.
 */

/** The retail "Change Light Behavior" modes. */
export const TRIGGER_LIGHT_BEHAVIOR_NONE = 0;
export const TRIGGER_LIGHT_BEHAVIOR_OBEY_RULES = 1;
export const TRIGGER_LIGHT_BEHAVIOR_CIRCLE = 2;
export const TRIGGER_LIGHT_BEHAVIOR_FOLLOW = 3;

export interface TriggerHouseState {
    /** Retail id 35: the house's preferred quarry type for superweapon targeting. */
    preferredTarget?: string;
    /** Retail id 76: the percentage chance that each house AI trigger is created. */
    ratioAiTriggerTeams?: number;
    /** Retail id 77: the percentage of team aircraft created for AI triggers. */
    ratioTeamAircraft?: number;
    /** Retail id 78: the percentage of team infantry created for AI triggers. */
    ratioTeamInfantry?: number;
    /** Retail id 79: the percentage of team units created for AI triggers. */
    ratioTeamUnits?: number;
    /** Retail id 85: whether tiberium veins grow. */
    veinGrowth?: boolean;
    /** Retail id 86: whether tiberium spreads. */
    tiberiumGrowth?: boolean;
    /** Retail id 87: whether ice spreads. */
    iceGrowth?: boolean;
    /** Retail id 52: the spotlight behaviour of the house's buildings. */
    lightBehavior?: number;
}

export interface TriggerWorldState {
    /** Retail id 31: the number of pending shroud growth steps. */
    shroudGrowthSteps: number;
    /** Retail id 44/45: the ion storm's remaining frames, or 0 when it is off. */
    ionStormFrames: number;
    /** Retail id 110/117: the game's remaining paused frames. */
    pausedFrames: number;
    /** Retail id 97: whether the train-crate behaviour is enabled. */
    trainCargo: boolean;
    /**
     * Retail id 139: the remaining blackout frames per house, keyed by the
     * canonical player-list index.
     */
    radarBlackouts: Map<number, number>;
    /** The per-house state, keyed by the canonical player-list index. */
    houses: Map<number, TriggerHouseState>;
}

/** The snapshot slice for the trigger world state. */
export interface TriggerWorldStateSnapshot {
    version: 1;
    shroudGrowthSteps: number;
    ionStormFrames: number;
    pausedFrames: number;
    trainCargo: boolean;
    /** The remaining blackout frames per house, keyed by the player-list index. */
    radarBlackouts: [number, number][];
    houses: [number, TriggerHouseState][];
}

function createState(): TriggerWorldState {
    return {
        shroudGrowthSteps: 0,
        ionStormFrames: 0,
        pausedFrames: 0,
        trainCargo: false,
        radarBlackouts: new Map(),
        houses: new Map(),
    };
}

/**
 * The trait that owns the retail trigger actions' world state.
 *
 * It is registered with the game the first time a trigger action needs it,
 * so it takes part in the game's tick and in the canonical fingerprint.
 */
export class TriggerWorldStateTrait implements NotifyTick {
    private readonly state: TriggerWorldState = createState();
    /** The tick at which the shroud grows by one cell. */
    private static readonly SHROUD_GROWTH_INTERVAL_TICKS = 60;

    get worldState(): TriggerWorldState {
        return this.state;
    }

    /** The per-house slice; a house without a canonical index gets an anonymous one. */
    houseState(player: any): TriggerHouseState {
        const index = player?.playerListIndex;
        if (!Number.isSafeInteger(index) || index < 0) {
            let anonymous = this.state.houses.get(-1);
            if (!anonymous) {
                anonymous = {};
                this.state.houses.set(-1, anonymous);
            }
            return anonymous;
        }
        let house = this.state.houses.get(index);
        if (!house) {
            house = {};
            this.state.houses.set(index, house);
        }
        return house;
    }

    [NotifyTick.onTick](game: any): void {
        if (this.state.pausedFrames > 0) {
            this.state.pausedFrames--;
        }
        if (this.state.ionStormFrames > 0) {
            this.state.ionStormFrames--;
        }
        if (this.state.shroudGrowthSteps > 0) {
            this.state.shroudGrowthSteps--;
        }
        if (this.state.radarBlackouts.size) {
            for (const [index, frames] of [...this.state.radarBlackouts.entries()]) {
                if (frames <= 1) {
                    this.state.radarBlackouts.delete(index);
                    this.restoreRadar(game, index);
                    continue;
                }
                this.state.radarBlackouts.set(index, frames - 1);
            }
        }
    }

    /**
     * Disables a house's radar for a number of frames.
     *
     * The house's own radar trait carries the visible state, and the frames
     * left are kept here so the blackout ends by itself.
     */
    blackoutRadar(game: any, player: any, frames: number): void {
        const index = player?.playerListIndex;
        if (!Number.isSafeInteger(index) || index < 0) {
            return;
        }
        this.state.radarBlackouts.set(index, frames);
        player.radarTrait?.setDisabled?.(true);
    }

    private restoreRadar(game: any, index: number): void {
        const player = game?.playerList?.getAll?.().find((candidate: any) =>
            candidate?.playerListIndex === index);
        if (!player) {
            return;
        }
        // The radar comes back only when the house still has a provider, so
        // the blackout does not hand a house a radar it never had.
        const hasProvider = [...(player.getOwnedObjects?.(true) ?? [])]
            .some((object: any) => object?.isBuilding?.() && object?.rules?.radar);
        player.radarTrait?.setDisabled?.(!hasProvider);
    }

    /**
     * The trait's contribution to the canonical fingerprint.
     *
     * Every field here changes what the simulation does next, so two clients
     * that disagree about any of them are not playing the same game.
     */
    getHash(): number {
        const parts: (string | number)[] = [
            "TriggerWorldStateTrait",
            this.state.shroudGrowthSteps,
            this.state.ionStormFrames,
            this.state.pausedFrames,
            this.state.trainCargo ? 1 : 0,
        ];
        for (const index of [...this.state.radarBlackouts.keys()].sort((left, right) => left - right)) {
            parts.push(`blackout:${index}`, this.state.radarBlackouts.get(index)!);
        }
        for (const index of [...this.state.houses.keys()].sort((left, right) => left - right)) {
            const house = this.state.houses.get(index)!;
            parts.push(
                `house:${index}`,
                house.preferredTarget ?? "",
                house.ratioAiTriggerTeams ?? -1,
                house.ratioTeamAircraft ?? -1,
                house.ratioTeamInfantry ?? -1,
                house.ratioTeamUnits ?? -1,
                house.veinGrowth === undefined ? -1 : house.veinGrowth ? 1 : 0,
                house.tiberiumGrowth === undefined ? -1 : house.tiberiumGrowth ? 1 : 0,
                house.iceGrowth === undefined ? -1 : house.iceGrowth ? 1 : 0,
                house.lightBehavior ?? -1,
            );
        }
        return fnv32aStrings(parts);
    }

    captureState(): TriggerWorldStateSnapshot {
        return {
            version: 1,
            shroudGrowthSteps: this.state.shroudGrowthSteps,
            ionStormFrames: this.state.ionStormFrames,
            pausedFrames: this.state.pausedFrames,
            trainCargo: this.state.trainCargo,
            radarBlackouts: [...this.state.radarBlackouts.entries()]
                .filter(([index]) => index >= 0)
                .sort(([left], [right]) => left - right),
            houses: [...this.state.houses.entries()]
                .filter(([index]) => index >= 0)
                .sort(([left], [right]) => left - right),
        };
    }

    restoreState(snapshot: TriggerWorldStateSnapshot | undefined): void {
        if (!snapshot) {
            this.state.shroudGrowthSteps = 0;
            this.state.ionStormFrames = 0;
            this.state.pausedFrames = 0;
            this.state.trainCargo = false;
            this.state.radarBlackouts.clear();
            this.state.houses.clear();
            return;
        }
        this.state.shroudGrowthSteps = snapshot.shroudGrowthSteps;
        this.state.ionStormFrames = snapshot.ionStormFrames;
        this.state.pausedFrames = snapshot.pausedFrames;
        this.state.trainCargo = snapshot.trainCargo;
        this.state.radarBlackouts.clear();
        for (const [index, frames] of snapshot.radarBlackouts) {
            this.state.radarBlackouts.set(index, frames);
        }
        this.state.houses.clear();
        for (const [index, house] of snapshot.houses) {
            this.state.houses.set(index, { ...house });
        }
    }
}

/**
 * The trigger world state for a game.
 *
 * The trait is registered with the game the first time it is needed, so a
 * map that uses none of these actions never pays for it.
 */
export function getTriggerWorldState(context: any): TriggerWorldStateTrait {
    const game = context ?? {};
    const traits = game?.traits;
    if (!traits?.add) {
        // A test double without a trait container still gets a working
        // state, it just does not take part in the game's fingerprint.
        const fallback = new WeakMap<object, TriggerWorldStateTrait>();
        let trait = fallback.get(game);
        if (!trait) {
            trait = new TriggerWorldStateTrait();
            fallback.set(game, trait);
        }
        return trait;
    }
    let trait = traits.find?.((candidate: any) => candidate instanceof TriggerWorldStateTrait);
    if (!trait) {
        trait = new TriggerWorldStateTrait();
        traits.add(trait);
    }
    return trait;
}
