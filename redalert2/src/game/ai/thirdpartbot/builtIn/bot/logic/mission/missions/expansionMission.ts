import {
    ActionsApi,
    BotContext,
    Box2,
    GameApi,
    GameMath,
    GameObjectData,
    ObjectType,
    OrderType,
    PlayerData,
    Rectangle,
    Tile,
    UnitData,
    Vector2,
} from "../../../../game-api";
import {
    Mission,
    MissionAction,
    disbandMission,
    noop,
    requestSpecificUnits,
    requestUnits,
    requestUnitsWithSamePriority,
} from "../mission";
import { MatchAwareness } from "../../awareness";
import { MissionController } from "../missionController";
import { DebugLogger, isTechnoRulesObject, maxBy, minBy, toPathNode, toVector2 } from "../../common/utils";
import { ActionBatcher } from "../actionBatcher";
import { getCachedTechnoRules } from "../../common/rulesCache";
import { canBuildOnTile } from "../../common/tileUtils";
import { MissionContext, SupabotContext } from "../../common/context";
import { shouldAiUseNormalBase } from "../../common/aresAiRules";

const ORDER_COOLDOWN_TICKS = 60;

const mcvTypes = ["AMCV", "SMCV", "PCV"];

const CONYARD_SCAN_DISTANCE = 15; // distance to check a conyard is already in place
const CONYARD_DEPLOY_SCAN_DISTANCE = 10; // distance to check for a deployable location
const CONYARD_DEPLOY_DISTANCE = 5;

/**
 * A mission that tries to create an MCV (if it doesn't exist) and deploy it somewhere it can be deployed.
 */
export class ExpansionMission extends Mission {
    private destination: Vector2 | null = null;
    private lastOrderAt: number | null = null;

    private lastOrderDeploy = false;
    private deployAttempts = 0;
    private static readonly MAX_DEPLOY_ATTEMPTS = 8;

    constructor(
        uniqueName: string,
        private priority: number,
        private selectedMcvId: number | null,
        private candidates: Vector2[],
        logger: DebugLogger,
    ) {
        super(uniqueName, logger);
        if (candidates.length === 1) {
            this.destination = candidates[0];
        } else if (candidates.length === 0) {
            throw new Error("ExpansionMission requires at least one candidate location");
        }
    }

    public _onAiUpdate(context: MissionContext): MissionAction {
        const { game, matchAwareness, actionBatcher } = context;
        const actionsApi = context.player.actions;
        const playerData = context.game.getPlayerData(context.player.name);
        const mcvs = this.getUnitsOfTypes(game, ...mcvTypes);
        if (mcvs.length === 0) {
            // Perhaps we deployed already (or the unit was destroyed), end the mission.
            if (this.lastOrderAt !== null) {
                return disbandMission();
            }
            // We need an mcv!
            if (this.selectedMcvId && !!game.getUnitData(this.selectedMcvId)) {
                return requestSpecificUnits([this.selectedMcvId], this.priority);
            }
            return requestUnitsWithSamePriority(mcvTypes, this.priority);
        }

        // use the highest-hp MCV
        const selectedMcvUnit = maxBy(mcvs, (mcv) => mcv.hitPoints)!;
        this.selectedMcvId = selectedMcvUnit?.id ?? null;

        if (this.destination) {
            return this.moveMcvToDestination(
                game,
                actionsApi,
                playerData,
                matchAwareness,
                actionBatcher,
                selectedMcvUnit,
            );
        } else {
            const reachableCandidates = this.candidates
                .map((candidate) => game.mapApi.getTile(candidate.x, candidate.y))
                .filter((t): t is Tile => !!t)
                .filter((t) => {
                    try {
                        const path = game.mapApi.findPath(
                            selectedMcvUnit.rules.speedType!,
                            toPathNode(selectedMcvUnit.tile, !!selectedMcvUnit.onBridge),
                            toPathNode(t, false),
                            { bestEffort: true, maxExpandedNodes: 1500 },
                        );
                        return path.length > 0;
                    } catch (_err) {
                        return false;
                    }
                });
            const closestReachableCandidate = minBy(reachableCandidates, (candidate) => {
                return toVector2(selectedMcvUnit.tile).distanceTo(toVector2(candidate));
            });
            if (!closestReachableCandidate) {
                // can't reach any candidates yet, return to start location
                this.destination = playerData.startLocation;
            } else {
                this.destination = toVector2(closestReachableCandidate);
            }
            return noop();
        }
    }

