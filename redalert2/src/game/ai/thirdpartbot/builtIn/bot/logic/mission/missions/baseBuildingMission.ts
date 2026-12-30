import { aresPlanDifficultyIndex } from "@/extensions/ares/AresAiBuildCounts";
import { ObjectType } from "@/engine/type/ObjectType";
import { BuildCat } from "@/game/rules/TechnoRules";
import { GameApi, PlayerData, QueueStatus, QueueType, TechnoRules } from "../../../../game-api";
import { MissionContext } from "../../common/context";
import { DebugLogger, maxBy } from "../../common/utils";
import { buildStructureAtLocation, Mission, MissionAction, noop } from "../mission";
import { GlobalThreat } from "../../threat/threat";
import {
    BUILDING_NAME_TO_RULES,
    DEFAULT_BUILDING_PRIORITY,
    getDefaultPlacementLocation,
} from "../../building/buildingRules";
import { AntiGroundStaticDefence } from "../../building/antiGroundStaticDefence";
import { AntiAirStaticDefence } from "../../building/antiAirStaticDefence";
import { PowerPlant } from "../../building/powerPlant";
import { queueTypeToName } from "../../building/queueController";
import { EffectiveBotConfig } from "../../../../botProfiles";

// Tier/tech unlock structures: a teching personality rushes these, a rusher
// deprioritizes them. Superweapon buildings ride the same knob.
const TECH_STRUCTURE_NAMES = new Set([
    "GATECH", "NATECH", "YATECH",
    "GAAIRC", "AMRADR", "NARADR", "NAPSIS", "NACLON",
    "GAWEAT", "GACSPH", "NAMISL", "NAIRON", "YAPPET", "YAGNTC",
    "GASPYSAT", "GAOREP", "GAGAP", "GAROBO",
]);

// Production buildings that a cash-rich bot doubles down on (OpenRA's
// "spend as fast as we earn" rule): parallel factories instead of a bank.
const PRODUCTION_STRUCTURE_NAMES = new Set([
    "GAWEAP", "NAWEAP", "YAWEAP",
    "GAPILE", "NAHAND", "YABRCK",
]);
const CASH_RICH_THRESHOLD = 5000;

// Retail difficulty texture (probed rulesmd): easy AIs are nearly undefended
// (6 statics vs 25 on brutal), run leaner economies (AIExtraRefineries=2,1,0;
// AISlaveMinerNumber=4,3,2).
// Must sit BELOW the sum of the per-type limits in buildingRules.ts (~10-12 per
// faction) or the difficulty budget can never bind and every difficulty
// fortifies identically.
const DEFENSE_CAP_BY_DIFFICULTY: Record<string, number> = { brutal: 11, normal: 7, easy: 3 };
const EXTRA_REFINERIES_BY_DIFFICULTY: Record<string, number> = { brutal: 2, normal: 1, easy: 0 };
const SLAVE_MINERS_BY_DIFFICULTY: Record<string, number> = { brutal: 4, normal: 3, easy: 2 };
const REFINERY_NAMES = new Set(["GAREFN", "NAREFN"]);
const SLAVE_MINER_NAME = "YAREFN";

// Safety net: absolute per-type copy cap for non-defense structures.
const SAME_STRUCTURE_HARD_CAP = 8;

// While a structure is in production, the placement search only needs to be
// fresh when the building actually completes — not every mission pass.
const QUEUED_PLACEMENT_REFRESH_TICKS = 60;

// Legacy mission encompassing the old "build queue" logic.
export class BaseBuildingMission extends Mission {
    private cachedPlacement: { name: string; location: { rx: number; ry: number }; at: number } | null = null;
    private readonly countryPowerPlantLogic = new PowerPlant();
    private countryPowerPlants?: { country: unknown; rules: unknown; selected?: ReadonlySet<TechnoRules> };

    constructor(
        private queueType: QueueType,
        logger: DebugLogger,
        private config?: EffectiveBotConfig,
        private authoredBuildingCounts: ReadonlyMap<string, number> = new Map(),
    ) {
        super(`building-mission-${queueTypeToName(queueType)}`, logger);
    }

