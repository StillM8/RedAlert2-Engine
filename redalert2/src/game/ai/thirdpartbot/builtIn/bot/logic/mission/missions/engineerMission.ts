import { GameApi, GameObjectData, OrderType, SideType, SpeedType, UnitData } from "../../../../game-api";
import {
    Mission,
    MissionAction,
    disbandMission,
    noop,
    requestUnits,
    requestUnitsWithSamePriority,
} from "../mission";
import { MissionController } from "../missionController";
import { DebugLogger, toPathNode, toVector2 } from "../../common/utils";
import { computeAdjacentRect, getAdjacentTiles } from "../../common/tileUtils";
import { MissionContext, SupabotContext } from "../../common/context";
import { UnitComposition } from "../../../strategy/strategy";
import { buildAresSecretLabValue } from "../../common/aresAiContext";

const CAPTURE_COOLDOWN_TICKS = 30;

enum EngineerMissionState {
    Preparing = 0,
    Capturing = 1,
}

const LOST_ENGINEER = "lost_engineer";
const NO_PATH = "no_path";

/**
 * The base priority of a capture mission.
 *
 * A secret lab with a good authored boon is worth more than an ordinary
 * tech grab, so its mission outbids the plain one. The bonus is derived from
 * the EXPECTED value of the authored boon list, so it is data-driven and
 * zero for a content that authors no usable boon.
 */
const CAPTURE_BASE_PRIORITY = 100;

/**
 * A mission that tries to send an engineer into a building (e.g. to capture tech building or repair bridge)
 */
export class EngineerMission extends Mission {
    private state = EngineerMissionState.Preparing;
    private lastCaptureAttemptTick = -1;

    constructor(
        uniqueName: string,
        private priority: number,
        private captureTargetId: number,
        private escortLevel: number,
        logger: DebugLogger,
    ) {
        super(uniqueName, logger);
    }

    get targetId() {
        return this.captureTargetId;
    }

    public _onAiUpdate(context: MissionContext): MissionAction {
        const { game } = context;
        const actionsApi = context.player.actions;
        const playerData = game.getPlayerData(context.player.name);
        const configuredEngineer = playerData.country?.sideDefinition?.engineer || game.getGeneralRules().engineer;
        const engineerNames = [...new Set(["SENGINEER", "ENGINEER", "YENGINEER", configuredEngineer].filter(Boolean))];
        const engineers = this.getUnitsOfTypes(game, ...engineerNames);

        const target = game.getGameObjectData(this.captureTargetId);
        if (!target || !target.tile || target.owner === playerData.name) {
            // Target gone (or in a tile-less limbo state) or already captured.
            return disbandMission();
        }

        if (engineers.length === 0 && this.state === EngineerMissionState.Capturing) {
            // Engineer died and we already tried to capture
            return disbandMission(LOST_ENGINEER);
        }

        if (this.state === EngineerMissionState.Preparing) {
            const composition: UnitComposition = {};
            switch (playerData.country!.side) {
                case SideType.Nod:
                    composition["SENGINEER"] = 1;
                    composition["DOG"] = Math.max(0, this.escortLevel - 1); // 0, 1, 2
                    composition["HTNK"] = Math.max(0, this.escortLevel - 2); // 0, 0, 1
                    break;
                case SideType.GDI:
                    composition["ENGINEER"] = 1;
                    composition["ADOG"] = Math.max(0, this.escortLevel - 1); // 0, 1, 2
                    composition["MTNK"] = Math.max(0, this.escortLevel - 2); // 0, 0, 1
                    break;
                case SideType.Yuri:
                    composition["YENGINEER"] = 1;
                    composition["INIT"] = Math.max(0, this.escortLevel - 1); // 0, 1, 2
                    composition["LTNK"] = Math.max(0, this.escortLevel - 2); // 0, 0, 1
                    break;
                default: {
                    // A custom Ares side has no safe Allied/Soviet/Yuri
                    // escort template. Use its declared engineer and let the
                    // generic mission proceed with an engineer-only capture
                    // group rather than silently treating the side as Soviet.
                    composition[configuredEngineer] = 1;
                    break;
                }
            }
            const missingUnits = this.getMissingUnits(game, composition);
            if (missingUnits.length > 0) {
                return requestUnitsWithSamePriority(
                    missingUnits.map(([unitName]) => unitName),
                    this.priority,
                );
            }
            this.state = EngineerMissionState.Capturing;
        }

        if (
            this.state === EngineerMissionState.Capturing &&
            game.getCurrentTick() > this.lastCaptureAttemptTick + CAPTURE_COOLDOWN_TICKS
        ) {
            const engineer = engineers[0];
            if (!engineer || !canReachStructure(game, engineer, target)) {
                return disbandMission(NO_PATH);
            }
            actionsApi.orderUnits([engineer.id], OrderType.Capture, this.captureTargetId);
            const escortUnits = this.getUnitsOfTypes(game, "DOG", "HTNK", "ADOG", "MTNK", "INIT", "LTNK");
            if (escortUnits.length > 0) {
                actionsApi.orderUnits(
                    escortUnits.map((u) => u.id),
                    OrderType.Guard,
                    engineer.id,
                );
            }
            // Add a cooldown to deploy attempts.
            this.lastCaptureAttemptTick = game.getCurrentTick();
        }
        return noop();
    }