    public moveMcvToDestination(
        gameApi: GameApi,
        actionsApi: ActionsApi,
        playerData: PlayerData,
        matchAwareness: MatchAwareness,
        actionBatcher: ActionBatcher,
        mcv: UnitData,
    ) {
        if (!this.destination) {
            return noop();
        }
        // if there's a conyard near the destination, we're done.
        const conYards = gameApi
            .getUnitsInArea(
                new Box2(
                    this.destination.clone().subScalar(CONYARD_SCAN_DISTANCE),
                    this.destination.clone().addScalar(CONYARD_SCAN_DISTANCE),
                ),
            )
            .map((id) => getCachedTechnoRules(gameApi, id))
            .filter((r) => r?.constructionYard);
        if (conYards.length > 0) {
            return disbandMission();
        }
        const isClose = toVector2(mcv.tile).distanceTo(this.destination) <= CONYARD_DEPLOY_DISTANCE;
        const canOrder = !this.lastOrderAt || gameApi.getCurrentTick() > this.lastOrderAt + ORDER_COOLDOWN_TICKS;
        if (!canOrder) {
            return noop();
        }
        if (isClose) {
            this.deployAttempts++;
            // If too many failed attempts at this location, find a new deployable spot
            if (this.deployAttempts > ExpansionMission.MAX_DEPLOY_ATTEMPTS) {
                const deployableLocations = findDeployableLocations(
                    playerData.name,
                    gameApi,
                    {
                        x: mcv.tile.rx - CONYARD_DEPLOY_SCAN_DISTANCE,
                        y: mcv.tile.ry - CONYARD_DEPLOY_SCAN_DISTANCE,
                        width: CONYARD_DEPLOY_SCAN_DISTANCE * 2,
                        height: CONYARD_DEPLOY_SCAN_DISTANCE * 2,
                    },
                    mcv.rules.deploysInto,
                );
                const bestLocation = minBy(deployableLocations, (d) => toVector2(mcv.tile).distanceToSquared(d));
                if (bestLocation) {
                    // Update destination to the new deployable location
                    this.destination = bestLocation.clone();
                    this.deployAttempts = 0;
                    this.lastOrderDeploy = false;
                    actionsApi.orderUnits([mcv.id], OrderType.Move, bestLocation.x, bestLocation.y);
                } else {
                    // No deployable location found at all, scatter and retry
                    actionsApi.orderUnits([mcv.id], OrderType.Scatter);
                    this.deployAttempts = 0;
                }
                this.lastOrderAt = gameApi.getCurrentTick();
                return noop();
            }

            if (!this.lastOrderDeploy) {
                actionsApi.orderUnits([mcv.id], OrderType.DeploySelected);
                this.lastOrderDeploy = true;
            } else {
                // Deploy failed, find a nearby clear spot and move there
                const deployableLocations = findDeployableLocations(
                    playerData.name,
                    gameApi,
                    {
                        x: mcv.tile.rx - CONYARD_DEPLOY_SCAN_DISTANCE,
                        y: mcv.tile.ry - CONYARD_DEPLOY_SCAN_DISTANCE,
                        width: CONYARD_DEPLOY_SCAN_DISTANCE * 2,
                        height: CONYARD_DEPLOY_SCAN_DISTANCE * 2,
                    },
                    mcv.rules.deploysInto,
                );
                const bestLocation = minBy(deployableLocations, (d) => toVector2(mcv.tile).distanceToSquared(d));

                if (bestLocation) {
                    // Update destination so next cycle we move toward this new spot
                    this.destination = bestLocation.clone();
                    actionsApi.orderUnits([mcv.id], OrderType.Move, bestLocation.x, bestLocation.y);
                } else {
                    actionsApi.orderUnits([mcv.id], OrderType.Scatter);
                }
                this.lastOrderDeploy = false;
            }
            this.lastOrderAt = gameApi.getCurrentTick();
        } else if (!isClose) {
            // find a 4x4 area near the destination that is clear.
            const rx = this.destination.x;
            const ry = this.destination.y;
            actionsApi.orderUnits([mcv.id], OrderType.Move, rx, ry);
            this.lastOrderAt = gameApi.getCurrentTick();
        }
        return noop();
    }

    public getGlobalDebugText(): string | undefined {
        return `Expand with MCV ${this.selectedMcvId}`;
    }

