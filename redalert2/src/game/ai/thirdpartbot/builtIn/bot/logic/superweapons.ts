import { GameApi, LandType, ObjectType, SuperWeaponStatus, SuperWeaponType, UnitData, Vector2 } from "../../game-api";
import { SupabotContext } from "./common/context";
import { MissionController } from "./mission/missionController";
import { AttackMission, AttackMissionState } from "./mission/missions/attackMission";
import { DefenceMission } from "./mission/missions/defenceMission";
import { DebugLogger } from "./common/utils";
import { EffectiveBotConfig } from "../../botProfiles";
import {
    normalizeAresSuperWeaponAIHouse,
    resolveAresSuperWeaponAITargeting,
} from "@/extensions/ares/AresSuperWeaponAI";
import {
    planAresSuperWeaponTarget,
    type AresSuperWeaponPlannerInput,
    type AresSuperWeaponTargetCell,
    type AresSuperWeaponTargetPoint,
    type AresSuperWeaponTargetUnit,
} from "@/extensions/ares/AresSuperWeaponTargetPlanner";
import { isAresSuperWeaponLaunchAllowed } from "@/extensions/ares/AresSuperWeaponLaunch";
import { resolveAresAIMarkerKind } from "@/extensions/ares/AresSuperWeaponTargetPresentation";
import { selectAresEmpulseLaunchSites } from "@/game/superweapon/EMPulseEffect";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { hasAresSuperWeaponProvider } from "@/extensions/ares/AresSuperWeaponProviders";
import {
    aresSuperWeaponProviderBlocksFire,
    aresSuperWeaponProviderScore,
    type AresSuperWeaponProviderBuildingLike,
} from "@/extensions/ares/AresSuperWeaponProviderState";
import {
    aresChronosphereRulesFromSuperweapon,
    evaluateAresChronoshiftSquad,
    type AresChronoshiftSquadCategory,
} from "@/extensions/ares/AresChronoshiftAiEligibility";
import { shouldAiAlwaysUseShield } from "./common/aresAiRules";
import {
    aresSuperWeaponPresentationAvailable,
    aresSuperWeaponPresentationScore,
    isAresPostDependentSuperWeapon,
} from "@/extensions/ares/AresAiData";

// How often the officer polls superweapon state.
const SW_CHECK_INTERVAL_TICKS = 75;

// Enemy units are bucketed into cells this wide when hunting for the juiciest
// blast centroid.
const CLUSTER_CELL_TILES = 8;

// Ares' ParaDrop-style AI looks for a usable 5x5 landing area.  The bot does
// not own the full engine placement solver, so it searches a deterministic
// five-cell neighborhood and leaves final placement legality to the action
// processor.
const DELIVERY_AREA_RADIUS = 2;
const DROP_POD_RING_OFFSETS = [
    [-12, -12], [12, -12], [-12, 12], [12, 12],
    [0, -16], [16, 0], [0, 16], [-16, 0],
] as const;

// Ready-to-fire delay by difficulty (deliberation time, in ticks).
// Retail fires on ready at every difficulty (RA1 Super_Weapon_Handler checks
// Is_Ready every frame; RA2's [IQ] keeps SW autofire on for all AIs) — the
// easy delay is our own mercy rule, kept deliberately.
const FIRE_DELAY_BY_DIFFICULTY: Record<string, number> = {
    easy: 1350,
    normal: 0,
    brutal: 0,
};

// Retail AISuperDefenseProbability=90,50,10: chance to answer an enemy
// superweapon launch with Force Shield, by difficulty.
const FORCE_SHIELD_PROBABILITY: Record<string, number> = {
    easy: 10,
    normal: 50,
    brutal: 90,
};

// Enemy superweapons worth shielding against (nuke, storm, dominator).
const MAJOR_OFFENSIVE_SW = new Set<number>([
    SuperWeaponType.MultiMissile,
    SuperWeaponType.LightningStorm,
    SuperWeaponType.PsychicDominator,
]);

// Retail AIIonCannon*Value building-category weights for offensive SW
// placement (rulesmd [General], TS Ion Cannon lineage): production and tech
// structures are the prize, defenses are not.
function retailCategoryWeight(rules: any, isBuilding: boolean, difficultyId: string): number {
    if (!isBuilding) {
        return 0; // mobile units fall back to cost-based scoring
    }
    if (rules.constructionYard) {
        return 100;
    }
    if (rules.factory !== undefined && rules.factory !== 0) {
        return 100;
    }
    if ((rules.power ?? 0) > 0) {
        return difficultyId === "brutal" ? 60 : 100;
    }
    if (rules.isBaseDefense) {
        return 35;
    }
    return 50;
}

interface Cluster {
    score: number;
    x: number;
    y: number;
    count: number;
    infantry: number;
    target?: UnitData;
    targetValue?: number;
    targetUsesSpecialWeight?: boolean;
}

type ClusterScoring = "ion" | "threat";

/**
 * The Ares group a superweapon belongs to.
 *
 * Ares names the group with `SW.Group`, and the retail team script fires
 * the Iron Curtain of the group it names.
 */
function aresSuperWeaponGroupOf(superWeapon: any): number | undefined {
    const raw = (superWeapon?.ares as any)?.swGroup ?? (superWeapon?.ares as any)?.group;
    if (raw === undefined || raw === null || raw === "") {
        return undefined;
    }
    const value = Number(raw);
    return Number.isFinite(value) ? value : undefined;
}

function superWeaponIndex(superWeapon: { index?: unknown; type?: unknown }): number {
    const index = Number(superWeapon.index);
    return Number.isFinite(index) ? index : Number(superWeapon.type);
}

/** Map an AI unit onto the generic Chronoshift object category. */
function chronoCategoryOf(unit: UnitData): AresChronoshiftSquadCategory {
    switch (unit.type as any) {
        case ObjectType.Infantry:
            return "infantry";
        case ObjectType.Building:
            return "building";
        default:
            return "unit";
    }
}

/**
 * Fires the bot's superweapons like a retail AI would: nukes and storms on
 * the enemy's most valuable cluster, iron curtain on our own armored push,
 * paradrops into the fight, recon powers on cooldown. All target picks are
 * deterministic (sorted iteration, no PRNG) — bots run in lockstep.
 */
export class SuperweaponOfficer {
    private lastCheckAt = 0;
    /** SW type -> tick we first saw it Ready (for the deliberation delay). */
    private readySince = new Map<number, number>();
    /** Enemy major superweapons currently Ready ("player:type"), to detect launches. */
    private enemyReadySw = new Set<string>();

    constructor(private config: EffectiveBotConfig) {}

