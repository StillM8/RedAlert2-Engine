import {
    ActionsApi,
    AttackState,
    BotContext,
    GameApi,
    GameMath,
    MovementZone,
    ObjectType,
    OrderType,
    PlayerData,
    UnitData,
    Vector2,
    ZoneType,
} from "../../../../../game-api";
import { MatchAwareness } from "../../../awareness";
import { getAttackWeight, manageAttackMicro, manageMoveMicro } from "./common";
import { DebugLogger, isOwnedByNeutral, maxBy, minBy } from "../../../common/utils";
import { ActionBatcher, BatchableAction } from "../../actionBatcher";
import { Squad } from "./squad";
import { Mission, MissionAction, disbandMission, grabCombatants, noop } from "../../mission";
import { MissionContext } from "../../../common/context";
import { resolveAiTeamDecisions, type AiTeamDecisions } from "../../../ai-ini/aiTeamDecisions";
import { aiDisciplineMayRetreat, type AiSquadDiscipline } from "../../../ai-ini/aiTeamDiscipline";
import type { AiTeamBehaviour } from "../../../ai-ini/aiTeamDiscipline";
import { shouldAiHoldGround } from "../../../common/aresAiRules";
import { buildAresAttackWeightingContext } from "../../../common/aresAiContext";
import type { AresAttackWeightingContext } from "./common";
import {
    aresAttachEffectMultipliersOf,
    DEFAULT_IVAN_BOMB_RADIUS,
    isAresAttachEffectWeakening,
} from "@/extensions/ares/AresAiData";

/** One live unreleased Ivan bomb and the radius of its blast. */
interface IvanBombThreat {
    x: number;
    y: number;
    radius: number;
}

const TARGET_UPDATE_INTERVAL_TICKS = 10;

// Units must be in a certain radius of the center of mass before attacking.
// This scales for number of units in the squad though.
const MIN_GATHER_RADIUS = 5;

// If the radius expands beyond this amount then we should switch back to gathering mode.
const MAX_GATHER_RADIUS = 15;

const GATHER_RATIO = 10;

const ATTACK_SCAN_AREA = 15;

// How often the squad re-evaluates whether it is winning its fight.
const FIGHT_EVAL_INTERVAL_TICKS = 45;
// Consecutive losing evaluations before the squad breaks off.
const FIGHT_EVAL_LOSING_STREAK = 2;

// Hard ceiling on assembly. Gathering's only other exit is maxSpread dropping
// under the gather radius, so ONE member that cannot close (stranded across
// water, frozen deployed, mind-controlled and driven away) pins the whole
// squad — and its locked units — at home for the rest of the match.
const MAX_GATHER_TICKS = 450;

// Long-range units hold a stand-off ring instead of walking into the base.
const STANDOFF_MIN_RANGE = 7;

// How close a squad's infantry has to be to its transport to board it.
const LOADABLE_BOARDING_RADIUS = 15;

// Approach waypoints are re-scored at most this often.
const WAYPOINT_REFRESH_TICKS = 150;
const SECTOR_SAMPLE_STEP = 8;

// Stuck detection (OpenRA: ~63 ticks of no leader progress): re-path first,
// abort the push after repeated strikes.
const STUCK_CHECK_INTERVAL_TICKS = 90;
const STUCK_STRIKES_TO_ABORT = 3;

// How often the Ares target-weighting context is rebuilt. The authored rules
// and the AI's own building list change far more slowly than the squad
// re-targets, so this keeps the per-tick AI cost flat.
const ARES_WEIGHTING_REFRESH_TICKS = 150;

// How close a live Firestorm wall has to be before the AI treats it as
// blocking. A wall occupies one tile, so anything adjacent to it is in
// the burn.
const FIRESTORM_WALL_BLOCK_DISTANCE = 1.5;

// Give-up deadlines for the Ares hazard behaviours.
//
// Every hazard the AI reacts to can, in principle, persist forever: a wall
// the AI cannot reach, a death bomb that only goes off when its victim
// dies, an effect that never expires. A bot that reacts to such a hazard
// forever is a bot that stopped thinking, which is the exact liveness
// failure this project has shipped before. Each deadline bounds the
// reaction, after which the squad resumes its ordinary behaviour.
const FIRESTORM_WALL_GIVE_UP_TICKS = 450;
const IVAN_BOMB_AVOIDANCE_GIVE_UP_TICKS = 450;
const ATTACH_EFFECT_WITHDRAWAL_GIVE_UP_TICKS = 600;

// The diffuse threat level above which a team authored with
// `TeamType.AvoidThreats=yes` refuses to advance. The sector cache reports a
// level of 0 for an empty cell, so any positive level already means the
// enemy shoots at that spot; the threshold keeps the squad out of the
// hottest cells without making it refuse to fight at all.
const AVOID_THREATS_LEVEL = 0.5;

/**
 * The diffuse threat level of the cell a point sits on.
 *
 * Returns undefined when the sector cache has no value for the cell, which
 * means "no known threat" rather than "a threat".
 */
function sectorThreatCellAt(matchAwareness: MatchAwareness, point: Vector2): number | undefined {
    try {
        const cell = matchAwareness.getSectorCache()?.getCell?.(point.x, point.y);
        const value = cell?.value?.diffuseThreatLevel;
        return typeof value === "number" && Number.isFinite(value) ? value : undefined;
    } catch {
        return undefined;
    }
}

enum SquadState {
    Gathering,
    Attacking,
}

/** How close a hostile has to be for a whiner to turn back, in tiles. */
const WHINER_BASE_DEFENCE_RADIUS = 8;

/** Reason string surfaced when a squad breaks off a losing fight. */
export const SQUAD_REPELLED = "Repelled";

/** Generals-style approach lanes: straight in, side arc, or deep flank. */
export type AttackLane = "center" | "flank" | "backdoor";

const LANE_OFFSETS: Record<AttackLane, number[]> = {
    center: [-8, 0, 8],
    flank: [-20, -12, 12, 20],
    backdoor: [-40, -28, 28, 40],
};

export class CombatSquad implements Squad {
    private lastCommand: number | null = null;
    private state = SquadState.Gathering;

    private debugLastTarget: string | undefined;