    public getGlobalDebugText(): string | undefined {
        return undefined;
    }

    public getPriority() {
        return this.priority;
    }
}

function canReachStructure(gameApi: GameApi, engineer: UnitData, target: GameObjectData) {
    if (!engineer?.tile || !target?.tile) {
        return false;
    }
    const reachabilityMap = gameApi.map.getReachabilityMap(SpeedType.Foot, true);
    // unfortunately we have to test tiles around the target, because the target blocks pathing
    const range = computeAdjacentRect(toVector2(target.tile), target.foundation, 1);
    const adjacentTiles = getAdjacentTiles(gameApi, range, false);
    for (const tile of adjacentTiles) {
        if (
            reachabilityMap.isReachable(toPathNode(engineer.tile, engineer.onBridge ?? false) as any, toPathNode(tile, false) as any)
        ) {
            return true;
        }
    }
    return false;
}

const TECH_CHECK_INTERVAL_TICKS = 300;
const MAX_CAPTURE_ATTEMPT_COUNT = 3;

export class EngineerMissionFactory {
    private lastCheckAt = 0;
    private lostEngineerCounts: { [buildingId: number]: number } = {};
    private noPathCounts: { [buildingId: number]: number } = {};

    getName(): string {
        return "EngineerMissionFactory";
    }

    maybeCreateMissions(context: SupabotContext, missionController: MissionController, logger: DebugLogger): void {
        const { game } = context;
        const playerData = game.getPlayerData(context.player.name);
        if (!(game.getCurrentTick() > this.lastCheckAt + TECH_CHECK_INTERVAL_TICKS)) {
            return;
        }
        this.lastCheckAt = game.getCurrentTick();
        // Ares secret lab: a lab is a capturable building whose capture pays
        // a bonus, so it is worth an engineer trip even when it is not a
        // cash-producing tech building. The generic filter below stays
        // exactly as it was for a content that authors no labs.
        const eligibleTechBuildings = game.getVisibleUnits(
            playerData.name,
            "hostile",
            (r) => r.capturable && (r.produceCashAmount > 0 || r.secretLab === true),
        );

        eligibleTechBuildings.forEach((techBuildingId) => {
            if (
                this.lostEngineerCounts[techBuildingId] >= MAX_CAPTURE_ATTEMPT_COUNT ||
                this.noPathCounts[techBuildingId] >= MAX_CAPTURE_ATTEMPT_COUNT
            ) {
                return;
            }
            const escortLevel = (this.lostEngineerCounts[techBuildingId] ?? 0) + 1;
            // Ares secret lab: capturing a lab pays a bonus drawn from the
            // authored boon list, so a lab whose expected boon is worth more
            // outbids an ordinary tech grab. A building with no authored boon
            // gets the base priority, which is exactly the vanilla one.
            const buildingRules = game.getGameObjectData(techBuildingId)?.rules;
            const secretLabValue = buildAresSecretLabValue(game, buildingRules);
            const priority = CAPTURE_BASE_PRIORITY + Math.round(secretLabValue / 100);
            missionController.addMission(
                new EngineerMission("capture-" + techBuildingId, priority, techBuildingId, escortLevel, logger).withOnFinish(
                    (unitIds, reason) => {
                        if (reason === LOST_ENGINEER) {
                            this.lostEngineerCounts[techBuildingId] =
                                (this.lostEngineerCounts[techBuildingId] ?? 0) + 1;
                        } else if (reason === NO_PATH) {
                            this.noPathCounts[techBuildingId] = (this.noPathCounts[techBuildingId] ?? 0) + 1;
                        }
                    },
                ),
            );
        });
    }
}