    public onAiUpdate(context: SupabotContext, missionController: MissionController, logger: DebugLogger): void {
        const { game, player, matchAwareness } = context;
        const currentTick = game.getCurrentTick();
        if (currentTick < this.lastCheckAt + SW_CHECK_INTERVAL_TICKS) {
            return;
        }
        this.lastCheckAt = currentTick;

        let allSw: any[];
        try {
            allSw = (game as any).getAllSuperWeaponData?.() ?? [];
        } catch (err) {
            return;
        }
        // Anti-superweapon watch (retail AISuperDefenseProbability): when an
        // enemy nuke/storm/dominator LAUNCHES (Ready -> not Ready), roll to
        // answer with Force Shield on our densest base cluster.
        this.watchEnemyLaunches(context, allSw, missionController, logger);

        const mySw = allSw.filter((sw) => sw.playerName === player.name);
        if (mySw.length === 0) {
            this.readySince.clear();
            return;
        }

        // Prune deliberation timers for weapons we no longer own (sold or
        // destroyed while Ready) — else a rebuilt weapon skips its delay.
        const ownedTypes = new Set(mySw.map((sw) => superWeaponIndex(sw)));
        for (const type of [...this.readySince.keys()]) {
            if (!ownedTypes.has(type)) {
                this.readySince.delete(type);
            }
        }

        const fireDelay = FIRE_DELAY_BY_DIFFICULTY[this.config.difficultyId] ?? 450;

        // Ares superweapon presentation: a weapon whose presentation the AI
        // can actually see (a cameo, an animation, a launch sound) is worth
        // more than an equivalent silent one, because the launch itself is
        // part of the weapon's effect. The preference only reorders the AI's
        // choices among weapons it would fire anyway.
        const preferredPresentation = this.pickPresentationPreferred(mySw);
        if (preferredPresentation) {
            const preferredType = superWeaponIndex(preferredPresentation);
            const preferredIndex = mySw.findIndex((sw) => superWeaponIndex(sw) === preferredType);
            if (preferredIndex > 0) {
                // Move the preferred weapon to the front so it is considered
                // first. The swap is stable, so the order never depends on
                // anything but the authored data.
                mySw.splice(preferredIndex, 1);
                mySw.unshift(preferredPresentation);
            }
        }

        // Ares `SW.Group`: a superweapon belongs to a group, and the Iron
        // Curtain team script fires the Iron Curtain of the group the script
        // names. The AI prefers the weapon of the group the content's own
        // team script asks for, so the two agree on which curtain fires.
        const preferredGroup = this.pickGroupPreferred(mySw);
        if (preferredGroup) {
            const preferredType = superWeaponIndex(preferredGroup);
            const preferredIndex = mySw.findIndex((sw) => superWeaponIndex(sw) === preferredType);
            if (preferredIndex > 0) {
                mySw.splice(preferredIndex, 1);
                mySw.unshift(preferredGroup);
            }
        }

        // Ares provider buildings: a weapon whose only provider building is
        // about to fall is worth spending first, while the AI still has it.
        const preferredProvider = this.pickProviderPreferred(game, player.name, mySw);
        if (preferredProvider) {
            const preferredType = superWeaponIndex(preferredProvider);
            const preferredIndex = mySw.findIndex((sw) => superWeaponIndex(sw) === preferredType);
            if (preferredIndex > 0) {
                mySw.splice(preferredIndex, 1);
                mySw.unshift(preferredProvider);
            }
        }

        for (const sw of mySw) {
            const type = superWeaponIndex(sw);
            if (Number(sw.status) !== SuperWeaponStatus.Ready) {
                this.readySince.delete(type);
                continue;
            }
            if (!this.readySince.has(type)) {
                this.readySince.set(type, currentTick);
            }
            if (currentTick < this.readySince.get(type)! + fireDelay) {
                continue;
            }
            if (this.tryFire(context, missionController, type, logger, sw)) {
                this.readySince.delete(type);
            }
        }
    }

    /**
     * The ready superweapon whose presentation the AI should prefer.
     *
     * Ares lets a content hide a superweapon's cameo (`SW.ShowCameo=no`) or
     * its animation (`SW.AnimationVisibility=none`). A weapon the AI cannot
     * see is still a weapon, but its launch carries no battlefield signal, so
     * the AI prefers the one it CAN see when several are ready at once.
     *
     * Returns undefined when the content authors no presentation data, so
     * the vanilla firing order is untouched.
     */
    private pickPresentationPreferred(mySw: readonly any[]): any | undefined {
        let best: any;
        let bestScore = 0;
        let sawAuthored = false;
        for (const sw of mySw) {
            if (Number(sw.status) !== SuperWeaponStatus.Ready) {
                continue;
            }
            const ares = sw.ares;
            if (!ares) {
                continue;
            }
            const authored =
                ares.swShowCameo !== undefined ||
                ares.swAnimation !== undefined ||
                ares.swAnimationVisibility !== undefined ||
                ares.swTimerVisibility !== undefined;
            if (!authored) {
                continue;
            }
            sawAuthored = true;
            if (!aresSuperWeaponPresentationAvailable(ares)) {
                continue;
            }
            const score = aresSuperWeaponPresentationScore(ares);
            if (score > bestScore) {
                bestScore = score;
                best = sw;
            }
        }
        return sawAuthored ? best : undefined;
    }

    /**
     * The ready superweapon whose provider the AI should spend first.
     *
     * A superweapon with a single provider building is fragile: losing that
     * building costs the AI the weapon. The AI therefore prefers to fire the
     * fragile weapon while it still has the building. The score only
     * reorders the AI's choices among weapons it would fire anyway.
     *
     * Returns undefined when the content authors no provider list, so the
     * vanilla firing order is untouched.
     */
    /**
     * The ready superweapon of the group the content's own team script
     * asks for.
     *
     * Ares lets a superweapon name a group with `SW.Group`, and the Iron
     * Curtain team script fires the Iron Curtain of the group the script
     * names. The AI prefers that weapon, so the bot and the script agree on
     * which curtain fires.
     *
     * Returns undefined when the content authors no group, so a content
     * without one keeps the ordinary behaviour.
     */
    private pickGroupPreferred(
        superWeapons: readonly any[],
        wantedGroup?: number,
    ): any | undefined {
        const grouped = superWeapons.filter((sw) => {
            const group = aresSuperWeaponGroupOf(sw);
            return group !== undefined;
        });
        if (grouped.length < 2) {
            // Nothing to choose between: a single grouped weapon is the only
            // one the group can name.
            return undefined;
        }
        // The retail team script fires the Iron Curtain of the group it
        // names, so that group wins when the content's script names one.
        if (wantedGroup !== undefined) {
            const named = grouped.find((sw) => aresSuperWeaponGroupOf(sw) === wantedGroup);
            if (named) {
                return named;
            }
        }
        // Otherwise the lowest group is the one a script asks for first, and
        // the choice is stable because it depends only on the authored data.
        return grouped.slice().sort((a, b) => {
            const left = aresSuperWeaponGroupOf(a) ?? 0;
            const right = aresSuperWeaponGroupOf(b) ?? 0;
            if (left !== right) {
                return left - right;
            }
            return String(a.name ?? "").localeCompare(String(b.name ?? ""));
        })[0];
    }

    private pickProviderPreferred(
        game: GameApi,
        playerName: string,
        mySw: readonly any[],
    ): any | undefined {
        const providers = this.collectOwnProviderBuildings(game, playerName);
        if (!providers.length) {
            return undefined;
        }
        let best: any;
        let bestScore = 0;
        for (const sw of mySw) {
            if (Number(sw.status) !== SuperWeaponStatus.Ready) {
                continue;
            }
            const name = sw.name;
            if (typeof name !== "string" || !name) {
                continue;
            }
            const score = aresSuperWeaponProviderScore(name, providers);
            if (score > bestScore) {
                bestScore = score;
                best = sw;
            }
        }
        return bestScore > 0 ? best : undefined;
    }