    private lastOrderGiven: { [unitId: number]: { action: BatchableAction; tick: number } } = {};

    private lastFightEvalAt = 0;
    private losingStreak = 0;

    // First tick this squad entered Gathering (see MAX_GATHER_TICKS).
    private gatheringSinceTick: number | null = null;

    private approachWaypoint: Vector2 | null = null;
    private waypointPickedAt: number | null = null;

    /**
     * The Ares target-weighting context, rebuilt each pass.
     *
     * The context is a pure read of the authored rules and the live game
     * state, so it is identical on every lockstep peer. It is undefined
     * when the content authors none of the Ares data, which leaves the
     * vanilla target weighting untouched.
     */
    private aresWeighting: AresAttackWeightingContext | undefined;
    /**
     * The Ares team script's Take Vehicles action: the team's infantry are
     * vehicle thieves.
     */
    private takesVehicles: boolean = false;
    /**
     * The Ares team script's Garrison Structure action: the team's members
     * garrison a structure rather than hijack one.
     */
    private garrisonsStructure: boolean = false;
    /**
     * The retail `TeamType.Whiner`: the team's members turn back to defend
     * the base when it is attacked.
     */
    private whines: boolean = false;
    /**
     * The retail `TeamType.Annoyance`: the team's members complain about
     * the player instead of pressing the attack.
     */
    private complains: boolean = false;
    private aresWeightingBuiltAt: number | null = null;

    /**
     * The live unreleased-Ivan-bomb hazards: the bomb's tile and the radius
     * of its blast, derived from the authored warhead.
     */
    private ivanBombThreats: IvanBombThreat[] | undefined;
    private ivanBombThreatsAt: number | null = null;

    /**
     * The live Ares Firestorm walls the AI has to deal with.
     */
    private firestormWalls: UnitData[] | undefined;
    private firestormWallsAt: number | null = null;

    /**
     * The tick each hazard reaction started, per unit.
     *
     * A hazard reaction is bounded: after its deadline the unit resumes its
     * ordinary behaviour. This is what keeps a bot that reacts to a hazard
     * it can never clear from becoming a bot that stopped thinking.
     */
    private hazardReactionStartedAt = new Map<number, number>();

    // Leader-based movement (OpenRA): the SLOWEST ground unit leads so the
    // squad arrives as one force instead of a fast-unit dribble.
    private leaderId: number | null = null;
    // Stuck detection: leader position + target unchanged => re-path/give up.
    private lastLeaderTile: { x: number; y: number } | null = null;
    private lastProgressCheckAt = 0;
    private stuckStrikes = 0;

    /**
     *
     * @param rallyArea the initial location to grab combatants
     * @param targetArea
     * @param radius
     * @param canRetreat whether the squad may break off a clearly-lost fight
     *                   (attack squads yes, base defense no)
     * @param lane the approach lane the squad takes
     * @param discipline the authored team discipline, which decides whether
     *                   a losing squad presses on or breaks off
     * @param behaviour the authored team keys, which decide whether the squad
     *                  avoids threat zones, re-joins its stragglers and waits
     *                  for its slower members
     */
    constructor(
        private rallyArea: Vector2,
        private targetArea: Vector2,
        private radius: number,
        private canRetreat: boolean = false,
        private lane: AttackLane = "center",
        private discipline: AiSquadDiscipline = "standard",
        private behaviour: AiTeamBehaviour | undefined = undefined,
        private decisions: AiTeamDecisions | undefined = undefined,
    ) {
        this.takesVehicles = decisions?.takesVehicles === true;
        this.garrisonsStructure = decisions?.garrisonsStructure === true;
        this.whines = decisions?.whines === true;
        this.complains = decisions?.complains === true;
    }

    public getGlobalDebugText(): string | undefined {
        return this.debugLastTarget ?? "<none>";
    }

    public setAttackArea(targetArea: Vector2) {
        this.targetArea = targetArea;
        this.waypointPickedAt = null;
    }

    /**
     * Raise the squad's members to the rank the authored team asks for.
     *
     * `TeamType.VeteranLevel` decides the rank the retail AI creates the
     * team's members at. The promotion is idempotent: a unit already at the
     * requested rank is left alone, and a team without the key promotes
     * nobody, so the vanilla behaviour is untouched.
     */
    /**
     * Whether the AI's base is under attack.
     *
     * The retail `TeamType.Whiner` makes a team member invoke the AI's
     * base-attacked response, so the squad turns back when the base is
     * threatened.
     */
    private baseIsUnderAttack(game: GameApi, context: MissionContext): boolean {
        const playerName = context.player.name;
        // The construction yard is the base the AI defends.
        const base = game
            .getVisibleUnits(playerName, "self", (r) => r.constructionYard)
            .map((unitId) => game.getUnitData(unitId))
            .find((unit): unit is UnitData => !!unit);
        if (!base) {
            return false;
        }
        const radius = WHINER_BASE_DEFENCE_RADIUS;
        const hostiles = game
            .getVisibleUnits(playerName, "hostile")
            .map((unitId) => game.getUnitData(unitId))
            .filter((unit): unit is UnitData => !!unit);
        for (const hostile of hostiles) {
            const dx = hostile.tile.rx - base.tile.rx;
            const dy = hostile.tile.ry - base.tile.ry;
            if (dx * dx + dy * dy <= radius * radius) {
                return true;
            }
        }
        return false;
    }

    private applyVeteranRank(game: GameApi, units: readonly UnitData[]): void {
        const level = this.behaviour?.veteranLevel ?? 0;
        if (level <= 0) {
            return;
        }
        for (const unit of units) {
            if (unit.veteranLevel >= level) {
                continue;
            }
            try {
                game.promoteUnitToRank?.(unit.id, level);
            } catch {
                // A unit that cannot be promoted is left as it is; the squad
                // still fights with the rest of its members.
            }
        }
    }