    _onAiUpdate(context: MissionContext): MissionAction {
        const options = context.player.production.getAvailableObjects(this.queueType);
        const playerData = context.game.getPlayerData(context.player.name);

        // Structure queues hold a single item, so while something is in
        // production the "best available" recomputation flips to the next-best
        // building. Committing to a new choice every tick makes the queue
        // controller dequeue the in-progress item and the bot oscillates
        // forever without completing anything. Stick with the current item
        // until it is placed.
        const queueData = context.player.production.getQueueData(this.queueType);
        if (queueData.status !== QueueStatus.Idle && queueData.items.length > 0) {
            const current = queueData.items[0].rules;
            if (this.queueType===QueueType.Structures && context.game.isOrdinaryCoastalAiYard?.(current)) {
                // The v2 yard's single committed ticket is managed by the
                // queue controller's dedicated waterside placement search.
                this.cachedPlacement=null;
                return noop();
            }
            // The full placement search (adjacency + crowding scoring over
            // hundreds of tiles) used to run EVERY pass for the whole
            // multi-hundred-tick production; refresh it sparsely instead.
            const currentTick = context.game.getCurrentTick();
            let location: { rx: number; ry: number } | undefined;
            if (
                this.cachedPlacement &&
                this.cachedPlacement.name === current.name &&
                currentTick < this.cachedPlacement.at + QUEUED_PLACEMENT_REFRESH_TICKS
            ) {
                location = this.cachedPlacement.location;
            } else {
                const fresh = this.getBestLocationForStructure(context.game, playerData, current);
                if (fresh) {
                    location = fresh;
                    this.cachedPlacement = { name: current.name, location: fresh, at: currentTick };
                } else if (this.cachedPlacement?.name === current.name) {
                    // A placement miss is usually TRANSIENT — a unit parked on
                    // the spot, or an adjacency ring that is momentarily full.
                    // Dropping the location here returned noop(), which deleted
                    // the mission request, which made the queue controller
                    // cancel the in-progress structure — and at Ready that
                    // structure is already 100% PAID FOR. The bot then looped
                    // build -> pay -> cancel -> refund -> rebuild and never
                    // landed anything, which is how one ended up with a
                    // construction yard, a power plant and a refinery frozen at
                    // 15%. Keep the last known location so the request survives;
                    // if it is genuinely unplaceable, the engine's own
                    // placement-failure backoff handles it at Ready.
                    location = this.cachedPlacement.location;
                    this.cachedPlacement = { name: current.name, location, at: currentTick };
                } else {
                    this.cachedPlacement = null;
                }
            }
            if (location) {
                const {priority,planTarget} = this.assessBuilding(
                    current,
                    context.game,
                    playerData,
                    context.matchAwareness.getThreatCache(),
                );
                // NEGATIVE = hard count cap: stop requesting so the queue
                // controller cancels at Ready (the bio-reactor/power-plant
                // farm fix — the dangling request otherwise re-queues the same
                // structure forever). Priority exactly 0 is TRANSIENT ("not
                // wanted right now": credits momentarily at 0 on an
                // onlyBuildWhenFloatingCredits structure, or the threat that
                // justified a defence receded) — dropping the request there
                // makes the bot build to 100% and refund, forever. Finish it.
                if (priority < 0) {
                    this.cachedPlacement = null;
                    return noop();
                }
                return buildStructureAtLocation(current.name, Math.max(priority, 1), location.rx, location.ry, planTarget);
            }
            return noop();
        }

        if (options.length === 0) {
            return noop();
        }

        const { game, matchAwareness } = context;
        const threatCache = matchAwareness.getThreatCache();

        const optionWithPriority = options.map((option) => {
            return {
                option,
                ...this.assessBuilding(option, game, playerData, threatCache),
            };
        });

        const bestOption = maxBy(optionWithPriority, (option) => option.priority);

        if (!bestOption || bestOption.priority <= 0) {
            return noop();
        }

        const bestLocation = this.getBestLocationForStructure(game, playerData, bestOption.option);

        if (!bestLocation) {
            return noop();
        }

        return buildStructureAtLocation(bestOption.option.name, bestOption.priority, bestLocation.rx, bestLocation.ry, bestOption.planTarget);
    }

    getGlobalDebugText(): string | undefined {
        return undefined;
    }

    getPriority(): number {
        return 0;
    }