    /**
     * Fire the Ares two-stage superweapon pair.
     *
     * Ares' `SW.PostDependent` names a SECOND-STAGE weapon: a ChronoSphere
     * whose effect depends on a ChronoWarp supplying the destination. The
     * dependent has no effect of its own, so firing it on its own does
     * nothing. The AI must fire the PAIR: the source first (which records
     * the source cell), then the dependent (which supplies the destination).
     *
     * Returns true when the pair was fired. A content that authors no
     * dependent keeps the ordinary single-weapon path.
     */
    private tryFirePostDependentPair(
        context: SupabotContext,
        missionController: MissionController,
        type: number,
        logger: DebugLogger,
        superWeaponData: any,
    ): boolean | undefined {
        const ares = superWeaponData?.ares;
        if (!ares) {
            return undefined;
        }
        const dependentReference = ares.swPostDependent?.trim();
        if (!dependentReference) {
            return undefined;
        }
        // Only the SOURCE of a pair starts the two-stage flow. A dependent
        // weapon never fires on its own.
        if (isAresPostDependentSuperWeapon(superWeaponData, SuperWeaponType.ChronoWarp)) {
            logger(`Ares superweapon ${superWeaponData?.name ?? type} is a post-dependent; it fires as part of a pair only.`);
            return false;
        }

        const { game, player } = context;
        const mySw = (game as any).getAllSuperWeaponData?.() ?? [];
        const dependent = mySw.find((candidate: any) => {
            if (candidate.playerName !== player.name) {
                return false;
            }
            const name = String(candidate.name ?? "").toLocaleLowerCase("en-US");
            const typeId = String(candidate.typeId ?? "").toLocaleLowerCase("en-US");
            const expected = dependentReference.toLocaleLowerCase("en-US");
            return name === expected || typeId === expected;
        });
        if (!dependent) {
            logger(`Ares superweapon ${superWeaponData?.name ?? type} names dependent "${dependentReference}", which the AI does not own.`);
            return false;
        }
        if (Number(dependent.status) !== SuperWeaponStatus.Ready) {
            logger(`Ares superweapon ${superWeaponData?.name ?? type} cannot fire: dependent "${dependentReference}" is not ready.`);
            return false;
        }

        // The pair is a ChronoSphere-style move: the source cell comes from
        // the AI's own push, the destination from the push's attack area.
        const push = this.findChronoCandidate(game, missionController, superWeaponData);
        if (!push) {
            logger(`Ares superweapon ${superWeaponData?.name ?? type} has no chronoshift candidate; the pair is not fired.`);
            return false;
        }
        const dest = this.findLandingTile(game, push.destination);
        if (!dest) {
            logger(`Ares superweapon ${superWeaponData?.name ?? type} has no landing tile; the pair is not fired.`);
            return false;
        }

        // First stage: the source records the cell the units come from.
        player.actions.activateSuperWeapon(superWeaponData?.name ?? type, { rx: push.source.x, ry: push.source.y });
        // Second stage: the dependent supplies the destination.
        player.actions.activateSuperWeapon(dependent.name, { rx: dest.x, ry: dest.y });
        logger(`Ares superweapon pair ${superWeaponData?.name ?? type} -> ${dependent.name}: ${push.source.x},${push.source.y} to ${dest.x},${dest.y}`);
        return true;
    }

    private tryFire(
        context: SupabotContext,
        missionController: MissionController,
        type: number,
        logger: DebugLogger,
        superWeaponData?: any,
    ): boolean {
        const { game, player, matchAwareness } = context;
        const playerData = game.getPlayerData(player.name);

        // Ares provider buildings: a superweapon whose provider building is
        // gone cannot be fired, so the AI must not spend the shot. The check
        // reads the live provider state, so a provider that falls (or is
        // sold) stops the weapon immediately. A content that authors no
        // provider list is never blocked.
        if (superWeaponData?.name) {
            const providers = this.collectOwnProviderBuildings(game, player.name);
            if (aresSuperWeaponProviderBlocksFire(superWeaponData.name, providers)) {
                logger(`Superweapon ${superWeaponData.name} has no operational provider building; not firing.`);
                return false;
            }
        }

        // Ares two-stage superweapons (SW.PostDependent): the source and its
        // dependent must be fired as a PAIR. Checked before the ordinary
        // paths so a source with a dependent never fires alone.
        const pairResult = this.tryFirePostDependentPair(
            context,
            missionController,
            type,
            logger,
            superWeaponData,
        );
        if (pairResult !== undefined) {
            return pairResult;
        }

        const aresResult = this.tryFireWithAresTargeting(
            context,
            missionController,
            type,
            logger,
            superWeaponData,
        );
        if (aresResult !== undefined) {
            return aresResult;
        }

        switch (type) {
            case SuperWeaponType.MultiMissile:
            case SuperWeaponType.LightningStorm:
            case SuperWeaponType.PsychicDominator: {
                const cluster = this.bestEnemyCluster(game, playerData.name, false, unit => !unit.isCloaked);
                if (!cluster) {
                    return false;
                }
                logger(`Firing superweapon ${type} at enemy cluster (${cluster.x},${cluster.y}) worth ${Math.round(cluster.score)}`);
                player.actions.activateSuperWeapon(type, { rx: cluster.x, ry: cluster.y });
                return true;
            }
            case SuperWeaponType.GeneticConverter: {
                // Mutator turns infantry into Brutes for US: aim at infantry.
                const cluster = this.bestEnemyCluster(game, playerData.name, true, unit => !unit.isCloaked) ??
                    this.bestEnemyCluster(game, playerData.name, false, unit => !unit.isCloaked);
                if (!cluster) {
                    return false;
                }
                logger(`Firing genetic mutator at (${cluster.x},${cluster.y})`);
                player.actions.activateSuperWeapon(type, { rx: cluster.x, ry: cluster.y });
                return true;
            }
            case SuperWeaponType.IronCurtain: {
                // Shield our biggest armored push as it engages.
                const target = this.findArmoredPushCenter(game, missionController, 3);
                if (!target) {
                    return false;
                }
                logger(`Iron curtain on our push at (${target.x},${target.y})`);
                player.actions.activateSuperWeapon(type, { rx: target.x, ry: target.y });
                return true;
            }
            case SuperWeaponType.ForceShield: {
                // Primary use is answering enemy superweapon launches (see
                // watchEnemyLaunches). Fallback: base under heavy attack, but
                // gated by the same retail probability so easy bots rarely
                // burn it on a tank poke.
                const underAttack = missionController
                    .getMissions()
                    .some((m) => m instanceof DefenceMission && m.getPriority() > 0);
                if (!underAttack) {
                    return false;
                }
                const probability = FORCE_SHIELD_PROBABILITY[this.config.difficultyId] ?? 50;
                if (game.generateRandomInt(0, 99) >= probability) {
                    return false;
                }
                const conyard = game
                    .getVisibleUnits(player.name, "self", (r) => r.constructionYard)
                    .map((id) => game.getUnitData(id))
                    .find((u) => !!u);
                if (!conyard) {
                    return false;
                }
                logger(`Force shield on our conyard`);
                player.actions.activateSuperWeapon(type, { rx: conyard.tile.rx, ry: conyard.tile.ry });
                return true;
            }
            case SuperWeaponType.PsychicReveal:
            case SuperWeaponType.SpyPlane: {
                // Recon the strongest enemy's base; effectively free.
                const enemy = this.firstEnemy(game, playerData.name);
                if (!enemy) {
                    return false;
                }
                player.actions.activateSuperWeapon(type, {
                    rx: enemy.startLocation.x,
                    ry: enemy.startLocation.y,
                });
                return true;
            }
            case SuperWeaponType.ParaDrop:
            case SuperWeaponType.AmerParaDrop: {
                // Drop into our ongoing push, or defensively at the rally point.
                const pushCenter = this.findArmoredPushCenter(game, missionController, 1);
                const target = pushCenter ?? matchAwareness.getMainRallyPoint();
                if (!target) {
                    return false;
                }
                logger(`Paradrop at (${target.x},${target.y})`);
                player.actions.activateSuperWeapon(type, { rx: Math.round(target.x), ry: Math.round(target.y) });
                return true;
            }
            case SuperWeaponType.ChronoSphere: {
                // Teleport our armored push right onto its target. Requires a
                // vehicle-heavy squad (organics die in transit) and a safe
                // landing tile (water sinks vehicles).
                //
                // Ares content may additionally author per-TechnoType
                // Chronoshift eligibility and a Chronosphere target mask. The
                // AI must honour both, otherwise it would chronoshift a push
                // the rules forbid, or skip one the rules allow.
                const push = this.findChronoCandidate(game, missionController, superWeaponData);
                if (!push) {
                    return false;
                }
                const dest = this.findLandingTile(game, push.destination);
                if (!dest) {
                    return false;
                }
                logger(`Chronoshifting push from (${push.source.x},${push.source.y}) to (${dest.x},${dest.y})`);
                player.actions.activateSuperWeapon(
                    type,
                    { rx: push.source.x, ry: push.source.y },
                    { rx: dest.x, ry: dest.y },
                );
                return true;
            }
            default:
                // ChronoWarp (GUI alias) and anything unknown: never fire.
                return false;
        }
    }

