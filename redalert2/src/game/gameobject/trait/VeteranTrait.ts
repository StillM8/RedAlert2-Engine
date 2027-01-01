import {quoteYrOrdinaryExactFirstVeteran} from "@/game/rules/YrOrdinaryExactVeteranPolicy";
import { VeteranLevel } from '@/game/gameobject/unit/VeteranLevel';
import { fnv32aStrings } from '@/util/math';
import { NotifyTargetDestroy } from '@/game/trait/interface/NotifyTargetDestroy';
import { UnitPromoteEvent } from '@/game/event/UnitPromoteEvent';
import { VeteranAbility } from '@/game/gameobject/unit/VeteranAbility';
import { CloakableTrait } from './CloakableTrait';
import { ArmedTrait } from './ArmedTrait';
import { SensorsTrait } from './SensorsTrait';
import {
    createKillAttribution,
    resolveKillRecipients,
    type KillAttribution,
} from '@/game/KillExperience';
import { getAresPassengerRules } from '@/extensions/ares/AresPassengers';
import { resolveAresFactoryPlantCost } from '@/extensions/ares/AresFactoryPlant';
import type { NpatchEdition } from '@/extensions/npatch/Edition';
import {
    applyAresPromotionTypeConversion,
    resolveAresPromotionTypeConversion,
} from '@/extensions/ares/AresPromotionTypeConversion';

/**
 * The price the game treats a type as having.
 *
 * Antares' `FakeOf` substitutes another type's price; a type without the
 * key keeps its own.
 */