    public onAiUpdate(context: MissionContext, mission: Mission<any>, logger: DebugLogger): MissionAction {
        const { game, actionBatcher, matchAwareness } = context;
        const playerData = game.getPlayerData(context.player.name);
        if (
            mission.getUnitIds().length > 0 &&
            (!this.lastCommand || game.getCurrentTick() > this.lastCommand + TARGET_UPDATE_INTERVAL_TICKS)
        ) {
            this.lastCommand = game.getCurrentTick();
            const currentTick = game.getCurrentTick();


            const centerOfMass = mission.getCenterOfMass();
            const maxDistance = mission.getMaxDistanceToCenterOfMass();
            const unitIds = mission.getUnitsMatchingByRule(game, (r) => r.isSelectableCombatant);
            const units = unitIds.map((unitId) => game.getUnitData(unitId)).filter((unit): unit is UnitData => !!unit);

            // The retail `TeamType.Annoyance`: the team complains about the
            // player instead of pressing the attack, so the squad holds its
            // ground at the rally point and says so.
            if (this.complains) {
                logger(`CombatSquad ${mission.getUniqueName()} is annoyed: holding at the rally point.`);
                for (const unit of units) {
                    this.submitActionIfNew(
                        actionBatcher,
                        manageMoveMicro(unit, this.rallyArea),
                        currentTick,
                    );
                }
                return noop();
            }

            // The retail `TeamType.Whiner`: a whiner invokes the AI's
            // base-attacked response, so it turns back to defend the base
            // rather than pressing on with its squad.
            if (this.whines && this.baseIsUnderAttack(game, context)) {
                logger(`CombatSquad ${mission.getUniqueName()} is a whiner: turning back to defend the base.`);
                for (const unit of units) {
                    this.submitActionIfNew(
                        actionBatcher,
                        manageMoveMicro(unit, this.rallyArea),
                        currentTick,
                    );
                }
                return noop();
            }

            // Prune order-cache entries for units that died or left the
            // mission: stale entries would swallow a re-grabbed unit's first
            // order (value-equal dedupe) or apply a dead air cooldown, and
            // the map would grow without bound in immortal defence squads.
            const currentIdSet = new Set(mission.getUnitIds());
            for (const key of Object.keys(this.lastOrderGiven)) {
                if (!currentIdSet.has(Number(key))) {
                    delete this.lastOrderGiven[Number(key)];
                }
            }

            // `TeamType.VeteranLevel`: the team's members are created at the
            // rank the team section asks for. The rank is applied to the
            // members the squad actually fields, so a team that authors the
            // key fights with veterans and a team without it fights with
            // rookies, exactly as before.
            this.applyVeteranRank(game, units);

            // Only use ground units for center of mass.
            const groundUnits = units.filter(
                (unit) =>
                    unit.rules.movementZone === MovementZone.Infantry ||
                    unit.rules.movementZone === MovementZone.Normal ||
                    unit.rules.movementZone === MovementZone.InfantryDestroyer,
            );
            const groundUnitIds = groundUnits.map((unit) => unit.id);

            // Leader election: keep the current leader while it lives; else
            // the slowest ground unit (everyone can keep up with it),
            // tie-break lowest id for determinism. Air-only squads follow
            // their slowest flyer.
            let leader = units.find((unit) => unit.id === this.leaderId) ?? null;
            if (!leader) {
                const pool = groundUnits.length > 0 ? groundUnits : units;
                leader = pool.reduce<UnitData | null>((best, unit) => {
                    if (!best) return unit;
                    const bestSpeed = (best.rules as any).speed ?? 999;
                    const unitSpeed = (unit.rules as any).speed ?? 999;
                    if (unitSpeed < bestSpeed || (unitSpeed === bestSpeed && unit.id < best.id)) {
                        return unit;
                    }
                    return best;
                }, null);
                this.leaderId = leader?.id ?? null;
            }
            const leaderPos = leader ? new Vector2(leader.tile.rx, leader.tile.ry) : null;

            if (this.state === SquadState.Gathering) {
                if (this.gatheringSinceTick === null) {
                    this.gatheringSinceTick = currentTick;
                }
                const gatherTimedOut = currentTick > this.gatheringSinceTick + MAX_GATHER_TICKS;
                const requiredGatherRadius = GameMath.sqrt(groundUnitIds.length) * GATHER_RATIO + MIN_GATHER_RADIUS;
                const gatherPoint =
                    leaderPos && game.mapApi.getTile(leaderPos.x, leaderPos.y) !== undefined ? leaderPos : centerOfMass;
                const maxSpread = leaderPos
                    ? units.reduce(
                          (max, unit) =>
                              Math.max(max, new Vector2(unit.tile.rx, unit.tile.ry).distanceTo(leaderPos)),
                          0,
                      )
                    : maxDistance;
                // Battle Fortress boarding: while the squad assembles, fill
                // open-topped transports with squad infantry — the fortress
                // fights with its passengers' guns (OpenTopped) and the foot
                // troops ride instead of straggling.
                const fortress = units.find(
                    (unit) =>
                        unit.name === "BFRT" &&
                        (unit.passengerSlotCount ?? 0) < ((unit.passengerSlotMax ?? 0) || 0),
                );
                if (fortress) {
                    const fortressPos = new Vector2(fortress.tile.rx, fortress.tile.ry);
                    const freeSlots = (fortress.passengerSlotMax ?? 0) - (fortress.passengerSlotCount ?? 0);
                    const riders = units
                        .filter(
                            (unit) =>
                                (unit.type as any) === ObjectType.Infantry &&
                                new Vector2(unit.tile.rx, unit.tile.ry).distanceTo(fortressPos) < 15,
                        )
                        .slice(0, freeSlots);
                    if (riders.length > 0) {
                        // Transport must be idle to accept passengers.
                        this.submitActionIfNew(
                            actionBatcher,
                            BatchableAction.noTarget(fortress.id, OrderType.Stop),
                            currentTick,
                        );
                        for (const rider of riders) {
                            this.submitActionIfNew(
                                actionBatcher,
                                BatchableAction.toTargetId(rider.id, OrderType.EnterTransport, fortress.id),
                                currentTick,
                            );
                        }
                    }
                }

                if (
                    !gatherTimedOut &&
                    gatherPoint &&
                    maxSpread &&
                    game.mapApi.getTile(gatherPoint.x, gatherPoint.y) !== undefined &&
                    maxSpread > requiredGatherRadius
                ) {
                    units.forEach((unit) => {
                        if (unit.id === this.leaderId) {
                            return; // the leader anchors the gather
                        }
                        this.submitActionIfNew(actionBatcher, manageMoveMicro(unit, gatherPoint), currentTick);
                    });
                } else {
                    logger(`CombatSquad ${mission.getUniqueName()} switching back to attack mode (${maxSpread})`);
                    this.state = SquadState.Attacking;
                    this.waypointPickedAt = null;
                }
            } else {
                const targetPoint = this.targetArea || playerData.startLocation;
                const regroupRadius = GameMath.sqrt(groundUnitIds.length) * GATHER_RATIO + MAX_GATHER_RADIUS;

                // Split off stragglers (fresh reinforcements walking in from
                // home): they converge on the squad while the front line
                // keeps fighting. The old behavior flipped the WHOLE squad
                // back to Gathering, so every reinforcement grant dragged the
                // push off the fight and it yo-yoed across the map.
                //
                // `TeamType.Recruiter` decides what happens to a member that
                // cannot catch up: a recruiting team keeps trying to re-join
                // it, while an ordinary team writes it off. The key is read
                // from the authored team section, so a team without it keeps
                // the ordinary behaviour.
                let nearUnits = units;
                // Anchor on the leader (fall back to center of mass): the
                // squad's shape follows the slowest unit, not an average that
                // fast units drag forward.
                const anchor =
                    leaderPos && game.mapApi.getTile(leaderPos.x, leaderPos.y) !== undefined ? leaderPos : centerOfMass;
                const validCenter =
                    anchor && game.mapApi.getTile(anchor.x, anchor.y) !== undefined ? anchor : null;
                if (validCenter) {
                    nearUnits = [];
                    for (const unit of units) {
                        const distance = new Vector2(unit.tile.rx, unit.tile.ry).distanceTo(validCenter);
                        if (distance > regroupRadius) {
                            this.submitActionIfNew(actionBatcher, manageMoveMicro(unit, validCenter), currentTick);
                        } else {
                            nearUnits.push(unit);
                        }
                    }
                }
                if (nearUnits.length === 0) {
                    return noop();
                }

                // Losing-fight check: break off before the squad evaporates.
                // An aggressive team presses on, and a suicidal team never
                // breaks off, per the authored team discipline. Antares'
                // AIHoldGround additionally forbids the break-off: the squad
                // holds its ground instead of retreating.
                if (
                    this.canRetreat &&
                    aiDisciplineMayRetreat(this.discipline) &&
                    !shouldAiHoldGround(game) &&
                    validCenter &&
                    currentTick > this.lastFightEvalAt + FIGHT_EVAL_INTERVAL_TICKS
                ) {
                    this.lastFightEvalAt = currentTick;
                    if (this.isLosingFight(game, matchAwareness, nearUnits, validCenter)) {
                        this.losingStreak++;
                        if (this.losingStreak >= FIGHT_EVAL_LOSING_STREAK) {
                            logger(`CombatSquad ${mission.getUniqueName()} is losing the fight, breaking off.`);
                            return disbandMission(SQUAD_REPELLED);
                        }
                    } else {
                        this.losingStreak = 0;
                    }
                }

                // The unit with the shortest range chooses the target. Otherwise, a base range of 5 is chosen.
                const getRangeForUnit = (unit: UnitData) =>
                    unit.primaryWeapon?.maxRange ?? unit.secondaryWeapon?.maxRange ?? 5;
                const attackLeader = minBy(nearUnits, getRangeForUnit);
                if (!attackLeader) {
                    return noop();
                }
                // Find units within double the range of the leader.
                const nearbyHostiles = matchAwareness
                    .getHostilesNearPoint(attackLeader.tile.rx, attackLeader.tile.ry, ATTACK_SCAN_AREA)
                    .map(({ unitId }) => game.getUnitData(unitId))
                    // Guarded: stale quadtree ids resolve to undefined and
                    // must not reach the combat math.
                    .filter((unit): unit is UnitData => !!unit && !isOwnedByNeutral(unit));

                const airUnits = nearUnits.filter((unit) => unit.rules.movementZone === MovementZone.Fly);
                const squadHasAir = airUnits.length > 0 || nearUnits.some((unit) => unit.zone === ZoneType.Air);

                // The Ares weighting context is rebuilt at a slow cadence: it
                // only changes when the AI's own buildings or the authored
                // rules change, and it costs a rules read.
                this.aresWeighting = this.resolveAresWeighting(game, context.player.name);
                // The live Ivan bomb hazards are refreshed on the same slow
                // cadence: a bomb's blast area does not change tick to tick.
                this.refreshIvanBombThreats(game, context.player.name);
                // The live Firestorm walls are refreshed on the same cadence:
                // a wall only becomes a hazard when a firestorm starts.
                this.refreshFirestormWalls(game, context.player.name);

                // OpenRA air doctrine: a strike zone is safe for our air only
                // while local AA x3 < our air count. Otherwise the flyers
                // break off (rearmable aircraft go home; the rest fall back)
                // instead of feeding the flak.
                const localAaCount = nearbyHostiles.filter(
                    (hostile) =>
                        hostile.primaryWeapon?.projectileRules.isAntiAir ||
                        hostile.secondaryWeapon?.projectileRules.isAntiAir,
                ).length;
                const airUnsafe = airUnits.length > 0 && localAaCount * 3 > airUnits.length;

                // A PURE-air squad that can't approach must end the mission,
                // not bounce between rally and target forever: break off so
                // the trigger pool learns and the units go home properly.
                if (this.canRetreat && airUnsafe && airUnits.length === nearUnits.length) {
                    logger(`CombatSquad ${mission.getUniqueName()}: air squad outmatched by AA, breaking off.`);
                    return disbandMission(SQUAD_REPELLED);
                }

                // Stuck detection: attacking, nothing to shoot, and the
                // leader hasn't moved — re-path once, then give up so the
                // factory can retarget the whole effort.
                if (nearbyHostiles.length === 0 && leaderPos) {
                    if (currentTick > this.lastProgressCheckAt + STUCK_CHECK_INTERVAL_TICKS) {
                        this.lastProgressCheckAt = currentTick;
                        if (
                            this.lastLeaderTile &&
                            this.lastLeaderTile.x === leaderPos.x &&
                            this.lastLeaderTile.y === leaderPos.y
                        ) {
                            this.stuckStrikes++;
                            this.waypointPickedAt = null; // force a fresh route
                            if (this.stuckStrikes >= STUCK_STRIKES_TO_ABORT && this.canRetreat) {
                                logger(`CombatSquad ${mission.getUniqueName()} is stuck, giving up this push.`);
                                // Undefined reason: a pathing failure is not a
                                // verdict on the composition (no weight hit).
                                return disbandMission(undefined);
                            }
                        } else {
                            this.stuckStrikes = 0;
                        }
                        this.lastLeaderTile = { x: leaderPos.x, y: leaderPos.y };
                    }
                } else {
                    this.stuckStrikes = 0;
                }

                // Threat-aware approach: when no enemies are engaged yet,
                // route the advance through the least-defended flank.
                const moveTarget = this.getApproachPoint(game, matchAwareness, validCenter, targetPoint, currentTick);

                // Retail `TeamType.Loadable`: the team may be loaded into a
                // transport, so its infantry ride in one of the team's own
                // transports for the approach instead of walking it. A team
                // that does not author the key walks, as it always has.
                if (this.decisions?.mayBeLoaded === true &&
                    this.boardIntoOwnTransport(game, actionBatcher, nearUnits, currentTick)) {
                    // The team is riding; it waits to be dropped off.
                    return;
                }

                // `TeamType.AvoidThreats`: the team routes around the threat
                // zones the enemy projects instead of marching through them.
                // The threat level comes from the shared sector cache, so the
                // decision is a pure read of the live map and is identical on
                // every lockstep peer. A team without the key keeps the
                // ordinary behaviour of advancing regardless.
                const avoidThreats = this.behaviour?.avoidsThreats === true;
                if (avoidThreats && validCenter) {
                    const threatCell = sectorThreatCellAt(matchAwareness, validCenter);
                    if (threatCell !== undefined && threatCell > AVOID_THREATS_LEVEL) {
                        // The centre of mass sits in a hot zone: hold the
                        // rally point instead of pushing deeper into it.
                        for (const unit of nearUnits) {
                            this.submitActionIfNew(
                                actionBatcher,
                                manageMoveMicro(unit, this.rallyArea),
                                currentTick,
                            );
                        }
                        this.debugLastTarget = "@rally (threat zone)";
                        return noop();
                    }
                }

                for (const unit of nearUnits) {
                    // A dead target must not leave its air cooldown blocking
                    // the replacement order.
                    const last = this.lastOrderGiven[unit.id];
                    const lastTargetGone =
                        last?.action.targetId !== undefined && !game.getUnitData(last.action.targetId);

                    // Ares Firestorm wall: a live wall burns and intercepts
                    // projectiles. The AI destroys it instead of shooting
                    // through it, and steps around it instead of walking
                    // into it.
                    const wallHazard = this.findFirestormWallHazard(game, unit);
                    if (wallHazard && this.hazardReactionIsLive(unit.id, currentTick, FIRESTORM_WALL_GIVE_UP_TICKS)) {
                        this.submitActionIfNew(
                            actionBatcher,
                            manageAttackMicro(unit, wallHazard.wall),
                            currentTick,
                            lastTargetGone,
                        );
                        this.debugLastTarget = `firestorm wall ${wallHazard.wall.id}`;
                        continue;
                    }

                    // Ares Ivan bomb: the AI must not walk its own units into
                    // the blast area of an unreleased bomb. The unit holds
                    // where it is instead.
                    const bombHazard = this.findIvanBombHazard(game, unit);
                    if (bombHazard &&
                        this.hazardReactionIsLive(unit.id, currentTick, IVAN_BOMB_AVOIDANCE_GIVE_UP_TICKS)) {
                        this.submitActionIfNew(
                            actionBatcher,
                            manageMoveMicro(unit, bombHazard.safeSpot),
                            currentTick,
                            lastTargetGone,
                        );
                        this.debugLastTarget = `@${bombHazard.safeSpot.x},${bombHazard.safeSpot.y}`;
                        continue;
                    }

                    // Ares AttachEffect: the AI knows when its OWN unit is
                    // weakened by an attached effect (reduced armour, reduced
                    // firepower, reduced rate of fire). A weakened unit is
                    // losing the trade, so the AI pulls it back to the rally
                    // point instead of feeding it into the fight.
                    if (this.isOwnUnitWeakened(game, unit) &&
                        this.hazardReactionIsLive(unit.id, currentTick, ATTACH_EFFECT_WITHDRAWAL_GIVE_UP_TICKS)) {
                        this.submitActionIfNew(
                            actionBatcher,
                            manageMoveMicro(unit, this.rallyArea),
                            currentTick,
                            lastTargetGone,
                        );
                        this.debugLastTarget = "@rally (weakened)";
                        continue;
                    }

                    // Air discipline: flyers disengage from AA-heavy zones.
                    if (airUnsafe && unit.rules.movementZone === MovementZone.Fly) {
                        if ((unit.rules as any).airportBound) {
                            // Rearmable aircraft: leave alone when empty (the
                            // engine flies them home), else pull them back.
                            if (unit.ammo !== 0) {
                                this.submitActionIfNew(
                                    actionBatcher,
                                    manageMoveMicro(unit, this.rallyArea),
                                    currentTick,
                                    lastTargetGone,
                                );
                            }
                        } else {
                            this.submitActionIfNew(
                                actionBatcher,
                                manageMoveMicro(unit, this.rallyArea),
                                currentTick,
                                lastTargetGone,
                            );
                        }
                        continue;
                    }

                    const bestUnit = maxBy(nearbyHostiles, (target) =>
                        getAttackWeight(unit, target, squadHasAir, this.aresWeighting, this.takesVehicles, this.garrisonsStructure));
                    if (bestUnit) {
                        const standOff = this.maybeStandOff(game, unit, nearbyHostiles);
                        if (standOff) {
                            this.submitActionIfNew(actionBatcher, standOff, currentTick, lastTargetGone);
                        } else {
                            this.submitActionIfNew(
                                actionBatcher,
                                manageAttackMicro(unit, bestUnit),
                                currentTick,
                                lastTargetGone,
                            );
                        }
                        this.debugLastTarget = `Unit ${bestUnit.id.toString()}`;
                    } else {
                        this.submitActionIfNew(
                            actionBatcher,
                            manageMoveMicro(unit, moveTarget),
                            currentTick,
                            lastTargetGone,
                        );
                        this.debugLastTarget = `@${moveTarget.x},${moveTarget.y}`;
                    }
                }
            }
        }
        return noop();
    }