    private tryFireWithAresTargeting(
        context: SupabotContext,
        missionController: MissionController,
        type: number,
        logger: DebugLogger,
        superWeaponData?: any,
    ): boolean | undefined {
        const ares = superWeaponData?.ares;
        if (!ares) return undefined;
        if (!ares.extensionType && !ares.swAITargeting &&
            ares.swUseAITargeting !== true && ares.swAutoFire !== true) return undefined;
        if (String(ares.extensionType ?? "").toLocaleLowerCase("en-US") === "firestorm") return false;

        const profile = resolveAresSuperWeaponAITargeting({
            ...ares,
            type: superWeaponData?.type,
            typeId: superWeaponData?.typeId,
        });
        if (!profile.supported) {
            logger(`Ares superweapon ${superWeaponData?.name ?? type} has unsupported SW.AITargeting=${profile.rawMode ?? ""}`);
            return false;
        }

        const { game, player } = context;
        const playerData = game.getPlayerData(player.name);
        const input = this.createAresPlannerInput(
            context,
            missionController,
            playerData,
            ares,
            superWeaponData,
        );
        const target = planAresSuperWeaponTarget(input);
        if (!target) return false;
        logger(`Firing Ares superweapon ${superWeaponData?.name ?? type} at (${target.x},${target.y}) using ${profile.mode}`);
        // The player can see where the AI is aiming. The marker's colour
        // follows the weapon's targeting preference, so an offensive strike
        // and a defensive one are told apart.
        game.setAresSuperWeaponPlannedTarget(
            player.name,
            resolveAresAIMarkerKind(profile),
            { x: target.x, y: target.y },
        );
        player.actions.activateSuperWeapon(superWeaponData?.name ?? type, { rx: target.x, ry: target.y });
        return true;
    }


    private createAresPlannerInput(
        context: SupabotContext,
        missionController: MissionController,
        playerData: any,
        ares: any,
        superWeaponData: any,
        forceShieldTargets?: readonly AresSuperWeaponTargetPoint[],
    ): AresSuperWeaponPlannerInput {
        const { game, player, matchAwareness } = context;
        const units = this.collectAresPlannerUnits(game, player.name, true);
        const gateUnits = this.collectAresPlannerUnits(game, player.name, false);
        const cells = this.collectAresPlannerCells(game, player.name);
        const extension = String(ares.extensionType ?? "").toLocaleLowerCase("en-US");
        const underAttack = missionController
            .getMissions()
            .some((mission) => mission instanceof DefenceMission && mission.getPriority() > 0);
        const enemy = this.firstEnemy(game, player.name);
        const enemyBase = enemy?.startLocation ? { x: enemy.startLocation.x, y: enemy.startLocation.y } : undefined;
        const ownBase = this.bestOwnBuildingCluster(game, player.name);
        const startLocation = { x: playerData.startLocation.x, y: playerData.startLocation.y };
        const noTargetStart = extension === "empulse" && ares.empulseTargetSelf === true
            ? this.findEmpulseCannonCell(game, player.name, ares)
            : startLocation;
        const selfTargets = this.findAresSelfTargets(game, player.name, superWeaponData?.name);
        const deliveryTargets = extension === "unitdelivery"
            ? [this.findUnitDeliveryTarget(game, player.name, matchAwareness)]
                .filter((value): value is Vector2 => !!value)
                .map((value) => ({ x: value.x, y: value.y }))
            : [];
        const dropPodTargets = extension === "droppod"
            ? [this.findDropPodTarget(game, player.name)]
                .filter((value): value is Vector2 => !!value)
                .map((value) => ({ x: value.x, y: value.y }))
            : [];
        const push = this.findArmoredPushCenter(game, missionController, 1);
        const rally = matchAwareness.getMainRallyPoint?.();
        const attackTargets = [push, rally, enemyBase]
            .filter((value): value is { x: number; y: number } => !!value)
            .map((value) => ({ x: value.x, y: value.y }));
        const launchFilter = this.createAresLaunchTargetFilter(
            game,
            player.name,
            ares,
            superWeaponData,
        );
        const targetFilter = (target: AresSuperWeaponTargetPoint) => {
            if (!game.mapApi.getTile(target.x, target.y)) return false;
            return !launchFilter || launchFilter({ rx: target.x, ry: target.y });
        };
        const fireIntoShroudAllowed = ares
            ? (target: AresSuperWeaponTargetPoint) => {
                if (ares.swFireIntoShroud !== false) return true;
                const tile = game.mapApi.getTile(target.x, target.y);
                if (!tile) return false;
                const visible = (game.mapApi as any).isVisibleTile;
                return typeof visible !== "function" || visible.call(game.mapApi, tile, player.name, 0);
            }
            : undefined;
        const candidateFilter = extension === "empulse"
            ? (candidate: AresSuperWeaponTargetUnit) => this.hasEmpulseCannonInRange(
                game,
                player.name,
                ares,
                { x: candidate.x, y: candidate.y } as Cluster,
            )
            : undefined;
        const profile = resolveAresSuperWeaponAITargeting({
            ...ares,
            type: superWeaponData?.type,
            typeId: superWeaponData?.typeId,
        });
        return {
            profile,
            units,
            gateUnits,
            cells,
            preferredCells: {
                offensive: (game as any).getAresSuperWeaponTargetingCell?.(player.name, "offensive"),
                defensive: (game as any).getAresSuperWeaponTargetingCell?.(player.name, "defensive"),
            },
            underAttack,
            lowPower: playerData.power.isLowPower,
            lightningStormActive: (game as any).isSuperWeaponEffectActive?.(SuperWeaponType.LightningStorm) === true,
            psychicDominatorActive: (game as any).isSuperWeaponEffectActive?.(SuperWeaponType.PsychicDominator) === true,
            startLocation: noTargetStart,
            ownBaseCenter: ownBase ? { x: ownBase.x, y: ownBase.y } : undefined,
            enemyBase,
            selfTargets,
            attackTargets,
            deliveryTargets,
            dropPodTargets,
            forceShieldTargets,
            extensionType: ares.extensionType,
            requiresTarget: ares.swRequiresTarget,
            requiresHouse: ares.swRequiresHouse,
            candidateFilter,
            targetFilter,
            fireIntoShroudAllowed,
            randomInt: (min: number, max: number) => game.generateRandomInt(min, max),
            randomCell: () => {
                const value = this.findRandomMapCell(game);
                return value ? { x: value.x, y: value.y } : undefined;
            },
        };
    }