function getEffectiveCost(rules: any): number {
    const effective = rules?.effectiveCost;
    if (typeof effective === "number" && Number.isFinite(effective)) {
        return effective;
    }
    const cost = rules?.cost;
    return typeof cost === "number" && Number.isFinite(cost) ? cost : 0;
}
interface GameObject {
    owner?: unknown;
    rules: {
        cost: number;
        veteranAbilities: Set<VeteranAbility>;
        eliteAbilities: Set<VeteranAbility>;
        trainable?: boolean;
        dontScore?: boolean;
        insignificant?: boolean;
        organic?: boolean;
    };
    traits: { find(type: any): any; add(trait: any): void; getAll(): any[] };
    armedTrait?: ArmedTrait;
    cloakableTrait?: CloakableTrait;
    sensorsTrait?: SensorsTrait;
    suppressionTrait?: any;
    unitOrderTrait: any;
    transportTrait?: { units: GameObject[] };
    veteranTrait?: VeteranTrait;
    explodes?: boolean;
    radarInvisible?: boolean;
    c4?: boolean;
    defaultToGuardArea?: boolean;
    crusher?: boolean;
    isDestroyed?: boolean;
    isCrashing?: boolean;
    veteranLevel: VeteranLevel;
    isTechno(): boolean;
    isInfantry(): boolean;
    resetGuardModeToIdle(): void;
}
interface VeteranRules {
    veteranRatio: number;
    veteranCap: VeteranLevel;
    veteranSpeed: number;
    veteranArmor: number;
    veteranCombat: number;
    veteranROF: number;
    veteranSight: number;
}
interface GameManager {
    rules: {
        npatchEdition?: NpatchEdition;
        general: {
            cloakDelay: number;
        };
    };
    events: {
        dispatch(event: UnitPromoteEvent): void;
    };
    areFriendly(obj1: GameObject, obj2: GameObject): boolean;
    addObjectTrait(obj: GameObject, trait: any): void;
}
interface Weapon {
    warhead: {
        rules: {
            temporal?: boolean;
            parasite?: boolean;
        };
    };
}
export class VeteranTrait implements NotifyTargetDestroy {
    readonly deterministicStateKey: string = "VeteranTrait";
    private gameObject: GameObject;
    private veteranRules: VeteranRules;
    private veteranLevel: VeteranLevel;
    private xp: number;
    private promotionThresh: number;
    /**
     * The rank the last promotion reached and whether it was allowed to
     * flash. This is presentation state, not simulation state: it is not
     * hashed and not part of the world snapshot, because Antares derives the
     * flash from the promotion itself.
     */
    private lastPromotion?: { level: VeteranLevel; flash: boolean };
    constructor(gameObject: GameObject, veteranRules: VeteranRules) {
        this.gameObject = gameObject;
        this.veteranRules = veteranRules;
        this.veteranLevel = VeteranLevel.None;
        this.xp = 0;
        // Antares FakeOf substitutes another type's price, and the promotion
        // threshold is derived from the price.
        // Antares `GlobalVeteranRatio` overrides the global `VeteranRatio`
        // when it is authored.
        const veteranRatio = (gameObject.rules as any)?.aresGeneralVeteranRatio ??
            veteranRules.veteranRatio;
        this.promotionThresh = getEffectiveCost(gameObject.rules) * veteranRatio + 1;
    }
    /**
     * Canonical state: rank selects weapons/abilities now, accumulated XP
     * decides the next promotion tick. promotionThresh is rules-derived.
     * XP is a float; Number-to-string formatting is deterministic in JS.
     */
    getHash(): number {
        return fnv32aStrings(["VeteranTrait", this.veteranLevel, this.xp]);
    }
    captureState(): { level: VeteranLevel; xp: number } {
        return { level: this.veteranLevel, xp: this.xp };
    }
    restoreState(state: unknown): void {
        if (typeof state !== "object" || state === null) {
            throw new Error("Invalid VeteranTrait state");
        }
        const candidate = state as { level?: unknown; xp?: unknown };
        if (!Number.isSafeInteger(candidate.level) || (candidate.level as number) < VeteranLevel.None ||
            (candidate.level as number) > VeteranLevel.Elite) {
            throw new Error("Invalid VeteranTrait state: level");
        }
        if (typeof candidate.xp !== "number" || !Number.isFinite(candidate.xp) || candidate.xp < 0) {
            throw new Error("Invalid VeteranTrait state: xp");
        }
        this.veteranLevel = candidate.level as VeteranLevel;
        this.xp = candidate.xp;
    }
    [NotifyTargetDestroy.onDestroy](source: GameObject, target: GameObject, weapon?: Weapon, gameManager?: GameManager, attribution?: KillAttribution): void {
        const actualSource = gameManager?.rules?.npatchEdition === "extended-169"
            ? attribution?.firingGarrison?.occupant ?? source : source;
        if (actualSource.isDestroyed && !actualSource.isCrashing)
            return;
        if (!target.isTechno())
            return;
        if (target.rules.dontScore || target.rules.insignificant)
            return;
        const isParasiteKill = weapon?.warhead.rules.parasite === true && actualSource.rules.organic;
        if (isParasiteKill || gameManager?.areFriendly(actualSource, target)) {
            return;
        }
        const killAttribution = attribution ?? createKillAttribution({ obj: source, weapon });
        const recipient = resolveKillRecipients(killAttribution, gameManager)
            .find(candidate => candidate.object === this.gameObject);
        if (!recipient || this.veteranLevel >= this.veteranRules.veteranCap)
            return;
        let targetPrice = getEffectiveCost(target.rules);
        let threshold = this.promotionThresh;
        if (gameManager?.rules?.npatchEdition === "extended-169") {
            // #169 B55: price the victim against its own house, and each
            // recipient against its own house. Never borrow the victim's
            // plant roster for the recipient. Evaluate at the kill, not spawn.
            targetPrice = resolveAresFactoryPlantCost(target.rules, target.owner, "extended-169", undefined, targetPrice);
            const nominalPrice = getEffectiveCost(this.gameObject.rules);
            const ownerPrice = resolveAresFactoryPlantCost(this.gameObject.rules, this.gameObject.owner, "extended-169", undefined, nominalPrice);
            if (ownerPrice !== nominalPrice) {
                const ratio = (this.gameObject.rules as any).aresGeneralVeteranRatio ?? this.veteranRules.veteranRatio;
                const ownerThreshold = ownerPrice * ratio + 1;
                // Store the award in the existing nominal XP scale. A plant
                // gained/lost later must not reprice already earned progress.
                if (ownerThreshold > 0) threshold = ownerThreshold;
            }
        }
        const award = targetPrice * (target.veteranLevel + 1) * recipient.multiplier;
        // Divide the award first: an exactly full rank must remain one,
        // not 0.999… due to rounding a precomputed price multiplier.
        const xpGain = threshold === this.promotionThresh ? award : (award / threshold) * this.promotionThresh;
        const exactRank=quoteYrOrdinaryExactFirstVeteran(gameManager,source,target,weapon,killAttribution,recipient,
            this.veteranLevel,this.xp,this.promotionThresh,xpGain);
        if (this.gainXP(exactRank??xpGain) && gameManager) {
            this.handlePromotion(this.gameObject, gameManager);
        }
    }
    /**
     * Initial benefits set an absolute minimum, not an XP award: country
     * veteran plus a half-rank academy means veteran, not veteran-and-a-half.
     * Store the fractional part in the same XP used by combat and snapshots.
     * Do not emit a combat promotion event or convert a newly made unit.
     */
    ensureStartingVeterancy(value: number): void {
        if (!Number.isFinite(value) || value <= 0) return;
        const floor = Math.min(value, VeteranLevel.Elite);
        const level = Math.floor(floor) as VeteranLevel;
        const xp = (floor - level) * this.promotionThresh;
        if (this.veteranLevel > level || (this.veteranLevel === level && this.xp >= xp)) return;
        this.setVeteranLevel(level);
        this.xp = xp;
    }
    /**
     * Current engine rank plus its own normalized progress, bounded by
     * the ordinary live rank cap. This is the Phobos spawn-manager
     * comparison scale, never another XP award or raw cost-based copy.
     */
    getNormalizedPhobosSpawnVeterancy(): number | undefined {
        const cap = this.veteranRules.veteranCap;
        if (!Number.isSafeInteger(cap) || cap < VeteranLevel.None || cap > VeteranLevel.Elite ||
            !Number.isSafeInteger(this.veteranLevel) || this.veteranLevel < VeteranLevel.None ||
            this.veteranLevel > cap || !Number.isFinite(this.promotionThresh) || this.promotionThresh <= 0 ||
            !Number.isFinite(this.xp) || this.xp < 0) return undefined;
        return Math.min(cap, this.veteranLevel + this.xp / this.promotionThresh);
    }
    /** Raise at most to this child's own ordinary cap. Existing higher
     * progress (including elite remainder) is preserved. Only a rank
     * transition reselects weapons; no extra promotion/kill event runs. */
    raisePhobosSpawnVeterancyFloor(value: number): void {
        const current = this.getNormalizedPhobosSpawnVeterancy();
        if (current === undefined || !Number.isFinite(value) || value <= current) return;
        const floor = Math.min(value, this.veteranRules.veteranCap);
        if (floor <= current) return;
        const level = Math.floor(floor) as VeteranLevel;
        const xp = (floor - level) * this.promotionThresh;
        if (this.veteranLevel > level || (this.veteranLevel === level && this.xp >= xp)) return;
        if (this.veteranLevel !== level) this.setVeteranLevel(level);
        this.xp = xp;
    }
    setRelativeXP(percentage: number): void {
        this.gainXP(Math.floor(percentage * this.promotionThresh));
    }
    gainXP(amount: number): boolean {
        this.xp += amount;
        if (this.xp >= this.promotionThresh) {
            const newLevel = Math.min(this.veteranLevel + Math.floor(this.xp / this.promotionThresh), this.veteranRules.veteranCap);
            const levelIncrease = newLevel - this.veteranLevel;
            if (levelIncrease > 0) {
                this.xp -= levelIncrease * this.promotionThresh;
                this.setVeteranLevel(newLevel);
                return true;
            }
        }
        return false;
    }
    promote(levels: number, gameManager: GameManager): void {
        const newLevel = Math.min(this.veteranLevel + levels, this.veteranRules.veteranCap);
        if (newLevel > this.veteranLevel) {
            this.setVeteranLevel(newLevel);
            this.handlePromotion(this.gameObject, gameManager);
        }
    }
    /**
     * Ares Promote.IncludePassengers mirrors rank, not XP.  Existing passenger
     * XP is discarded even when the passenger was already at the mirrored rank.
     * This entry point deliberately does not recursively promote nested cargo.
     */
    setRankFromTransport(level: VeteranLevel, gameManager: GameManager, silent: boolean = false): void {
        const newLevel = Math.min(Math.max(level, VeteranLevel.None), this.veteranRules.veteranCap) as VeteranLevel;
        const changed = newLevel !== this.veteranLevel;
        this.xp = 0;
        this.setVeteranLevel(newLevel);
        if (changed) {
            // Antares promotes the passengers of a transport silently and
            // without the flash: HandlePromotion(passenger, true, false).
            this.handlePromotion(this.gameObject, gameManager, false, silent, !silent);
        }
    }
    isMaxLevel(): boolean {
        return this.veteranLevel === this.veteranRules.veteranCap;
    }
    isElite(): boolean {
        return this.veteranLevel === VeteranLevel.Elite;
    }
    /** Reset rank and accumulated experience when Ares transfers a unit. */
    resetToRookie(): void {
        this.veteranLevel = VeteranLevel.None;
        this.xp = 0;
        this.gameObject.armedTrait?.toggleEliteWeapons?.(false);
    }
    /**
     * Raise a unit to a rank without granting it experience.
     *
     * The retail AI creates the members of a veteran team at veteran rank
     * (`TeamType.VeteranLevel`), so the rank is set directly rather than
     * earned through kills. The rank is clamped to the unit's own cap, and a
     * request that does not raise the rank leaves the accumulated experience
     * alone.
     */
    promoteToRank(level: VeteranLevel): void {
        if (!Number.isFinite(level)) {
            return;
        }
        const capped = Math.min(Math.max(level, VeteranLevel.None), this.veteranRules.veteranCap) as VeteranLevel;
        if (capped === this.veteranLevel) {
            return;
        }
        this.setVeteranLevel(capped);
    }
    private setVeteranLevel(level: VeteranLevel): void {
        this.veteranLevel = level;
        this.gameObject.armedTrait?.toggleEliteWeapons?.(this.veteranLevel === VeteranLevel.Elite);
    }
    private handlePromotion(gameObject: GameObject, gameManager: GameManager, propagatePassengers = true, silent = false, flash = true): void {
        if (this.hasVeteranAbility(VeteranAbility.CLOAK)) {
            if (!gameObject.cloakableTrait) {
                gameObject.cloakableTrait = new CloakableTrait(
                    gameObject,
                    gameManager.rules.general.cloakDelay,
                    true,
                    (gameObject.rules as any)?.aresUnit?.cloak,
                    (gameObject.rules as any)?.aresUnit?.cloak?.stages,
                );
                gameManager.addObjectTrait(gameObject, gameObject.cloakableTrait);
            }
        }
        if (this.hasVeteranAbility(VeteranAbility.EXPLODES)) {
            if (!gameObject.explodes) {
                gameObject.explodes = true;
                if (!gameObject.armedTrait) {
                    gameObject.armedTrait = new ArmedTrait(gameObject as any, gameManager.rules as any);
                    gameManager.addObjectTrait(gameObject, gameObject.armedTrait);
                }
            }
        }
        if (this.hasVeteranAbility(VeteranAbility.RADAR_INVISIBLE)) {
            if (!gameObject.radarInvisible) {
                gameObject.radarInvisible = true;
            }
        }
        if (this.hasVeteranAbility(VeteranAbility.SENSORS)) {
            if (!gameObject.sensorsTrait) {
                gameObject.sensorsTrait = new SensorsTrait();
                gameManager.addObjectTrait(gameObject, gameObject.sensorsTrait);
            }
        }
        if (gameObject.isInfantry() && this.hasVeteranAbility(VeteranAbility.FEARLESS)) {
            gameObject.suppressionTrait?.disable?.();
        }
        if (this.hasVeteranAbility(VeteranAbility.C4)) {
            if (!gameObject.c4) {
                gameObject.c4 = true;
            }
        }
        if (this.hasVeteranAbility(VeteranAbility.GUARD_AREA)) {
            if (!gameObject.defaultToGuardArea) {
                gameObject.defaultToGuardArea = true;
                if (gameObject.unitOrderTrait.isIdle?.()) {
                    gameObject.resetGuardModeToIdle();
                }
            }
        }
        if (this.hasVeteranAbility(VeteranAbility.CRUSHER)) {
            if (!gameObject.crusher) {
                gameObject.crusher = true;
            }
        }
        if (propagatePassengers && getAresPassengerRules(gameObject.rules)?.promoteIncludePassengers) {
            for (const passenger of gameObject.transportTrait?.units ?? []) {
                if (passenger.rules.trainable === true && passenger.veteranTrait) {
                    // The passenger is promoted silently, matching Ares'
                    // HandlePromotion(passenger, true, false).
                    passenger.veteranTrait.setRankFromTransport(this.veteranLevel, gameManager, true);
                }
            }
        }
        // Antares `Promote.VeteranType`/`Promote.EliteType`: the promoted unit
        // turns into the named type, and then receives the authored
        // experience on top of the experience it already had.
        if (this.veteranLevel > VeteranLevel.None) {
            const promotion = applyAresPromotionTypeConversion(gameObject, gameManager, this.veteranLevel);
            if (promotion.converted && promotion.replacement) {
                // The conversion replaced the unit: the new object carries the
                // rank and the experience of the unit it replaces, plus the
                // authored promotion experience.
                const inheritedXp = this.xp + promotion.experience;
                promotion.replacement.veteranTrait?.adoptRank(this.veteranLevel, inheritedXp, gameManager);
                gameManager.events.dispatch(new UnitPromoteEvent(promotion.replacement, this.veteranLevel, silent, flash));
                this.lastPromotion = { level: this.veteranLevel, flash };
                return;
            }
        }
        gameManager.events.dispatch(new UnitPromoteEvent(gameObject, this.veteranLevel, silent, flash));
        this.lastPromotion = { level: this.veteranLevel, flash };
    }