    /**
     * Whether a hazard reaction for this unit is still within its deadline.
     *
     * The first time a unit reacts to a hazard, the reaction is started and
     * allowed. If the hazard is still there after the deadline, the reaction
     * is dropped and the unit resumes its ordinary behaviour. This bounds
     * every hazard reaction, so a bot can never spend the rest of the match
     * refusing to fight because of a hazard it cannot clear.
     */
    private hazardReactionIsLive(unitId: number, currentTick: number, deadlineTicks: number): boolean {
        const startedAt = this.hazardReactionStartedAt.get(unitId);
        if (startedAt === undefined) {
            this.hazardReactionStartedAt.set(unitId, currentTick);
            return true;
        }
        if (currentTick <= startedAt + deadlineTicks) {
            return true;
        }
        // The deadline has passed: drop the reaction so the unit fights again.
        this.hazardReactionStartedAt.delete(unitId);
        return false;
    }

    /**
     * Whether one of the AI's own units is weakened by an AttachEffect.
     *
     * The effect's aggregate multipliers come from the live trait, exactly
     * the values the simulation applies, so the AI knows the unit is really
     * hitting softer and firing slower. A unit with no attached effect is
     * never weakened, which keeps the vanilla behaviour unchanged.
     */
    private isOwnUnitWeakened(game: GameApi, unit: UnitData): boolean {
        const multipliers = aresAttachEffectMultipliersOf(
            (game.getUnitData(unit.id) as any) ?? (unit as any),
        );
        return isAresAttachEffectWeakening(multipliers);
    }