    public getPriority() {
        return this.priority;
    }
}

function findDeployableLocations(playerName: string, gameApi: GameApi, rectangle: Rectangle, rules: string) {
    const tiles = gameApi.map.getTilesInRect(rectangle);
    const { foundation, foundationCenter } = gameApi.getBuildingPlacementData(rules);
    const cells = foundation.cells?.length
        ? foundation.cells
        : Array.from({ length: foundation.width * foundation.height }, (_, index) => ({
            x: Math.floor(index / foundation.height),
            y: index % foundation.height,
        }));

    // Test the actual occupied cells instead of looking for a rectangular
    // block. This keeps MCV deployment valid for Ares custom foundations with
    // holes or irregular silhouettes while preserving the vanilla behavior.
    return tiles
        .filter((origin) => cells.every((cell) => {
            const tile = gameApi.mapApi.getTile(origin.rx + cell.x, origin.ry + cell.y);
            return !!tile && canBuildOnTile(tile, gameApi);
        }))
        .map((origin) => toVector2(origin).add(foundationCenter));
}

export class PackConyardMission extends Mission {
    constructor(
        uniqueName: string,
        private conyardId: number,
        logger: DebugLogger,
        private readonly onOrdinaryPack?: (tick: number) => void,
    ) {
        super(uniqueName, logger);
    }

    public _onAiUpdate(context: MissionContext): MissionAction {
        const { game } = context;
        const actionsApi = context.player.actions;
        const conyardOrMcv = game.getGameObjectData(this.conyardId);
        if (!conyardOrMcv) {
            // maybe it died, or unpacked already
            return disbandMission();
        }
        const admission = game.getOrdinaryAiConyardPackAdmission?.(context.player.name, this.conyardId);
        if (admission !== undefined && (!admission || context.hasBuildingRequestInCurrentPass?.())) {
            // Let the ordinary construction request win, without consuming
            // the expansion cooldown or touching the production queue.
            return disbandMission();
        }
        if (admission === true && game.hasOrdinaryCoastalYardAiPolicy?.()) {
            const deferred = context.deferredOrdinaryConyardPack;
            if (deferred && !deferred.emit) {
                deferred.emit = () => {
                    if (game.getOrdinaryAiConyardPackAdmission(context.player.name, this.conyardId) !== true) return;
                    const current = game.getGameObjectData(this.conyardId);
                    if (!current) return;
                    actionsApi.orderUnits([this.conyardId], OrderType.Move, current.tile.rx, current.tile.ry);
                    this.onOrdinaryPack?.(game.getCurrentTick());
                };
            }
            // The emitted Add witness is tested after the queue controller;
            // no speculative Move or cooldown has been consumed yet.
            return disbandMission();
        }
        actionsApi.orderUnits([this.conyardId], OrderType.Move, conyardOrMcv.tile.rx, conyardOrMcv.tile.ry);
        if (admission === true) {
            this.onOrdinaryPack?.(game.getCurrentTick());
            // One eligible order starts the normal morph task. Do not keep
            // ordering a yard whose BuildDown is already in progress.
            return disbandMission();
        }
        return noop();
    }

    public getGlobalDebugText(): string | undefined {
        return `Pack conyard ${this.conyardId}`;
    }

    public getPriority() {
        return 10000;
    }
}

const CONYARD_PACK_COOLDOWN = 15 * 60 * 6; // 6 mins
const DO_NOT_EXPAND_BEFORE_TICKS = 15 * 60 * 6; // 6 minutes

/**
 * Unit-request priority for expansion. Deliberately below Harvester's 15 (the
 * highest weight in the vehicle pool) so economy always outbids expansion.
 *
 * This used to be 100 — roughly 7x the top of the scale the production side
 * actually works on — which meant an expansion mission owned the war factory
 * outright for as long as it lived, and the bot bought MCV after MCV instead of
 * miners or tanks. That is both the "they keep making lots of MCVs" symptom and
 * a large part of why attacks never materialised.
 */
const EXPANSION_UNIT_PRIORITY = 12;
/** Hard ceiling regardless of economy — past this it is sprawl, not strategy. */
const MAX_CONYARDS = 3;

export class ExpansionMissionFactory {
    constructor(private lastConyardPackAt = Number.MIN_VALUE) {}
    getName(): string {
        return "ExpansionMissionFactory";
    }