    /**
     * Antares `AI.BaseDefenseCounts`.
     *
     * The side may author its own per-difficulty static-defense budget.
     * Undefined means the retail budget applies.
     */
    private getAresDefenseCap(playerStatus: PlayerData): number | undefined {
        const side = playerStatus?.country?.sideDefinition;
        const counts = side?.baseDefense?.counts;
        if (!counts?.length) {
            return undefined;
        }
        const difficultyIndex = aresPlanDifficultyIndex(this.config?.difficultyId);
        if (difficultyIndex === undefined) {
            return undefined;
        }
        if (difficultyIndex >= counts.length) {
            return undefined;
        }
        return counts[difficultyIndex];
    }
    private assessBuilding(option: TechnoRules, game: GameApi, player: PlayerData, threat: GlobalThreat | null):
        {priority:number; planTarget?:number} {
        const priority = this.getPriorityForBuildingOption(option,game,player,threat);
        // These are extra base-plan entries, not a hard cap. Preserve independent
        // economy/defense requests and Ares' explicitly authored count vectors.
        if(priority>=1 || this.authoredBuildingCounts.has(option.name) || option.constructionYard)
            return {priority};
        const entry=game.rulesApi?.npatchBasePlanningCounts?.get(option.name);
        if(entry && entry.sideId.toLowerCase()===player.country?.sideId?.toLowerCase() &&
            (entry.count>1 || !BUILDING_NAME_TO_RULES.has(option.name))) {
            const owned=game.getVisibleUnits(player.name,"self",r=>r.name===option.name).length;
            if(owned<entry.count)return {priority:1,planTarget:entry.count};
        }
        return {priority};
    }
    /** Antares HouseTypeExt::GetPowerplants uses the country's explicit
     * BuildingTypes. This ordinary structure-queue slice classifies real
     * positive registered generators and leaves stock fallback untouched
     * when none are recognized. The normal production availability set,
     * rather than this list, still decides owner/prerequisites/buildability.
     * Rules and country authoring are immutable within a match; cache the
     * exact rule identities rather than scanning every type every AI pass. */
    private getCountryPowerPlants(game: GameApi, player: PlayerData): ReadonlySet<TechnoRules> | undefined {
        if (this.queueType !== QueueType.Structures) return undefined;
        const rules = game.rulesApi?.buildingRules;
        const cached = this.countryPowerPlants;
        if (cached && cached.country === player.country && cached.rules === rules) return cached.selected;
        const names = player.country?.aresAiPowerPlants;
        if (!Array.isArray(names) || !names.length || !rules?.values) {
            this.countryPowerPlants = { country: player.country, rules };
            return undefined;
        }
        const authored = new Set<string>(names);
        const selected = new Set<TechnoRules>();
        for (const building of rules.values() as Iterable<TechnoRules>) {
            if (building.type === ObjectType.Building && building.buildCat !== BuildCat.Combat &&
                !building.constructionYard && Number.isFinite(building.power) && building.power > 0 &&
                authored.has(building.name.toLocaleUpperCase("en-US"))) selected.add(building);
        }
        this.countryPowerPlants = { country: player.country, rules, selected: selected.size ? selected : undefined };
        return this.countryPowerPlants.selected;
    }
    private getPriorityForBuildingOption(
        option: TechnoRules,
        game: GameApi,
        playerStatus: PlayerData,
        threatCache: GlobalThreat | null,
    ) {
        // Antares `AIBuildCounts` and `AIExtraCounts`: the author decides how
        // many of a building type the AI wants. The count is indexed by the
        // AI difficulty, and the extra counts add a random number of copies
        // on top of the fixed count.
        const authoredCount = this.authoredBuildingCounts.get(option.name);
        if (authoredCount !== undefined) {
            const owned = game.getVisibleUnits(playerStatus.name, "self", (r) => r.name === option.name).length;
            if (owned >= authoredCount) {
                return -1;
            }
            return 1;
        }
        const countryPowerPlants = this.getCountryPowerPlants(game, playerStatus);
        const legacyLogic = BUILDING_NAME_TO_RULES.get(option.name);
        // Do not let a nonlisted stock generator take over the normal
        // country-specific power-recovery request. Zero leaves an already
        // committed paid item intact and allows independent plan counts.
        if (countryPowerPlants && legacyLogic instanceof PowerPlant && !countryPowerPlants.has(option)) return 0;
        const logic = countryPowerPlants?.has(option)
            ? (legacyLogic instanceof PowerPlant ? legacyLogic : this.countryPowerPlantLogic)
            : legacyLogic;
        if (logic) {
            let priority = logic.getPriority(game, playerStatus, option, threatCache);
            // Same-structure spam guard (independent of config/personality).
            // Defenses have the per-difficulty budget below and power plants
            // have a need-scaled cap; nothing else has a legitimate reason to
            // exceed this many copies of the SAME structure.
            if (priority > 0 && !(option as any).isBaseDefense && !(logic instanceof PowerPlant)) {
                const copies = game.getVisibleUnits(playerStatus.name, "self", (r) => r.name === option.name).length;
                if (copies >= SAME_STRUCTURE_HARD_CAP) {
                    return -1;
                }
            }
            // Personality flavor: turtles fortify and tech, rushers skip both.
            if (this.config && priority > 0) {
                if (logic instanceof AntiGroundStaticDefence || logic instanceof AntiAirStaticDefence) {
                    priority *= this.config.defensePriorityMultiplier * (this.config.matchDoctrine?.doctrine.defensePriorityMultiplier ?? 1);
                    // Retail per-difficulty static-defense budget.
                    const defenseCap = this.getAresDefenseCap(playerStatus) ??
                        DEFENSE_CAP_BY_DIFFICULTY[this.config.difficultyId] ?? 20;
                    const owned = game.getVisibleUnits(playerStatus.name, "self", (r) => (r as any).isBaseDefense).length;
                    if (owned >= defenseCap) {
                        return -1;
                    }
                } else if (REFINERY_NAMES.has(option.name)) {
                    // Retail AIExtraRefineries: 1 + {2,1,0} by difficulty.
                    const refineryCap = 1 + (EXTRA_REFINERIES_BY_DIFFICULTY[this.config.difficultyId] ?? 1);
                    const owned = game.getVisibleUnits(playerStatus.name, "self", (r) => r.name === option.name).length;
                    if (owned >= refineryCap) {
                        return -1;
                    }
                } else if (option.name === SLAVE_MINER_NAME) {
                    // Retail AISlaveMinerNumber: 4/3/2 by difficulty.
                    const minerCap = SLAVE_MINERS_BY_DIFFICULTY[this.config.difficultyId] ?? 3;
                    const owned = game.getVisibleUnits(playerStatus.name, "self", (r) => r.name === SLAVE_MINER_NAME).length;
                    if (owned >= minerCap) {
                        return -1;
                    }
                } else if (TECH_STRUCTURE_NAMES.has(option.name)) {
                    priority *= this.config.techPriorityMultiplier * (this.config.matchDoctrine?.doctrine.techPriorityMultiplier ?? 1);
                }
                // Parallel production is only worth building when the economy
                // can actually FEED it: a second war factory bought while poor
                // sits idle (the queue starves even one factory) and reads as
                // a pointless duplicate. With money it is a real +25% build
                // speed (retail MultipleFactory=0.8) plus delivery overflow.
                if (PRODUCTION_STRUCTURE_NAMES.has(option.name)) {
                    const owned = game.getVisibleUnits(playerStatus.name, "self", (r) => r.name === option.name).length;
                    if (owned >= 1 && playerStatus.credits < 1500) {
                        // Transient zero — re-evaluated when the bank recovers.
                        return 0;
                    }
                    // Cash-rich: convert the bank into parallel production.
                    if (playerStatus.credits > CASH_RICH_THRESHOLD) {
                        priority *= 2;
                    }
                }
                // Opening book shapes the first minutes of the match.
                const doctrine = this.config.matchDoctrine;
                if (doctrine && game.getCurrentTick() < doctrine.openingUntilTick) {
                    priority *= doctrine.openingMultipliers[option.name] ?? 1;
                }
            }
            return priority;
        } else {
            // Fallback priority when there are no rules.
            return (
                DEFAULT_BUILDING_PRIORITY - game.getVisibleUnits(playerStatus.name, "self", (r) => r == option).length
            );
        }
    }