    private collectAresPlannerUnits(
        game: GameApi,
        playerName: string,
        visibleOnly: boolean,
    ): AresSuperWeaponTargetUnit[] {
        const ids = visibleOnly
            ? ["self", "allied", "enemy"].flatMap((relation) => {
                try {
                    return game.getVisibleUnits(playerName, relation as any);
                }
                catch {
                    return [];
                }
            })
            : typeof (game as any).getAllUnits === "function"
                ? (game as any).getAllUnits()
                : ["self", "allied", "enemy"].flatMap((relation) => {
                    try {
                        return game.getVisibleUnits(playerName, relation as any);
                    }
                    catch {
                        return [];
                    }
                });
        const unique = [...new Set(ids)].sort((first, second) => String(first).localeCompare(String(second)));
        const units: AresSuperWeaponTargetUnit[] = [];
        for (const id of unique) {
            const unit = game.getUnitData(id);
            if (!unit || unit.isWarpedOut) continue;
            const unitType = unit.type as any;
            const targetKind = unitType === ObjectType.Infantry
                ? "infantry"
                : unitType === ObjectType.Building
                    ? "buildings"
                    : unitType === ObjectType.Aircraft
                        ? "aircraft"
                        : "units";
            let houseRelation: AresSuperWeaponTargetUnit["houseRelation"] = "enemies";
            if (unit.owner === playerName) houseRelation = "owner";
            else {
                try {
                    if (game.areAlliedPlayers(playerName, unit.owner)) houseRelation = "allies";
                }
                catch {
                    houseRelation = "enemies";
                }
            }
            const rules = unit.rules as any;
            const value = rules?.cost ?? unit.maxHitPoints;
            const categoryWeight = targetKind === "buildings"
                ? retailCategoryWeight(rules, true, this.config.difficultyId)
                : 50;
            units.push({
                id: unit.id,
                x: unit.tile.rx,
                y: unit.tile.ry,
                targetKind,
                houseRelation,
                isCloaked: unit.isCloaked === true,
                value,
                score: targetKind === "buildings" ? value * (categoryWeight / 50) : value,
                threat: rules?.threatPosed ?? rules?.threat,
                visible: true,
            });
        }
        return units;
    }