    /**
     * Ares Firestorm wall: a live wall burns and intercepts projectiles, so
     * the AI must not shoot THROUGH it and must not walk into it.
     *
     * The wall is a hazard while its owner has an active firestorm, so the
     * AI either destroys the wall (it is a building, and buildings can be
     * shot) or it steps around it. The wall list is refreshed at the same
     * slow cadence as the other Ares state, because a wall's active state
     * changes only when a firestorm starts or stops.
     */
    private findFirestormWallHazard(
        game: GameApi,
        unit: UnitData,
    ): { wall: UnitData } | undefined {
        const walls = this.firestormWalls;
        if (!walls?.length) {
            return undefined;
        }
        const tile = unit?.tile;
        if (!tile) {
            return undefined;
        }
        for (const wall of walls) {
            const wallTile = wall.tile;
            if (!wallTile) {
                continue;
            }
            const distance = Math.hypot(wallTile.rx - tile.rx, wallTile.ry - tile.ry);
            // A wall within one tile blocks movement through it.
            if (distance <= FIRESTORM_WALL_BLOCK_DISTANCE) {
                return { wall };
            }
        }
        return undefined;
    }

    /**
     * Refresh the list of live Firestorm walls.
     *
     * A wall is live only while its owner has an active firestorm, which the
     * engine exposes as `aresFirestormActive` on the player. The list is
     * sorted so the order never depends on the query's iteration order.
     */
    private refreshFirestormWalls(game: GameApi, playerName: string): void {
        const currentTick = game.getCurrentTick();
        if (this.firestormWallsAt !== null &&
            currentTick < this.firestormWallsAt + ARES_WEIGHTING_REFRESH_TICKS) {
            return;
        }
        this.firestormWallsAt = currentTick;
        const activeOwners = new Set<string>();
        for (const name of game.getPlayers()) {
            let playerData: any;
            try {
                playerData = game.getPlayerData(name);
            } catch {
                continue;
            }
            if (playerData?.aresFirestormActive === true) {
                activeOwners.add(name);
            }
        }
        const walls: UnitData[] = [];
        for (const relation of ["enemy", "self", "allied"] as const) {
            for (const id of game.getVisibleUnits(playerName, relation, (rules: any) =>
                rules?.firestormWall === true)) {
                const data = game.getUnitData(id);
                if (!data) {
                    continue;
                }
                if (!activeOwners.has(String(data.owner))) {
                    continue;
                }
                walls.push(data);
            }
        }
        walls.sort((first, second) =>
            first.tile.rx - second.tile.rx || first.tile.ry - second.tile.ry);
        this.firestormWalls = walls;
    }