    /**
     * Take over the rank and accumulated experience of another object.
     *
     * Antares' `TechnoExt::UpdateType` converts the object in place and then
     * recalculates its statistics, so the converted unit keeps the rank and
     * the experience of the unit it replaces.
     */
    adoptRank(level: VeteranLevel, xp: number, gameManager: GameManager): void {
        if (!Number.isFinite(level) || level < VeteranLevel.None) {
            return;
        }
        this.setVeteranLevel(Math.min(level, this.veteranRules.veteranCap) as VeteranLevel);
        this.xp = Number.isFinite(xp) && xp > 0 ? xp : 0;
    }
    /**
     * The presentation state of the last promotion.
     *
     * The renderer uses this to decide whether the unit flashes at all: Ares
     * promotes the passengers of a transport without the flourish, so a
     * passenger changes rank without flashing.
     */
    getPromotionPresentation(): { level: VeteranLevel; flash: boolean } | undefined {
        return this.lastPromotion;
    }
    getVeteranSightMultiplier(): number {
        return this.getVeteranAbilityMultiplier(VeteranAbility.SIGHT);
    }
    getVeteranSpeedMultiplier(): number {
        return this.getVeteranAbilityMultiplier(VeteranAbility.FASTER);
    }
    getVeteranArmorMultiplier(): number {
        return this.getVeteranAbilityMultiplier(VeteranAbility.STRONGER);
    }
    getVeteranDamageMultiplier(): number {
        return this.getVeteranAbilityMultiplier(VeteranAbility.FIREPOWER);
    }
    getVeteranRofMultiplier(): number {
        return this.getVeteranAbilityMultiplier(VeteranAbility.ROF);
    }
    hasVeteranAbility(ability: VeteranAbility): boolean {
        return ((this.veteranLevel === VeteranLevel.Veteran &&
            this.gameObject.rules.veteranAbilities.has(ability)) ||
            (this.veteranLevel >= VeteranLevel.Elite &&
                this.gameObject.rules.eliteAbilities.has(ability)));
    }
    private getVeteranAbilityMultiplier(ability: VeteranAbility): number {
        let multiplier = 1;
        if ((this.veteranLevel === VeteranLevel.Veteran &&
            this.gameObject.rules.veteranAbilities.has(ability)) ||
            (this.veteranLevel >= VeteranLevel.Elite &&
                this.gameObject.rules.eliteAbilities.has(ability))) {
            multiplier = this.getVeteranRulesMultiplier(ability);
        }
        return multiplier;
    }
    private getVeteranRulesMultiplier(ability: VeteranAbility): number {
        switch (ability) {
            case VeteranAbility.FASTER:
                return this.veteranRules.veteranSpeed;
            case VeteranAbility.STRONGER:
                return this.veteranRules.veteranArmor;
            case VeteranAbility.FIREPOWER:
                return this.veteranRules.veteranCombat;
            case VeteranAbility.ROF:
                return this.veteranRules.veteranROF;
            case VeteranAbility.SIGHT:
                return this.veteranRules.veteranSight;
            default:
                throw new Error(`Unhandled VeteranAbility: ${ability}`);
        }
    }
    dispose(): void {
        this.gameObject = undefined as any;
    }
}