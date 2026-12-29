import { ObjectType, OrderType, UnitData, Vector2 } from "../../../../game-api";
import { MovementZone } from "@/game/type/MovementZone";
import { LocomotorType } from "@/game/type/LocomotorType";
import { Mission, MissionAction, disbandMission, noop, requestUnits } from "../mission";
import { MissionController } from "../missionController";
import { DebugLogger } from "../../common/utils";
import { MissionContext, SupabotContext } from "../../common/context";
import { EffectiveBotConfig } from "../../../../botProfiles";

/**
 * Ares reverse engineering: a grinder (a building with Grinding=yes and
 * ReverseEngineersVictims=yes) consumes an enemy unit and gives its owner's
 * house the technology instead of the credits.
 *
 * The runtime supports this: the Occupy order routes a unit into a recycler,
 * and EnterRecyclerTask grants the plan, raises the Ares reverse-engineering
 * events, and plays the EVA cue. The built-in AI had no behaviour for it at
 * all, so a mod that uses the feature would lose the technology.
 */

const REVERSE_ENGINEER_ORDER_INTERVAL_TICKS = 60;
const REVERSE_ENGINEER_MISSION_TIMEOUT_TICKS = 5400;
const REVERSE_ENGINEER_CHECK_INTERVAL_TICKS = 900;
const REVERSE_ENGINEER_START_TICK = 3600;
// Only a grinder is worth a trip, and only for a unit the grinder can read.
const REVERSE_ENGINEER_SEARCH_RADIUS = 45;
// How long the mission waits for a replacement unit before giving up, so it
// cannot spin forever on a grinder it can never feed.
const REVERSE_ENGINEER_GIVE_UP_TICKS = 900;
// What the AI is willing to spend on a grinder. Infantry and cheap vehicles
// only: the grinder consumes the unit, so an expensive one is a poor trade.
const REVERSE_ENGINEER_UNIT_PRIORITIES: Record<string, number> = { E1: 5, GGI: 4, E2: 4, FIST: 4, HARV: 0 };

/** The enemy unit the AI wants the grinder to read. */
interface ReverseEngineerTarget {
    unitId: number;
    /** The technology the grinder will grant. */
    planName: string;
    /** How valuable the technology is. */
    value: number;
}

/**
 * What a grinder grants, and how much it is worth.
 *
 * The value follows the retail spy value scale: a battle lab is worth the most
 * because it unlocks the enemy's own units.
 */
function reverseEngineerValue(unit: { type?: string; rules?: any }): { planName: string; value: number } | null {
    const rules: any = unit.rules;
    if (!rules?.canBeReversed) {
        return null;
    }
    const planName = String(rules.reversedAs ?? rules.name ?? "");
    if (!planName) {
        return null;
    }
    if (rules.techLevel === undefined || rules.techLevel < 1) {
        // A technology the grinder cannot read is not worth the trip.
        return null;
    }
    // Higher tech levels are worth more; a vehicle is worth more than an
    // infantry unit of the same level.
    const base = Math.max(1, Number(rules.techLevel) || 1) * 10;
    const kindBonus = unit.type === String(ObjectType.Vehicle) ? 5 : 0;
    return { planName, value: base + kindBonus };
}

export class ReverseEngineerMission extends Mission {
    private lastOrderAt = 0;
    private createdAt: number | null = null;
    /** The tick the mission was created on, used for the hard deadline. */
    private startedAt = 0;
    private targetUnitId: number | null = null;
    private grinderId: number | null = null;

    constructor(
        uniqueName: string,
        logger: DebugLogger,
    ) {
        super(uniqueName, logger);
    }

    public _onAiUpdate(context: MissionContext): MissionAction {
        const { game } = context;
        const currentTick = game.getCurrentTick();
        if (this.createdAt === null) {
            this.createdAt = currentTick;
            this.startedAt = currentTick;
        }
        if (currentTick > this.createdAt + REVERSE_ENGINEER_MISSION_TIMEOUT_TICKS) {
            return disbandMission();
        }

        if (this.targetUnitId === null || this.grinderId === null) {
            const target = this.findTarget(context);
            if (!target) {
                return disbandMission();
            }
            this.targetUnitId = target.unitId;
            this.grinderId = this.findGrinder(context, target.unitId);
            if (this.grinderId === null) {
                return disbandMission();
            }
        }

        const unitIds = this.getUnitIds();
        if (unitIds.length === 0) {
            // The unit the grinder is supposed to read was destroyed or
            // consumed. Rather than spin, ask for a replacement: an infantry
            // or vehicle unit can enter a grinder.
            // The deadline is measured from the mission's own start, so a
            // replacement request cannot extend it forever.
            if (currentTick > (this.createdAt ?? currentTick) + REVERSE_ENGINEER_GIVE_UP_TICKS ||
                currentTick > this.startedAt + REVERSE_ENGINEER_MISSION_TIMEOUT_TICKS) {
                return disbandMission();
            }
            return requestUnits(REVERSE_ENGINEER_UNIT_PRIORITIES);
        }

        if (currentTick < this.lastOrderAt + REVERSE_ENGINEER_ORDER_INTERVAL_TICKS) {
            return noop();
        }
        this.lastOrderAt = currentTick;

        // Send the unit into the grinder. The Occupy order routes a unit into
        // a recycler, and the recycler task does the reverse engineering.
        const grinder = game.getGameObjectData(this.grinderId);
        if (!grinder) {
            return disbandMission();
        }
        context.player.actions.orderUnits(unitIds, OrderType.Occupy, this.grinderId);
        return noop();
    }