    /**
     * Find an unreleased Ivan bomb whose blast area covers this unit.
     *
     * Ares lets a weapon plant a bomb on a unit; when the bomb goes off it
     * damages everything in its blast radius. The AI must not walk its own
     * units into that area, so it checks the visible hostiles for a charge
     * and, when one covers the unit, sends it to a safe tile instead.
     *
     * The radius comes from the AUTHORED warhead of the planted charge, so a
     * mod that authors a wide IvanBomb.Warhead makes the AI keep further
     * away. Returns undefined when nothing threatens the unit, which is the
     * vanilla path.
     */
    private findIvanBombHazard(
        game: GameApi,
        unit: UnitData,
    ): { safeSpot: Vector2 } | undefined {
        const unitTile = unit?.tile;
        if (!unitTile) {
            return undefined;
        }
        const threats = this.ivanBombThreats;
        if (!threats) {
            return undefined;
        }
        for (const threat of threats) {
            const distance = Math.hypot(threat.x - unitTile.rx, threat.y - unitTile.ry);
            if (distance > threat.radius) {
                continue;
            }
            // Move directly away from the bomb, one step at a time.
            const awayX = unitTile.rx - threat.x;
            const awayY = unitTile.ry - threat.y;
            const length = Math.max(1, Math.hypot(awayX, awayY));
            const step = threat.radius + 1;
            const safeX = Math.round(unitTile.rx + (awayX / length) * step);
            const safeY = Math.round(unitTile.ry + (awayY / length) * step);
            if (!game.mapApi.getTile(safeX, safeY)) {
                continue;
            }
            return { safeSpot: new Vector2(safeX, safeY) };
        }
        return undefined;
    }