    private collectAresPlannerCells(game: GameApi, playerName: string): AresSuperWeaponTargetCell[] {
        const size = game.mapApi.getRealMapSize?.();
        const width = Number(size?.width ?? size?.x);
        const height = Number(size?.height ?? size?.y);
        if (!Number.isFinite(width) || !Number.isFinite(height)) return [];
        const cells: AresSuperWeaponTargetCell[] = [];
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const tile = game.mapApi.getTile(x, y);
                if (!tile) continue;
                const visible = typeof (game.mapApi as any).isVisibleTile !== "function" ||
                    (game.mapApi as any).isVisibleTile(tile, playerName, 0);
                cells.push({
                    x,
                    y,
                    zone: typeof (game.mapApi as any).getTileZone === "function"
                        ? (game.mapApi as any).getTileZone(tile)
                        : undefined,
                    visible,
                });
            }
        }
        return cells;
    }

    /**
     * The AI's own provider buildings.
     *
     * The list is the buildings the AI owns that name a superweapon, read
     * from the authored `SuperWeapon`/`SuperWeapon2`/`SuperWeapons` keys. The
     * order is stable (sorted by name), so the AI's decisions never depend
     * on the query's iteration order.
     */
    private collectOwnProviderBuildings(
        game: GameApi,
        playerName: string,
    ): AresSuperWeaponProviderBuildingLike[] {
        const buildings: AresSuperWeaponProviderBuildingLike[] = [];
        for (const id of game.getVisibleUnits(playerName, "self", (rules: any) =>
            hasAresSuperWeaponProvider(rules))) {
            const data = game.getUnitData(id);
            if (!data) {
                continue;
            }
            const hitPoints = (data as any)?.hitPoints;
            const maxHitPoints = (data as any)?.maxHitPoints;
            buildings.push({
                name: data.name,
                rules: (data as any)?.rules,
                // A building that is destroyed is not a provider any more; a
                // building that is merely suppressed still is, so the AI
                // keeps the weapon until the building actually falls.
                alive: hitPoints === undefined || hitPoints > 0,
                operational: hitPoints === undefined || hitPoints > 0,
            });
        }
        buildings.sort((left, right) =>
            (left.name ?? "").localeCompare(right.name ?? "", "en-US"));
        return buildings;
    }

    private findAresSelfTargets(game: GameApi, playerName: string, superWeaponName: string | undefined): AresSuperWeaponTargetPoint[] {        const expected = String(superWeaponName ?? "").toLocaleLowerCase("en-US");
        if (!expected) return [];
        return game
            .getVisibleUnits(playerName, "self", (rules: any) =>
                hasAresSuperWeaponProvider(rules) &&
                [
                    rules.superWeapon,
                    rules.superWeapon2,
                    ...(rules.superWeapons ?? []),
                    ...((rules as any).superWeaponTraits ?? []).map((trait: any) => trait?.name),
                ]
                    .filter(Boolean)
                    .some((provider: string) => provider.toLocaleLowerCase("en-US") === expected))
            .map((id) => game.getUnitData(id))
            .filter((unit): unit is UnitData => !!unit)
            .map((unit) => ({ x: unit.tile.rx, y: unit.tile.ry }))
            .sort((first, second) => first.x - second.x || first.y - second.y);
    }

    private createAresLaunchTargetFilter(
        game: GameApi,
        playerName: string,
        ares: any,
        superWeaponData?: any,
    ): ((target: { rx: number; ry: number }) => boolean) | undefined {
        const restricted = [
            ares.swRangeMinimum,
            ares.swRangeMaximum,
            ...(ares.swDesignators ?? []),
            ...(ares.swInhibitors ?? []),
        ].some((value: any) => Number.isFinite(value) ||
            (typeof value === "string" && value.trim().length > 0)) ||
            ares.swAnyDesignator === true ||
            ares.swAnyInhibitor === true;
        if (!restricted) return undefined;

        const ids = typeof (game as any).getAllUnits === "function"
            ? (game as any).getAllUnits()
            : ["self", "allied", "enemy"].flatMap((relation) =>
                game.getVisibleUnits(playerName, relation as any));
        const uniqueIds = [...new Set(ids)];
        const data = uniqueIds
            .map((id) => game.getUnitData(id))
            .filter((unit): unit is UnitData => !!unit);
        const ownerRefs = new Map<string, any>();
        const objects: any[] = [];
        const ownerRef = (name: string): any => {
            let owner = ownerRefs.get(name);
            if (owner) return owner;
            owner = {
                name,
                id: name,
                getOwnedObjects: () => objects.filter((object) => object.owner === owner),
                getOwnedObjectsByType: (type: ObjectType) => objects
                    .filter((object) => object.owner === owner && object.type === type),
                powerTrait: {
                    isLowPower: () => {
                        try {
                            return game.getPlayerData(name).power.isLowPower;
                        }
                        catch {
                            return false;
                        }
                    },
                },
            };
            ownerRefs.set(name, owner);
            return owner;
        };
        for (const unit of data) {
            const owner = ownerRef(unit.owner);
            const type = unit.type as any;
            objects.push({
                ...unit,
                owner,
                centerTile: unit.tile,
                rules: { ...unit.rules, type, name: unit.rules?.name ?? unit.name },
                healthTrait: { health: unit.hitPoints },
                poweredTrait: type === ObjectType.Building
                    ? { isPoweredOn: () => unit.isPoweredOn !== false }
                    : undefined,
                isTechno: () => true,
                isBuilding: () => type === ObjectType.Building,
                isInfantry: () => type === ObjectType.Infantry,
                isVehicle: () => type === ObjectType.Vehicle,
                isAircraft: () => type === ObjectType.Aircraft,
                isUnit: () => type !== ObjectType.Building,
                isSpawned: true,
                isDestroyed: false,
                isDisposed: false,
                isCrashing: false,
            });
        }
        const owner = ownerRef(playerName);
        const world = {
            alliances: {
                areAllied: (first: any, second: any) => {
                    if (first === second || first?.name === second?.name) return true;
                    try {
                        return game.areAlliedPlayers(first?.name, second?.name);
                    }
                    catch {
                        return false;
                    }
                },
            },
            getWorld: () => ({ getAllObjects: () => objects }),
        };
        const rules = { ...ares, name: superWeaponData?.name ?? ares.name };
        return (target) => isAresSuperWeaponLaunchAllowed(rules, owner, target, world);
    }

    /** Deterministic project-RNG cell selection for Ares LightningRandom. */
    private findRandomMapCell(game: GameApi): Vector2 | null {
        const size = (game.mapApi as any).getRealMapSize?.();
        const width = Number(size?.width ?? size?.x);
        const height = Number(size?.height ?? size?.y);
        if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
            return null;
        }
        const x = game.generateRandomInt(0, Math.max(0, Math.floor(width) - 1));
        const y = game.generateRandomInt(0, Math.max(0, Math.floor(height) - 1));
        return game.mapApi.getTile(x, y) ? new Vector2(x, y) : null;
    }

    /**
     * Applies the content-mask portion of Antares' GetPotentialAITargets /
     * CanFireAt logic to the data exposed to the host bot. Cell-only masks
     * (land/water) cannot reject an empty centroid here, so the activation
     * path remains the final authority for those masks.
     */
    private matchesAresAITarget(game: GameApi, unit: UnitData, requiredTarget: string): boolean {
        const targets = new Set(requiredTarget
            .split(",")
            .map((token) => token.trim().toLocaleLowerCase("en-US"))
            .filter(Boolean));
        if (!targets.size || targets.has("none") || targets.has("all")) {
            return true;
        }

        const tile = game.mapApi.getTile(unit.tile.rx, unit.tile.ry);
        const zone = tile && typeof (game.mapApi as any).getTileZone === "function"
            ? (game.mapApi as any).getTileZone(tile)
            : unit.zone;
        if (targets.has("water") && zone !== ZoneType.Water) {
            return false;
        }
        if (targets.has("land") && zone !== undefined && zone !== ZoneType.Ground) {
            return false;
        }

        const typeTargets = ["infantry", "units", "buildings"].filter((target) => targets.has(target));
        // An occupied candidate can never satisfy an empty-only AI mask. A
        // future cell sampler can handle empty-cell targeting directly.
        if (targets.has("empty") && typeTargets.length === 0) {
            return false;
        }
        if (!typeTargets.length) {
            return true;
        }

        const unitType = unit.type as any;
        return (targets.has("buildings") && unitType === ObjectType.Building) ||
            (targets.has("infantry") && unitType === ObjectType.Infantry) ||
            (targets.has("units") && (unitType === ObjectType.Vehicle || unitType === ObjectType.Aircraft));
    }

    /**
     * Detect enemy major-SW launches (Ready -> gone) and roll the retail
     * AISuperDefenseProbability {brutal 90 / normal 50 / easy 10} to raise
     * Force Shield over our densest base cluster. The launch target isn't
     * exposed to bots, so shielding our highest-value cluster is the honest
     * approximation.
     */
    private watchEnemyLaunches(
        context: SupabotContext,
        allSw: { playerName: string; index?: number; type: any; status: any; ares?: any; name?: string; typeId?: string }[],
        missionController: MissionController,
        logger: DebugLogger,
    ): void {
        const { game, player } = context;
        const currentReady = new Set<string>();
        for (const sw of allSw) {
            const type = superWeaponIndex(sw);
            if (sw.playerName === player.name || !MAJOR_OFFENSIVE_SW.has(type)) {
                continue;
            }
            if (game.areAlliedPlayers(player.name, sw.playerName)) {
                continue;
            }
            if (Number(sw.status) === SuperWeaponStatus.Ready) {
                currentReady.add(`${sw.playerName}:${type}`);
            }
        }
        let launchDetected = false;
        for (const key of this.enemyReadySw) {
            if (!currentReady.has(key)) {
                launchDetected = true;
                break;
            }
        }
        this.enemyReadySw = currentReady;
        if (!launchDetected) {
            return;
        }

        const shield = allSw.find(
            (sw) =>
                sw.playerName === player.name &&
                superWeaponIndex(sw) === SuperWeaponType.ForceShield &&
                Number(sw.status) === SuperWeaponStatus.Ready,
        );
        if (!shield) {
            return;
        }
        // Antares' AIAlwaysUsesShield removes the dice roll: the AI raises its force
        // shield on every detected enemy superweapon launch.
        const alwaysUsesShield = shouldAiAlwaysUseShield(game);
        const probability = alwaysUsesShield
            ? 100
            : (FORCE_SHIELD_PROBABILITY[this.config.difficultyId] ?? 50);
        if (game.generateRandomInt(0, 99) >= probability) {
            logger(`Enemy superweapon launch detected — force shield held (roll failed).`);
            return;
        }
        const cluster = this.bestOwnBuildingCluster(game, player.name);
        if (!cluster) {
            return;
        }
        let target = { x: cluster.x, y: cluster.y };
        if (shield.ares) {
            const plannerTarget = planAresSuperWeaponTarget(this.createAresPlannerInput(
                context,
                missionController,
                game.getPlayerData(player.name),
                shield.ares,
                shield,
                [target],
            ));
            if (!plannerTarget) return;
            target = plannerTarget;
        }
        logger(`Enemy superweapon launch detected — raising force shield at (${target.x},${target.y})!`);
        player.actions.activateSuperWeapon(superWeaponIndex(shield), { rx: target.x, ry: target.y });
        this.readySince.delete(superWeaponIndex(shield));
    }

    /** Our densest building cluster by value (what the enemy would nuke). */
    private bestOwnBuildingCluster(game: GameApi, playerName: string): Cluster | null {
        const buckets = new Map<number, Cluster>();
        for (const id of game.getVisibleUnits(playerName, "self", (r) => true)) {
            const unit = game.getUnitData(id);
            if (!unit || (unit.type as any) !== ObjectType.Building) {
                continue;
            }
            const cx = Math.floor(unit.tile.rx / CLUSTER_CELL_TILES);
            const cy = Math.floor(unit.tile.ry / CLUSTER_CELL_TILES);
            const key = cx * 10000 + cy;
            let bucket = buckets.get(key);
            if (!bucket) {
                bucket = { score: 0, x: 0, y: 0, count: 0, infantry: 0 };
                buckets.set(key, bucket);
            }
            bucket.score += ((unit.rules as any).cost ?? unit.maxHitPoints);
            bucket.x += unit.tile.rx;
            bucket.y += unit.tile.ry;
            bucket.count++;
        }
        let best: Cluster | null = null;
        const keys = [...buckets.keys()].sort((a, b) => a - b);
        for (const key of keys) {
            const bucket = buckets.get(key)!;
            if (!best || bucket.score > best.score) {
                best = bucket;
            }
        }
        if (!best || best.count === 0) {
            return null;
        }
        return { ...best, x: Math.round(best.x / best.count), y: Math.round(best.y / best.count) };
    }

    /** Densest enemy cluster by unit value; infantryOnly counts infantry bodies. */
    private bestEnemyCluster(
        game: GameApi,
        playerName: string,
        infantryOnly: boolean,
        extraFilter?: (unit: UnitData) => boolean,
        clusterFilter?: (cluster: Cluster) => boolean,
        requiredHouse?: string,
        scoring: ClusterScoring = "ion",
    ): Cluster | null {
        const enemyIds = this.getAresHouseUnitIds(game, playerName, requiredHouse);
        const buckets = new Map<number, Cluster>();
        for (const id of enemyIds) {
            const unit = game.getUnitData(id);
            if (!unit) {
                continue;
            }
            if (extraFilter && !extraFilter(unit)) {
                continue;
            }
            const isInfantry = (unit.type as any) === ObjectType.Infantry;
            if (infantryOnly && !isInfantry) {
                continue;
            }
            const cx = Math.floor(unit.tile.rx / CLUSTER_CELL_TILES);
            const cy = Math.floor(unit.tile.ry / CLUSTER_CELL_TILES);
            const key = cx * 10000 + cy;
            let bucket = buckets.get(key);
            if (!bucket) {
                bucket = { score: 0, x: 0, y: 0, count: 0, infantry: 0 };
                buckets.set(key, bucket);
            }
            const rules: any = unit.rules;
            const isBuilding = (unit.type as any) === ObjectType.Building;
            // Retail category table dominates for structures; mobile blobs
            // still count by cost so an army with no visible base is a target.
            const special = isBuilding && scoring === "ion" && !infantryOnly
                ? game.getNpatchSpecialBuildingWeight?.(unit.name, this.config.difficultyId)
                : undefined;
            const categoryWeight = special ?? retailCategoryWeight(rules, isBuilding, this.config.difficultyId);
            const value = scoring === "threat"
                ? (unit.isCloaked
                    ? game.generateRandomInt(0, 100)
                    : Number(rules.threatPosed ?? rules.threat ?? rules.cost ?? unit.maxHitPoints))
                : infantryOnly
                  ? 100
                  : isBuilding
                    ? (rules.cost ?? unit.maxHitPoints) * (categoryWeight / 50)
                    : (rules.cost ?? unit.maxHitPoints);
            bucket.score += value;
            bucket.x += unit.tile.rx;
            bucket.y += unit.tile.ry;
            bucket.count++;
            if (isInfantry) {
                bucket.infantry++;
            }
            // A special-weighted candidate must compete with the incumbent's
            // actual weighted score, not its raw purchase cost. Preserve the
            // officer's legacy ordering when neither candidate has an override.
            const incumbent = bucket.target && (special !== undefined || bucket.targetUsesSpecialWeight
                ? bucket.targetValue! : this.clusterTargetScore(bucket.target, scoring));
            if (!bucket.target || value > incumbent!) {
                bucket.target = unit;
                bucket.targetValue = value;
                bucket.targetUsesSpecialWeight = special !== undefined;
            }
        }
        let best: Cluster | null = null;
        // Sorted iteration keeps the pick deterministic across clients.
        const keys = [...buckets.keys()].sort((a, b) => a - b);
        for (const key of keys) {
            const bucket = buckets.get(key)!;
            if (infantryOnly && bucket.infantry < 3) {
                continue;
            }
            const candidate = {
                ...bucket,
                // Keep the candidate on a real eligible object. This lets
                // range checks and AIRequiresTarget evaluate the same cell
                // that will be sent to the activation action.
                x: bucket.target?.tile.rx ?? Math.round(bucket.x / bucket.count),
                y: bucket.target?.tile.ry ?? Math.round(bucket.y / bucket.count),
            };
            if (clusterFilter && !clusterFilter(candidate)) {
                continue;
            }
            if (!best || candidate.score > best.score) {
                best = candidate;
            }
        }
        if (!best || best.count === 0) {
            return null;
        }
        return {
            ...best,
            x: best.target?.tile.rx ?? best.x,
            y: best.target?.tile.ry ?? best.y,
        };
    }

    private clusterTargetScore(unit: UnitData, scoring: ClusterScoring): number {
        if (scoring === "threat") {
            return Number(unit.rules.threatPosed ?? unit.rules.threat ?? unit.rules.cost ?? unit.maxHitPoints);
        }
        return Number(unit.rules.cost ?? unit.maxHitPoints);
    }

    /** Maps Ares' AI-required house relation onto the standalone bot API. */
    private getAresHouseUnitIds(game: GameApi, playerName: string, rawHouse?: string): any[] {
        const house = rawHouse === undefined
            ? "enemies"
            : normalizeAresSuperWeaponAIHouse(rawHouse);
        if (house === "none" || house === "unknown") {
            return [];
        }
        const relations = house === "owner"
            ? ["self"]
            : house === "allies" || house === "team"
              ? ["allied"]
              : house === "all"
                ? ["self", "allied", "enemy"]
                : ["enemy"];
        const ids = relations.flatMap((relation) => game.getVisibleUnits(playerName, relation as any));
        return [...new Set(ids)].sort((a, b) => String(a).localeCompare(String(b)));
    }

    /**
     * Ares UnitDelivery uses the ParaDrop targeter by default, but delivery
     * is not an attack centroid: it needs a free landing area near the
     * favorite enemy base.  The action/runtime placement code remains the
     * final authority for exact object footprints.
     */
    private findUnitDeliveryTarget(
        game: GameApi,
        playerName: string,
        matchAwareness: SupabotContext["matchAwareness"],
    ): Vector2 | null {
        const anchor = this.firstEnemy(game, playerName)?.startLocation ??
            matchAwareness.getMainRallyPoint() ??
            game.getPlayerData(playerName).startLocation;
        return anchor ? this.findBestDeliveryArea(game, anchor) : null;
    }

    /** DropPod's default is a land cell in an outer sector around own base. */
    private findDropPodTarget(game: GameApi, playerName: string): Vector2 | null {
        const anchor = game.getPlayerData(playerName).startLocation;
        if (!anchor) return null;
        const randomIndex = typeof (game as any).generateRandomInt === "function"
            ? (game as any).generateRandomInt(0, DROP_POD_RING_OFFSETS.length - 1)
            : 0;
        for (let i = 0; i < DROP_POD_RING_OFFSETS.length; i++) {
            const offset = DROP_POD_RING_OFFSETS[(randomIndex + i) % DROP_POD_RING_OFFSETS.length];
            const sector = new Vector2(anchor.x + offset[0], anchor.y + offset[1]);
            const target = this.findBestDeliveryArea(game, sector);
            if (target) return target;
        }
        return this.findBestDeliveryArea(game, anchor);
    }

    private findBestDeliveryArea(game: GameApi, anchor: { x: number; y: number }): Vector2 | null {
        let best: { score: number; x: number; y: number } | null = null;
        for (let dy = -DELIVERY_AREA_RADIUS; dy <= DELIVERY_AREA_RADIUS; dy++) {
            for (let dx = -DELIVERY_AREA_RADIUS; dx <= DELIVERY_AREA_RADIUS; dx++) {
                const x = Math.round(anchor.x + dx);
                const y = Math.round(anchor.y + dy);
                const tile = game.mapApi.getTile(x, y);
                if (!tile || !this.isDeliveryLand(tile)) continue;

                let occupied = 0;
                for (let ay = -DELIVERY_AREA_RADIUS; ay <= DELIVERY_AREA_RADIUS; ay++) {
                    for (let ax = -DELIVERY_AREA_RADIUS; ax <= DELIVERY_AREA_RADIUS; ax++) {
                        const areaTile = game.mapApi.getTile(x + ax, y + ay);
                        if (!areaTile) {
                            occupied += 25;
                            continue;
                        }
                        occupied += this.objectsOnDeliveryTile(game, areaTile).length;
                    }
                }
                // Prefer an actually empty area, then the closest stable
                // candidate.  Coordinates provide deterministic tie breaks.
                const distance = dx * dx + dy * dy;
                const score = occupied * 10000 + distance * 100 + y * 2 + x;
                if (!best || score < best.score) {
                    best = { score, x, y };
                }
            }
        }
        return best ? new Vector2(best.x, best.y) : null;
    }

    private objectsOnDeliveryTile(game: GameApi, tile: any): any[] {
        try {
            return typeof game.mapApi.getObjectsOnTile === "function"
                ? game.mapApi.getObjectsOnTile(tile) ?? []
                : [];
        } catch (err) {
            return [];
        }
    }

    private isDeliveryLand(tile: any): boolean {
        const landType = tile.landType ?? tile.onBridgeLandType;
        return landType === undefined || (
            landType !== LandType.Water &&
            landType !== LandType.Wall &&
            landType !== LandType.Cliff
        );
    }

    private empulseCannonRulesMatch(rules: any, ares: any): boolean {
        const configured = Array.isArray(ares?.empulseCannons)
            ? ares.empulseCannons.map((name: string) => name.toLocaleLowerCase("en-US"))
            : [];
        if (configured.length > 0) {
            return configured.includes(String(rules?.name ?? "").toLocaleLowerCase("en-US"));
        }
        return rules?.empulseCannon === true;
    }

    private getEmpulseCannons(game: GameApi, playerName: string, ares: any): UnitData[] {
        return game
            .getVisibleUnits(playerName, "self", (rules: any) => this.empulseCannonRulesMatch(rules, ares))
            .map((id) => game.getUnitData(id))
            .filter((unit): unit is UnitData => !!unit);
    }

    private findEmpulseCannonCell(game: GameApi, playerName: string, ares: any): Vector2 | null {
        const cannon = selectAresEmpulseLaunchSites(
            this.toAresEmpulseBuildings(game, playerName, ares),
            { ...ares, extensionType: "EMPulse", empulseTargetSelf: true },
            { rx: 0, ry: 0 },
        )[0];
        return cannon?.tile ? new Vector2(cannon.tile.rx, cannon.tile.ry) : null;
    }

    private toAresEmpulseBuildings(game: GameApi, playerName: string, ares: any): any[] {
        const playerData = game.getPlayerData(playerName);
        return this.getEmpulseCannons(game, playerName, ares).map((cannon) => ({
            id: cannon.id,
            name: cannon.name,
            tile: cannon.tile,
            hitPoints: cannon.hitPoints,
            rules: cannon.rules,
            isPoweredOn: cannon.isPoweredOn,
            poweredTrait: { isPoweredOn: () => cannon.isPoweredOn !== false },
            owner: { powerTrait: { isLowPower: () => playerData.power.isLowPower } },
            primaryWeapon: cannon.primaryWeapon
                ? {
                    rules: {
                        minimumRange: cannon.primaryWeapon.minRange ?? cannon.primaryWeapon.rules?.minimumRange,
                        range: cannon.primaryWeapon.maxRange ?? cannon.primaryWeapon.rules?.range,
                    },
                }
                : undefined,
        }));
    }

    private hasEmpulseCannonInRange(
        game: GameApi,
        playerName: string,
        ares: any,
        target: Cluster,
    ): boolean {
        return selectAresEmpulseLaunchSites(
            this.toAresEmpulseBuildings(game, playerName, ares),
            ares,
            { rx: target.x, ry: target.y },
            { superWeapon: undefined },
        ).length > 0;
    }

    /** Center of our biggest currently-attacking squad with >= minVehicles vehicles. */
    private findArmoredPushCenter(
        game: GameApi,
        missionController: MissionController,
        minVehicles: number,
    ): Vector2 | null {
        let best: { center: Vector2; vehicles: number } | null = null;
        for (const mission of missionController.getMissions()) {
            if (!(mission instanceof AttackMission) || mission.getState() !== AttackMissionState.Attacking) {
                continue;
            }
            const center = mission.getCenterOfMass();
            if (!center) {
                continue;
            }
            const vehicles = mission
                .getUnitIds()
                .map((id) => game.getUnitData(id))
                .filter((u) => u && (u.type as any) === ObjectType.Vehicle).length;
            if (vehicles >= minVehicles && (!best || vehicles > best.vehicles)) {
                best = { center, vehicles };
            }
        }
        return best ? new Vector2(Math.round(best.center.x), Math.round(best.center.y)) : null;
    }

    private findChronoCandidate(
        game: GameApi,
        missionController: MissionController,
        superWeapon?: any,
    ): { source: Vector2; destination: Vector2 } | null {
        // The Chronosphere's own authored target mask, when Ares content
        // supplies one. Undefined means "use the documented default".
        const aresChronosphere = aresChronosphereRulesFromSuperweapon(superWeapon?.ares);
        for (const mission of missionController.getMissions()) {
            if (!(mission instanceof AttackMission) || mission.getState() !== AttackMissionState.Attacking) {
                continue;
            }
            const center = mission.getCenterOfMass();
            const target = mission.getAttackArea();
            if (!center || !target) {
                continue;
            }
            const units = mission.getUnitIds().map((id) => game.getUnitData(id)).filter((u): u is UnitData => !!u);
            const vehicles = units.filter((u) => (u.type as any) === ObjectType.Vehicle).length;
            // Majority-vehicle squads only: chrono kills organic passengers.
            if (!(vehicles >= 4 && vehicles * 2 >= units.length && center.distanceTo(target) > 20)) {
                continue;
            }
            // Ares content can further restrict which of our own units may be
            // chronoshifted. Evaluate the squad against the authored rules and
            // skip the push entirely when any member is ineligible: a
            // chronoshift moves the squad as one unit, so a single ineligible
            // member would be left behind.
            const evaluation = evaluateAresChronoshiftSquad(
                units.map((unit) => ({
                    chronoshift: (unit.rules as any)?.aresChronoshift ?? null,
                    category: chronoCategoryOf(unit),
                })),
                aresChronosphere,
            );
            if (!evaluation.eligible) {
                continue;
            }
            return {
                source: new Vector2(Math.round(center.x), Math.round(center.y)),
                destination: target,
            };
        }
        return null;
    }

    /** A clear-ground tile near `near` that vehicles survive landing on. */
    private findLandingTile(game: GameApi, near: Vector2): Vector2 | null {
        const offsets = [
            [0, 0], [3, 0], [-3, 0], [0, 3], [0, -3],
            [5, 5], [-5, 5], [5, -5], [-5, -5],
        ];
        for (const [dx, dy] of offsets) {
            const x = Math.round(near.x + dx);
            const y = Math.round(near.y + dy);
            const tile = game.mapApi.getTile(x, y);
            if (!tile) {
                continue;
            }
            const landType = (tile as any).landType;
            if (landType === LandType.Clear || landType === LandType.Road) {
                return new Vector2(x, y);
            }
        }
        return null;
    }

    /** The scariest surviving enemy: most assets on the board (deterministic). */
    private firstEnemy(game: GameApi, playerName: string) {
        const enemies = game
            .getPlayers()
            .filter((name) => name !== playerName && !game.areAlliedPlayers(playerName, name))
            .map((name) => game.getPlayerData(name))
            .filter((p) => p.isCombatant);
        let best: any = null;
        let bestScore = -1;
        for (const enemy of enemies) {
            let score = 0;
            try {
                score = game.getVisibleUnits(enemy.name, "self").length;
            } catch (err) {
                score = 0;
            }
            if (score > bestScore) {
                bestScore = score;
                best = enemy;
            }
        }
        return best;
    }
}