    /**
     * The enemy unit worth feeding to a grinder.
     *
     * The AI only reads what it can see, so the target must be a visible
     * enemy unit that the grinder can read.
     */
    private findTarget(context: MissionContext): ReverseEngineerTarget | null {
        const { game } = context;
        let best: ReverseEngineerTarget | null = null;
        // getVisibleUnits returns object ids; the rules come from the object
        // data, and the rules are what decides whether a grinder can read it.
        for (const id of game.getVisibleUnits(context.player.name, "hostile")) {
            const unit = game.getGameObjectData(id);
            if (!unit) {
                continue;
            }
            const valued = reverseEngineerValue(unit);
            if (!valued) {
                continue;
            }
            if (!best || valued.value > best.value) {
                best = { unitId: id, planName: valued.planName, value: valued.value };
            }
        }
        return best;
    }

    /** The grinder that should do the reading, nearest to the target. */
    private findGrinder(context: MissionContext, targetUnitId: number): number | null {
        const { game } = context;
        const target = game.getGameObjectData(targetUnitId);
        if (!target?.tile) {
            return null;
        }
        const anchor = new Vector2(target.tile.rx, target.tile.ry);
        let bestId: number | null = null;
        let bestDistance = Number.POSITIVE_INFINITY;
        for (const id of game.getAllUnits((rules: any) =>
            rules.reverseEngineersVictims === true && rules.grinding === true)) {
            const data = game.getGameObjectData(id);
            if (!data?.tile) {
                continue;
            }
            const distance = new Vector2(data.tile.rx, data.tile.ry).distanceTo(anchor);
            if (distance > REVERSE_ENGINEER_SEARCH_RADIUS) {
                continue;
            }
            if (distance < bestDistance) {
                bestDistance = distance;
                bestId = id;
            }
        }
        return bestId;
    }

    public getPriority(): number {
        // Below the spy mission: a spy is worth more than a stolen plan.
        return 7;
    }

    public getGlobalDebugText(): string | undefined {
        return `Reverse engineering unit ${this.targetUnitId ?? "-"}`;
    }

    public static maybeCreateMissions(
        context: SupabotContext,
        missionController: MissionController,
        logger: DebugLogger,
        config?: EffectiveBotConfig,
    ): void {
        const { game } = context;
        const currentTick = game.getCurrentTick();
        if (currentTick < REVERSE_ENGINEER_START_TICK) {
            return;
        }

        // Only a mod that uses the feature gets this behaviour: without a
        // readable enemy unit and a grinder there is nothing to do.
        const hasGrinder = game.getAllUnits((rules: any) =>
            rules.reverseEngineersVictims === true && rules.grinding === true).length > 0;
        if (!hasGrinder) {
            return;
        }

        const active = missionController
            .getMissions()
            .filter((mission) => mission instanceof ReverseEngineerMission).length;
        if (active > 0) {
            return;
        }

        // The AI needs a unit that can enter a grinder: an enemy unit that is
        // not a flyer, not a chrono, and not an engineer. The readable target
        // is what the grinder would learn from, so the check is for one.
        const hasCandidate = game
            .getVisibleUnits(context.player.name, "hostile")
            .some((id) => {
                const unit = game.getGameObjectData(id);
                const rules: any = unit?.rules;
                return !!rules &&
                    rules.canBeReversed === true &&
                    rules.movementZone !== MovementZone.Fly &&
                    rules.locomotor !== LocomotorType.Chrono &&
                    !rules.engineer;
            });
        if (!hasCandidate) {
            return;
        }

        missionController.addMission(new ReverseEngineerMission("reverse-engineer", logger));
    }
}