    /**
     * Refresh the list of live Ivan bomb hazards.
     *
     * Only visible hostiles can carry a bomb the AI can see. The list is
     * rebuilt at a slow cadence because a bomb's danger area does not change
     * from tick to tick, and it keeps the per-tick cost flat.
     */
    private refreshIvanBombThreats(game: GameApi, playerName: string): void {
        const currentTick = game.getCurrentTick();
        if (this.ivanBombThreatsAt !== null &&
            currentTick < this.ivanBombThreatsAt + ARES_WEIGHTING_REFRESH_TICKS) {
            return;
        }
        this.ivanBombThreatsAt = currentTick;
        const threats: IvanBombThreat[] = [];
        for (const id of game.getVisibleUnits(playerName, "enemy")) {
            const data = game.getUnitData(id);
            const charge = data?.tntCharge;
            if (!charge?.hasCharge) {
                continue;
            }
            const radius = this.resolveIvanBombRadius(game, charge.warhead);
            if (radius <= 0) {
                continue;
            }
            threats.push({
                x: data!.tile.rx,
                y: data!.tile.ry,
                radius,
            });
        }
        // Sorted so the order never depends on the query's iteration order.
        threats.sort((first, second) => first.x - second.x || first.y - second.y);
        this.ivanBombThreats = threats;
    }

    /**
     * The blast radius of a planted charge, from the authored warhead.
     *
     * A warhead the rules cannot resolve falls back to the smallest blast,
     * so the AI never assumes a wide blast that the game will not produce.
     */
    private resolveIvanBombRadius(game: GameApi, warhead: string | undefined): number {
        if (!warhead) {
            return DEFAULT_IVAN_BOMB_RADIUS;
        }
        try {
            const rules = (game as any).rulesApi?.getWarhead?.(warhead);
            const spread = Number(rules?.cellSpread);
            if (Number.isFinite(spread) && spread >= 0) {
                return Math.trunc(spread);
            }
        } catch {
            // Fall through to the default.
        }
        return DEFAULT_IVAN_BOMB_RADIUS;
    }

    /**
     * Resolve the Ares target-weighting context, at most once per
     * ARES_WEIGHTING_REFRESH_TICKS ticks.
     *
     * The refresh interval keeps the per-tick cost flat: the context is a
     * rules read plus an own-buildings scan, and the authored data it
     * depends on changes far more slowly than the squad's target updates.
     */
    private resolveAresWeighting(
        game: GameApi,
        playerName: string,
    ): AresAttackWeightingContext | undefined {
        const currentTick = game.getCurrentTick();
        if (this.aresWeightingBuiltAt !== null &&
            currentTick < this.aresWeightingBuiltAt + ARES_WEIGHTING_REFRESH_TICKS) {
            return this.aresWeighting;
        }
        this.aresWeightingBuiltAt = currentTick;
        try {
            this.aresWeighting = buildAresAttackWeightingContext(game, playerName);
        } catch {
            // A malformed ruleset must never break the squad's targeting.
            this.aresWeighting = undefined;
        }
        return this.aresWeighting;
    }

    /**
     * Distilled OpenRA attack-or-flee evaluation: compare our strength with
     * the hostiles around the squad; flee when clearly outmatched or nearly
     * dead. Deterministic, arithmetic only.
     */
    private isLosingFight(
        game: GameApi,
        matchAwareness: MatchAwareness,
        units: UnitData[],
        centerOfMass: Vector2,
    ): boolean {
        if (units.length === 0) {
            return true;
        }
        const hostiles = matchAwareness
            .getHostilesNearPoint2d(centerOfMass, ATTACK_SCAN_AREA)
            .map(({ unitId }) => game.getUnitData(unitId))
            // Only things that actually fight count toward "losing": unarmed
            // economy structures inflated enemy power and caused false
            // Repelled retreats in enemy base assaults.
            .filter(
                (unit): unit is UnitData =>
                    !!unit &&
                    !isOwnedByNeutral(unit) &&
                    ((unit.rules as any).isSelectableCombatant || (unit.rules as any).isBaseDefense),
            );
        if (hostiles.length === 0) {
            return false;
        }
        const strength = (list: UnitData[]) =>
            list.reduce((sum, unit) => sum + unit.hitPoints * (unit.primaryWeapon ? 1 : 0.3), 0);
        const ownPower = strength(units);
        const enemyPower = strength(hostiles);
        const ratio = ownPower / Math.max(1, enemyPower);
        const totalMax = units.reduce((sum, unit) => sum + unit.maxHitPoints, 0);
        const healthAvg = totalMax > 0 ? units.reduce((sum, unit) => sum + unit.hitPoints, 0) / totalMax : 1;

        if (healthAvg < 0.35 && ratio < 1.2) {
            return true;
        }
        if (ratio < 0.4) {
            return true;
        }
        if (ratio < 0.6 && healthAvg < 0.75) {
            return true;
        }
        return false;
    }

    /**
     * Long-range units (V3, Prism...) kite out when hostiles get inside their
     * ring instead of trading at point blank.
     */
    private maybeStandOff(game: GameApi, unit: UnitData, hostiles: UnitData[]): BatchableAction | null {
        const range = unit.primaryWeapon?.maxRange ?? 0;
        if (range < STANDOFF_MIN_RANGE || unit.rules.movementZone === MovementZone.Fly) {
            return null;
        }
        const pos = new Vector2(unit.tile.rx, unit.tile.ry);
        const nearest = minBy(hostiles, (h) => pos.distanceTo(new Vector2(h.tile.rx, h.tile.ry)));
        if (!nearest) {
            return null;
        }
        const nearestPos = new Vector2(nearest.tile.rx, nearest.tile.ry);
        const distance = pos.distanceTo(nearestPos);
        if (distance >= range - 2.5) {
            return null;
        }
        // Back off along the threat axis to just inside max range.
        const away = pos.clone().sub(nearestPos);
        const length = Math.max(1, away.length());
        const backOff = Math.min(4, range - 1 - distance);
        const dest = new Vector2(
            Math.round(pos.x + (away.x / length) * backOff),
            Math.round(pos.y + (away.y / length) * backOff),
        );
        if (!game.mapApi.getTile(dest.x, dest.y)) {
            return null;
        }
        return manageMoveMicro(unit, dest);
    }