    maybeCreateMissions(context: SupabotContext, missionController: MissionController, logger: DebugLogger): void {
        const { game, player, matchAwareness } = context;
        const playerData = game.getPlayerData(player.name);
        const mcvs = game.getVisibleUnits(player.name, "self", (r) => game.getGeneralRules().baseUnit.includes(r.name));
        const expandToCandidates = matchAwareness.getNextExpansionCandidates();

        // This is used for deploying the initial MCV.
        if (game.getCurrentTick() < DO_NOT_EXPAND_BEFORE_TICKS) {
            mcvs.forEach((mcv) => {
                missionController.addMission(
                    new ExpansionMission(
                        "initial-deploy-mcv-" + mcv,
                        EXPANSION_UNIT_PRIORITY,
                        mcv,
                        [playerData.startLocation],
                        logger,
                    ),
                );
            });
        } else if (expandToCandidates.length > 0) {
            // Expanding with an MCV is a legitimate strategy, so this is an
            // economic precondition rather than a ban: earn the extra base.
            // One additional construction yard per two refineries of standing
            // economy. A bot on a single refinery gets none (that is the case
            // that looked like MCVs "all over the place" — three construction
            // yards while still mining with one refinery); a bot running four
            // refineries can genuinely support three bases.
            const conyards = game.getVisibleUnits(player.name, "self", (r) => r.constructionYard).length;
            const refineries = game.getVisibleUnits(player.name, "self", (r) => r.refinery).length;
            const affordableConyards = Math.min(MAX_CONYARDS, 1 + Math.floor(refineries / 2));
            if (conyards < affordableConyards) {
                mcvs.forEach((mcv) => {
                    missionController.addMission(
                        new ExpansionMission(
                            "expansion-mcv-" + mcv,
                            EXPANSION_UNIT_PRIORITY,
                            mcv,
                            expandToCandidates,
                            logger,
                        ),
                    );
                });
            }
        }

        const threatCache = matchAwareness.getThreatCache();
        if (!expandToCandidates[0] || !threatCache) {
            return;
        }

        if (
            game.getCurrentTick() < DO_NOT_EXPAND_BEFORE_TICKS ||
            game.getCurrentTick() < this.lastConyardPackAt + CONYARD_PACK_COOLDOWN
        ) {
            return;
        }

        // Antares' AIBaseNormal makes the AI use the normal (non-inner) base
        // layout: it keeps its buildings together around one construction
        // yard instead of spreading them out over separate bases. Without
        // the flag the AI expands as it always has.
        if (shouldAiUseNormalBase(game)) {
            return;
        }

        // if we have a war factory and at least 1 refinery, try expand
        const conYards = game.getVisibleUnits(player.name, "self", (r) => r.constructionYard);
        const warFactories = game.getVisibleUnits(player.name, "self", (r) => r.weaponsFactory);
        const isSafeToExpand = threatCache.totalAvailableAntiGroundFirepower > threatCache.totalOffensiveLandThreat;
        const refineries = game.getVisibleUnits(player.name, "self", (r) => r.refinery);
        if (conYards.length === 0 || warFactories.length === 0 || refineries.length === 0 || !isSafeToExpand) {
            return;
        }
        const selectedConyard = game.getGameObjectData(conYards[0])!;
        const refineryNearconyard = game
            .getUnitsInArea(
                new Box2(toVector2(selectedConyard.tile).subScalar(10), toVector2(selectedConyard.tile).addScalar(14)),
            )
            .map((id) => game.getGameObjectData(id))
            .filter(isTechnoRulesObject)
            .filter((obj) => obj.rules.refinery);
        if (refineryNearconyard.length > 0) {
            const admission = game.getOrdinaryAiConyardPackAdmission?.(player.name, selectedConyard.id);
            if (admission !== undefined && (!admission || context.deferredOrdinaryConyardPack?.emit ||
                [...missionController.getRequestedUnitTypes().values()].some(request => request.specificLocation !== null))) return;
            const mission = new PackConyardMission("pack-up-" + selectedConyard.id, selectedConyard.id, logger,
                admission === undefined ? undefined : tick => { this.lastConyardPackAt = tick; });
            const accepted = missionController.addMission(mission);
            if (admission !== undefined && !accepted) return;
            logger("Time to pack the conyard and expand", false);
            if (admission === undefined) this.lastConyardPackAt = game.getCurrentTick();
        } else {
            logger("Not time to pack up, no refinery yet");
        }
    }
}