    private getBestLocationForStructure(
        game: GameApi,
        playerData: PlayerData,
        objectReady: TechnoRules,
    ): { rx: number; ry: number } | undefined {
        const legacyLogic = BUILDING_NAME_TO_RULES.get(objectReady.name);
        const logic = this.getCountryPowerPlants(game, playerData)?.has(objectReady)
            ? (legacyLogic instanceof PowerPlant ? legacyLogic : this.countryPowerPlantLogic)
            : legacyLogic;
        if (logic) {
            return logic.getPlacementLocation(game, playerData, objectReady);
        } else {
            // fallback placement logic
            return getDefaultPlacementLocation(game, playerData, playerData.startLocation, objectReady);
        }
    }

    private handleBuildingReady(context: MissionContext, objectReady: TechnoRules) {
        const { game, player } = context;
        const { actions: actionsApi } = player;
        const playerData = game.getPlayerData(player.name);
        let location: { rx: number; ry: number } | undefined = this.getBestLocationForStructure(
            game,
            playerData,
            objectReady,
        );
        if (location !== undefined) {
            this.logger(
                `Completed (${queueTypeToName(this.queueType)}): ${objectReady.name}, placing at ${location.rx},${
                    location.ry
                }`,
            );
            actionsApi.placeBuilding(objectReady.name, location.rx, location.ry);
        } else {
            this.logger(`Completed (${queueTypeToName(this.queueType)}): ${objectReady.name} but nowhere to place it`);
        }
    }
}