    /**
     * Cheap threat-aware routing: bend the approach through the flank with the
     * least diffuse sector threat. No pathfinding; 5 fixed candidates scored
     * by sampling the sector cache along both legs.
     */
    /**
     * Load the squad's infantry into one of the team's own transports.
     *
     * `TeamType.Loadable=yes` lets the squad's infantry ride in a transport
     * the team already has. Returns true when the team was put on the
     * transports, so the caller knows not to walk the approach.
     */
    private boardIntoOwnTransport(
        game: GameApi,
        actionBatcher: ActionBatcher,
        units: readonly UnitData[],
        currentTick: number,
    ): boolean {
        const transport = units.find(
            (unit) =>
                (unit.passengerSlotMax ?? 0) > 0 &&
                (unit.passengerSlotCount ?? 0) < (unit.passengerSlotMax ?? 0),
        );
        if (!transport) {
            return false;
        }
        const transportPos = new Vector2(transport.tile.rx, transport.tile.ry);
        const riders = units
            .filter(
                (unit) =>
                    (unit.type as any) === ObjectType.Infantry &&
                    new Vector2(unit.tile.rx, unit.tile.ry).distanceTo(transportPos) < LOADABLE_BOARDING_RADIUS,
            )
            .slice(0, (transport.passengerSlotMax ?? 0) - (transport.passengerSlotCount ?? 0));
        if (riders.length === 0) {
            return false;
        }
        // The transport must be idle before it accepts passengers.
        this.submitActionIfNew(
            actionBatcher,
            BatchableAction.noTarget(transport.id, OrderType.Stop),
            currentTick,
        );
        for (const rider of riders) {
            this.submitActionIfNew(
                actionBatcher,
                BatchableAction.toTargetId(rider.id, OrderType.EnterTransport, transport.id),
                currentTick,
            );
        }
        return true;
    }

    private getApproachPoint(
        game: GameApi,
        matchAwareness: MatchAwareness,
        centerOfMass: Vector2 | null,
        target: Vector2,
        currentTick: number,
    ): Vector2 {
        const from = centerOfMass ?? this.rallyArea;
        if (!from) {
            return target;
        }
        if (this.approachWaypoint && from.distanceTo(this.approachWaypoint) <= 6) {
            // Reached the waypoint; head straight in from here.
            this.approachWaypoint = null;
            this.waypointPickedAt = currentTick;
            return target;
        }
        if (this.waypointPickedAt === null || currentTick > this.waypointPickedAt + WAYPOINT_REFRESH_TICKS) {
            this.waypointPickedAt = currentTick;
            this.approachWaypoint = this.pickApproachWaypoint(game, matchAwareness, from, target);
        }
        return this.approachWaypoint ?? target;
    }

    private pickApproachWaypoint(
        game: GameApi,
        matchAwareness: MatchAwareness,
        from: Vector2,
        to: Vector2,
    ): Vector2 | null {
        const direct = from.distanceTo(to);
        if (direct < SECTOR_SAMPLE_STEP * 2) {
            return null;
        }
        const sectorCache = matchAwareness.getSectorCache();
        const mid = new Vector2((from.x + to.x) / 2, (from.y + to.y) / 2);
        const dirX = to.x - from.x;
        const dirY = to.y - from.y;
        const norm = Math.max(1, Math.sqrt(dirX * dirX + dirY * dirY));
        const perp = new Vector2(-dirY / norm, dirX / norm);

        const legThreat = (a: Vector2, b: Vector2): number | null => {
            const legLength = a.distanceTo(b);
            const steps = Math.max(1, Math.floor(legLength / SECTOR_SAMPLE_STEP));
            let total = 0;
            for (let i = 0; i <= steps; i++) {
                const x = Math.round(a.x + ((b.x - a.x) * i) / steps);
                const y = Math.round(a.y + ((b.y - a.y) * i) / steps);
                const cell = sectorCache.getCell?.(x, y);
                if (!cell?.value) {
                    continue;
                }
                total += Math.max(0, cell.value.diffuseThreatLevel ?? 0);
            }
            return total;
        };

        let best: { point: Vector2 | null; score: number } = { point: null, score: Number.POSITIVE_INFINITY };
        // The mission's lane decides how wide the approach arcs: center goes
        // straight, flank swings the sides, backdoor loops deep around.
        for (const offset of LANE_OFFSETS[this.lane]) {
            const candidate =
                offset === 0
                    ? null
                    : new Vector2(Math.round(mid.x + perp.x * offset), Math.round(mid.y + perp.y * offset));
            if (candidate && !game.mapApi.getTile(candidate.x, candidate.y)) {
                continue;
            }
            const via = candidate ?? mid;
            const threat = (legThreat(from, via) ?? 0) + (legThreat(via, to) ?? 0);
            // Wide lanes accept longer detours (the point IS the detour).
            const lengthPenalty = this.lane === "center" ? 0.5 : 0.15;
            const extraLength = from.distanceTo(via) + via.distanceTo(to) - direct;
            const score = threat + lengthPenalty * extraLength;
            if (score < best.score) {
                best = { point: candidate, score };
            }
        }
        return best.point;
    }

    /**
     * Sends an action to the actionBatcher if and only if the action is different from the last action we submitted to it.
     * Prevents spamming redundant orders, which affects performance and can also cause the unit to sit around doing nothing.
     * Null actions (e.g. out-of-ammo units left to rearm) are skipped, and an
     * in-flight order with a cooldown suppresses replacements until it expires
     * (unless bypassCooldown, e.g. the old order's target no longer exists).
     */
    private submitActionIfNew(
        actionBatcher: ActionBatcher,
        action: BatchableAction | null,
        currentTick: number,
        bypassCooldown: boolean = false,
    ) {
        if (!action) {
            return;
        }
        const last = this.lastOrderGiven[action.unitId];
        if (last) {
            if (last.action.isSameAs(action)) {
                return;
            }
            if (
                !bypassCooldown &&
                last.action.cooldownTicks > 0 &&
                currentTick < last.tick + last.action.cooldownTicks
            ) {
                return;
            }
        }
        actionBatcher.push(action);
        this.lastOrderGiven[action.unitId] = { action, tick: currentTick };
    }
}
