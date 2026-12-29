import { NotifyDestroy } from './interface/NotifyDestroy';
import { RadialTileFinder } from '@/game/map/tileFinder/RadialTileFinder';
import { NotifyDamage } from './interface/NotifyDamage';
import { fnv32aStrings } from '@/util/math';
import { BuildingEvacuateEvent } from '@/game/event/BuildingEvacuateEvent';
import { ScatterTask } from '@/game/gameobject/task/ScatterTask';
import { ArmedTrait } from '@/game/gameobject/trait/ArmedTrait';
import { AttackTrait } from '@/game/gameobject/trait/AttackTrait';
import { Weapon } from '@/game/Weapon';
import { WeaponType } from '@/game/WeaponType';
import { NotifyTick } from "./interface/NotifyTick";
import { selectGarrisonOccupyWeapon } from "./GarrisonOccupyWeapon";
import {
    canAresTrenchTraverse,
    canAresUrbanCombatInfantryOccupy,
} from '@/extensions/ares/AresUrbanCombatRuntime';
import { AresGarrisonOccupantTrait } from './AresGarrisonOccupantTrait';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';

export interface GarrisonTraitOptions {
    /** Resolves a live player to its canonical PlayerList identity. */
    getPlayerIndex?(player: any): number | undefined;
    /** #169 permanent Battle Bunker red-health rule, not civilian or tank bunker. */
    npatchPersistentBattleBunker?: boolean;
}

export const GARRISON_STATE_VERSION = 1 as const;

export interface GarrisonTraitState {
    readonly version: typeof GARRISON_STATE_VERSION;
    readonly occupantObjectIds: readonly number[];
    readonly temporaryOccupation: boolean;
    readonly trueOwnerPlayerIndex?: number;
}

export interface GarrisonRestoreContext {
    resolveObjectById?(id: number): Unit | undefined;
    resolvePlayerByIndex?(index: number): unknown;
    strict?: boolean;
}

function isCanonicalPlayerIndex(value: unknown): value is number {
    return Number.isSafeInteger(value) && (value as number) >= 0;
}

export class GarrisonTrait implements NotifyTick {
    readonly deterministicStateKey: string = "GarrisonTrait";
    private building: Building;
    private evacThreshold: number;
    private maxOccupants: number;
    private units: Unit[] = [];
    private readonly getPlayerIndex?: (player: any) => number | undefined;
    private readonly npatchPersistentBattleBunker: boolean;
    /** Owner that must receive a neutral/raidable bunker again once the
     * temporary occupants leave. This is explicit state instead of the old
     * TechLevel=-1 heuristic so player-owned Bunker.Raidable buildings work. */
    private trueOwner: any;
    private temporaryOccupation: boolean = false;
    constructor(
        building: Building,
        evacThreshold: number,
        maxOccupants: number,
        options: GarrisonTraitOptions = {},
    ) {
        this.building = building;
        this.evacThreshold = evacThreshold;
        this.maxOccupants = maxOccupants;
        this.getPlayerIndex = options.getPlayerIndex;
        this.npatchPersistentBattleBunker = options.npatchPersistentBattleBunker === true;
        this.trueOwner = (building as any).owner;
    }
    isOccupied(): boolean {
        return this.units.length > 0;
    }
    canBeOccupied(): boolean {
        const building = this.building as any;
        if (this.npatchPersistentBattleBunker) {
            return building.isSpawned && !building.isDestroyed && !building.isDisposed && building.healthTrait.health > 0;
        }
        return building.healthTrait.health > 100 * this.evacThreshold;
    }
    getOccupantCount(): number {
        return this.units.length;
    }
    /** Stable entrant order without exposing the live membership array to
     * callers that destroy occupants through the normal object lifecycle. */
    getOccupantsInEntryOrder(): readonly Unit[] {
        return this.units.slice();
    }
    getAvailableOccupantSlots(): number {
        return Math.max(0, this.maxOccupants - this.units.length);
    }
    isTemporarilyOccupied(): boolean {
        return this.temporaryOccupation;
    }
    /** Conventional capture changes the building's true owner. Temporary
     * Bunker.Raidable ownership does not. */
    setTrueOwner(owner: any): void {
        if (!this.temporaryOccupation) {
            this.trueOwner = owner;
        }
    }
    /**
     * Single authoritative occupancy gate for both cursor/order validation and
     * the final enter task. This consumes Ares CanBeOccupiedBy and
     * Bunker.Raidable without changing non-Ares garrison behavior.
     */
    canAcceptOccupant(unit: any, context: any): boolean {
        const building: any = this.building;
        // Preserve retail YR: allied players may enter an empty allied urban
        // building, but one garrison may not mix infantry belonging to two
        // different owners.
        if (this.units.length && (this.units[0] as any).owner !== unit.owner) {
            return false;
        }
        // Antares `Assaulter.Level`: the minimum authored assaulter level that
        // may assault a garrisoned building. A building with a negative
        // level is not assaultable at all; otherwise the infantry must have
        // the same level or a higher one.
        if (!this.canAresAssault(unit, context)) {
            return false;
        }
        const urban = building.rules.aresUrbanCombat ?? {
            bunkerRaidable: false,
            canBeOccupiedBy: [],
        };
        const battery = building.rules.occupantsPowerBonus > 0 && !unit.rules.slaved;
        return canAresUrbanCombatInfantryOccupy(
            urban,
            String(unit.rules?.name ?? unit.name ?? ''),
            {
                buildingCanBeOccupied: this.canBeOccupied(),
                infantryIsOccupier: !!unit.rules.occupier || battery,
                buildingIsFull: this.units.length >= this.maxOccupants,
                buildingIsEmpty: this.units.length === 0,
                sameOwner: context.areFriendly(unit, building),
                buildingIsNeutral: !!building.owner?.isNeutral,
                infantryIsHostile: !building.owner?.isNeutral && !context.areFriendly(unit, building),
                infantryIsMindControlled: !!unit.mindControllableTrait?.isActive?.() ||
                    !!unit.mindControllerTrait?.isActive?.(),
            },
        );
    }
    /**
     * Antares `Assaulter.Level`
     * (src/Ext/Building/Hooks.Trenches.cpp, BuildingClass_CanBeOccupied_SpecificAssaulters):
     *
     *  - the building's own `Assaulter.Level` is the minimum level an
     *    infantry needs to assault it; a negative value makes the building
     *    not assaultable at all,
     *  - the infantry's own `Assaulter.Level` is the level it offers.
     *
     * The check only applies when the building is garrisoned and the
     * infantry is hostile.
     */
    private canAresAssault(unit: any, context: any): boolean {
        const buildingLevel = (this.building as any)?.rules?.aresUnit?.assaulterLevel;
        if (buildingLevel === undefined) {
            return true;
        }
        // The extension's assault check is separate from ordinary
        // occupation, including an empty neutral or raidable building.
        // areFriendly resolves the live owner/alliance, not [Owner] rules.
        const isHostile = !context.areFriendly(unit, this.building);
        const isGarrisoned = this.units.length > 0;
        if (!isHostile || !isGarrisoned) {
            return true;
        }
        if (buildingLevel < 0) {
            return false;
        }
        const infantryLevel = unit?.rules?.aresUnit?.assaulterLevel ?? 0;
        return buildingLevel <= infantryLevel;
    }
    /**
     * Ares hostile assault is separate from ordinary occupation. Restrict
     * this route to an explicitly authored nonoccupier ground infantry;
     * dual-flag and unusual movement combinations are not inferred here.
     */
    canAssaultOccupants(unit: any, context: any): boolean {
        const building: any = this.building;
        if (unit?.isInfantry?.() !== true || unit.rules?.assaulter !== true ||
            unit.rules?.occupier || unit.zone !== ZoneType.Ground ||
            !unit.isSpawned || unit.isDestroyed || unit.isDisposed ||
            !building.isSpawned || building.isDestroyed || building.isDisposed ||
            building.warpedOutTrait?.isActive?.() ||
            !this.units.length || context.areFriendly(unit, building)) {
            return false;
        }
        const targetLevel = building.rules?.aresUnit?.assaulterLevel ?? 0;
        const assaulterLevel = unit.rules?.aresUnit?.assaulterLevel ?? 0;
        return targetLevel >= 0 && assaulterLevel >= targetLevel;
    }
    /**
     * The native assault routine receives the actual assaulter and kills
     * all occupants; Ares corrects the reversed victim/assaulter ledger.
     * Do not fabricate a weapon hit or put this nonoccupier into limbo.
     * The existing occupant destruction bridge removes membership and
     * handles the last-occupant temporary-owner reversion.
     */
    assaultOccupants(unit: any, context: any): void {
        if (!this.canAssaultOccupants(unit, context)) return;
        const killer = { obj: unit, player: unit.owner };
        for (const victim of this.units.slice()) {
            if (this.units.includes(victim) && !(victim as any).isDestroyed &&
                !(victim as any).isDisposed) {
                context.destroyObject(victim, killer, true);
            }
        }
    }
    /** Exact Ares #666 legality predicate for clicking from this occupied
     * building into an adjacent same-ID trench segment. */
    canTraverseTo(targetBuilding: any): boolean {
        return canAresTrenchTraverse(this.building as any, targetBuilding);
    }
    /**
     * Ares moves occupants in list order until the destination is full or the
     * source is empty. The infantry never leaves limbo, so this is one atomic
     * deterministic garrison-state transfer rather than a movement task.
     */
    traverseTo(targetBuilding: any, context: any): number {
        if (!this.canTraverseTo(targetBuilding)) return 0;
        const target: GarrisonTrait = targetBuilding.garrisonTrait;
        let moved = 0;
        while (this.units.length && target.getAvailableOccupantSlots() > 0) {
            const unit = this.units.shift()!;
            if (!target.addOccupant(unit, context)) {
                // Capacity is the only expected refusal on Ares' redirect path;
                // restore deterministic source ordering if a host veto occurs.
                this.units.unshift(unit);
                break;
            }
            moved++;
        }
        if (moved > 0) {
            this.restoreTemporaryOwnerIfEmpty(context);
            this.updateOccupantWeapons(context);
            target.updateOccupantWeapons(context);
        }
        return moved;
    }
    /**
     * Claim an empty neutral or Bunker.Raidable building for the entering
     * infantry while retaining the prior owner for Ares' automatic reversion.
     */
    beginTemporaryOccupation(newOwner: any, context: any): boolean {
        const building: any = this.building;
        if (this.units.length || building.owner === newOwner) return false;
        if (!this.temporaryOccupation) {
            this.trueOwner = building.owner;
            this.temporaryOccupation = true;
        }
        context.changeObjectOwner(building, newOwner);
        return true;
    }
    /**
     * Revert an empty temporarily claimed building. Exposed so occupant-death
     * paths (for example UC.PassThrough) can complete the same lifecycle even
     * though no explicit evacuation task ran.
     */
    restoreTemporaryOwnerIfEmpty(context: any): boolean {
        const building: any = this.building;
        if (this.units.length || !this.temporaryOccupation) return false;
        const previousOwner = building.owner;
        // Antares #838: a raided building is only returned to its previous
        // owner if that house has not been defeated. A defeated house has no
        // claim on the building, so it stays with the raider.
        if (this.trueOwner && building.owner !== this.trueOwner && !this.trueOwner.defeated) {
            context.changeObjectOwner(building, this.trueOwner);
        }
        this.temporaryOccupation = false;
        if (!building.isDestroyed) {
            if (building.rules.occupantsPowerBonus && building.rules.power > 0) {
                building.owner.powerTrait?.updateFrom(building, "update", context);
            }
            this.updateOccupantWeapons(context);
        }
        return previousOwner !== building.owner;
    }
    /** Add one already-limbo infantry to this garrison and install the shared
     * death-lifecycle bridge used by UC.PassThrough and normal destruction. */
    addOccupant(unit: Unit, context: GameContext): boolean {
        if (this.units.length >= this.maxOccupants) return false;
        this.units.push(unit);
        const occupant: any = unit;
        if (!occupant.aresGarrisonOccupantTrait) {
            occupant.aresGarrisonOccupantTrait = new AresGarrisonOccupantTrait(this.building as any);
            occupant.addTrait?.(occupant.aresGarrisonOccupantTrait);
        }
        else {
            occupant.aresGarrisonOccupantTrait.retarget?.(this.building as any);
        }
        if ((this.building as any).rules.occupantsPowerBonus && (this.building as any).rules.power > 0) {
            (this.building as any).owner.powerTrait?.updateFrom(this.building, "update", context);
        }
        this.updateOccupantWeapons(context);
        return true;
    }
    /** Called from an occupant's own destruction lifecycle. */
    handleOccupantDestroyed(unit: Unit, context: GameContext): void {
        const index = this.units.indexOf(unit);
        if (index < 0) return;
        this.units.splice(index, 1);
        const building: any = this.building;
        const owner = building.owner;
        // A normal same-owner energy occupant died in a surviving reactor.
        // Temporary occupation/owner reversion and destroyed/warped hosts
        // have their own power lifecycle; do not add a second update there.
        const refreshBattery = !this.temporaryOccupation && owner === (unit as any).owner && !owner?.isNeutral &&
            building.isSpawned && !building.isDestroyed && !building.isDisposed && !building.warpedOutTrait?.isActive?.() &&
            building.rules.occupantsPowerBonus > 0 && building.rules.power > 0;
        if (!building.isDestroyed) {
            this.restoreTemporaryOwnerIfEmpty(context);
            if (refreshBattery && building.owner === owner) {
                owner.powerTrait?.updateFrom(building, "update", context);
            }
            this.updateOccupantWeapons(context);
        }
    }
    /**
     * InitialPayload creates the infantry directly in limbo rather than
     * walking it through GarrisonBuildingTask.  This keeps normal manual
     * entry semantics untouched while still enforcing MaxNumberOccupants.
     */
    addInitialOccupant(unit: Unit, context: GameContext): boolean {
        return this.addOccupant(unit, context);
    }
    /**
     * Urban combat: an occupied building fires the occupants' OccupyWeapon
     * (retail behavior — garrisonable civilian structures carry no weapons of
     * their own). The weapon rate already scales with the occupant count.
     */
    getOccupantWeaponSource():{id:number;name:string}|undefined {
        return selectGarrisonOccupyWeapon(this.units);
    }
    private getOccupantWeaponName(): string | undefined {
        // The same first-armed-entrant/rank selection is used by strict restore.
        return this.getOccupantWeaponSource()?.name;
    }
    [NotifyTick.onTick](building: Building, game: any): void {
        // Rank can change in limbo (script, academy/transport rank transfer,
        // reset or restored state), so an entry-only refresh is insufficient.
        if (!this.units.length || (building as any).rules.occupantsPowerBonus) return;
        const weaponName = this.getOccupantWeaponName();
        if (weaponName && weaponName.toLowerCase() !== (building as any).armedTrait?.primaryWeapon?.name?.toLowerCase()) {
            this.updateOccupantWeapons(game, true);
        }
    }
    updateOccupantWeapons(game: any, preserveAttackState = false): void {
        const building: any = this.building;
        const weaponName = this.getOccupantWeaponName();
        if (weaponName && !building.rules.occupantsPowerBonus) {
            if (!building.armedTrait) {
                building.armedTrait = new ArmedTrait(building, game.rules);
                building.addTrait(building.armedTrait);
            }
            if (!building.attackTrait) {
                building.attackTrait = new AttackTrait(game.map.tiles, game.map.tileOccupation);
                building.addTrait(building.attackTrait);
            }
            if (building.armedTrait.primaryWeapon?.rules.name?.toLowerCase() !== weaponName.toLowerCase()) {
                building.armedTrait.primaryWeapon = Weapon.factory(weaponName, WeaponType.Primary, building, game.rules);
                building.armedTrait.secondaryWeapon = undefined;
            }
            if (!preserveAttackState) building.attackTrait.setDisabled(false);
        }
        else if (building.armedTrait && !building.rules.primary) {
            building.armedTrait.primaryWeapon = undefined;
            building.armedTrait.secondaryWeapon = undefined;
            building.attackTrait?.setDisabled(true);
            building.unitOrderTrait?.getTasks?.().forEach((task: any) => task.cancel?.());
        }
    }
    [NotifyDamage.onDamage](building: Building, context: GameContext): void {
        // The permanent #169 Battle Bunker retains occupants on ordinary
        // damage, including red health. The separate destruction callback
        // still owns lethal evacuation/cleanup.
        if (!this.npatchPersistentBattleBunker && (building as any).healthTrait.health <= 100 * this.evacThreshold) {
            this.evacuate(context);
        }
    }
    [NotifyDestroy.onDestroy](building: Building, context: GameContext, reason: any, isImmediate: boolean): void {
        if (isImmediate) {
            // Copy because each passenger's death trait may remove itself from
            // this.units while the host is being torn down.
            for (const unit of [...this.units]) {
                context.destroyObject(unit, reason, true);
            }
            this.units = [];
        }
        else {
            this.evacuate(context);
        }
    }
    getHash(): number {
        // Temporary ownership is already present in the building's owner hash;
        // include the retained true owner identity so two peers cannot silently
        // disagree about who receives an emptied raidable bunker.
        const ownerIdentity = this.getTrueOwnerIdentity();
        return fnv32aStrings([
            "garrison",
            "temporary-owner",
            this.temporaryOccupation ? 1 : 0,
            ownerIdentity.tag,
            ...ownerIdentity.parts,
            "occupants",
            ...this.units.map(unit => unit.getHash()),
        ]);
    }
    debugGetState(): {
        units: any[];
        temporaryOccupation: boolean;
        trueOwner?: string;
    } {
        return {
            units: this.units.map(unit => unit.debugGetState()),
            temporaryOccupation: this.temporaryOccupation,
            trueOwner: String(this.trueOwner?.id ?? this.trueOwner?.name ?? this.trueOwner?.country?.id ?? '') || undefined,
        };
    }
    /** Canonical garrison state; live unit/player references never cross a snapshot boundary. */
    captureState(): GarrisonTraitState {
        const occupantObjectIds = this.units.map((unit) => requiredObjectId(unit));
        if (new Set(occupantObjectIds).size !== occupantObjectIds.length) {
            throw new Error("Cannot serialize garrison with duplicate occupants");
        }
        const trueOwnerPlayerIndex = this.trueOwner
            ? (this.getPlayerIndex
                ? this.getPlayerIndex(this.trueOwner)
                : this.trueOwner.playerListIndex)
            : undefined;
        if (this.trueOwner && !isCanonicalPlayerIndex(trueOwnerPlayerIndex)) {
            throw new Error("Cannot serialize garrison true owner without a canonical PlayerList index");
        }
        return {
            version: GARRISON_STATE_VERSION,
            occupantObjectIds,
            temporaryOccupation: this.temporaryOccupation,
            ...(trueOwnerPlayerIndex === undefined ? {} : { trueOwnerPlayerIndex }),
        };
    }

    /** Resolves every reference before replacing the live garrison state. */
    restoreState(state: unknown, context: GarrisonRestoreContext = {}): void {
        if (typeof state !== "object" || state === null) {
            throw new Error("Invalid garrison state: expected an object");
        }
        const candidate = state as Record<string, unknown>;
        if (candidate.version !== GARRISON_STATE_VERSION) {
            throw new Error(`Unsupported garrison state version: ${String(candidate.version)}`);
        }
        if (!Array.isArray(candidate.occupantObjectIds) || typeof candidate.temporaryOccupation !== "boolean") {
            throw new Error("Invalid garrison state: occupants and temporaryOccupation are required");
        }
        const ids = candidate.occupantObjectIds.map((id, index) => {
            if (!Number.isSafeInteger(id) || (id as number) < 0) {
                throw new Error(`Invalid garrison state: occupantObjectIds[${index}]`);
            }
            return id as number;
        });
        if (new Set(ids).size !== ids.length) {
            throw new Error("Invalid garrison state: duplicate occupant object ID");
        }
        const ownerIndex = candidate.trueOwnerPlayerIndex;
        if (ownerIndex !== undefined && !isCanonicalPlayerIndex(ownerIndex)) {
            throw new Error("Invalid garrison state: trueOwnerPlayerIndex");
        }
        if (candidate.temporaryOccupation && ownerIndex === undefined) {
            throw new Error("Invalid garrison state: temporary occupation has no retained owner");
        }

        const owner = ownerIndex === undefined
            ? undefined
            : context.resolvePlayerByIndex?.(ownerIndex as number);
        if (ownerIndex !== undefined && !owner) {
            throw new Error(`Cannot restore garrison owner ${ownerIndex}: unresolved`);
        }
        const units = ids.map((id) => {
            const unit = context.resolveObjectById?.(id);
            if (!unit) {
                throw new Error(`Cannot restore garrison occupant ${id}: unresolved`);
            }
            if (unit.id !== id) {
                throw new Error(`Cannot restore garrison occupant ${id}: resolver returned ${String(unit.id)}`);
            }
            return unit;
        });
        if (new Set(units).size !== units.length) {
            throw new Error("Invalid garrison state: resolver returned duplicate occupants");
        }
        if (owner && (owner as any).playerListIndex !== undefined &&
            (owner as any).playerListIndex !== ownerIndex) {
            throw new Error(`Cannot restore garrison owner ${ownerIndex}: resolver returned a different player`);
        }
        if (context.strict && ownerIndex !== undefined &&
            !isCanonicalPlayerIndex((owner as any)?.playerListIndex)) {
            throw new Error(`Cannot restore garrison owner ${ownerIndex}: resolver returned an unindexed player`);
        }

        this.units = units;
        this.trueOwner = owner;
        this.temporaryOccupation = candidate.temporaryOccupation;
        for (const unit of units) {
            const occupant: any = unit;
            if (!occupant.aresGarrisonOccupantTrait) {
                occupant.aresGarrisonOccupantTrait = new AresGarrisonOccupantTrait(this.building as any);
                occupant.addTrait?.(occupant.aresGarrisonOccupantTrait);
            }
            else {
                occupant.aresGarrisonOccupantTrait.retarget?.(this.building as any);
            }
        }
    }
    dispose(): void {
        this.building = undefined as any;
        this.trueOwner = undefined;
    }

    private getTrueOwnerIdentity(): { tag: number; parts: (string | number)[] } {
        if (!this.trueOwner) {
            return { tag: 0, parts: [] };
        }
        const index = this.getPlayerIndex
            ? this.getPlayerIndex(this.trueOwner)
            : this.trueOwner.playerListIndex;
        if (isCanonicalPlayerIndex(index)) {
            return { tag: 1, parts: [index] };
        }
        if (this.getPlayerIndex) {
            // A configured resolver is authoritative. Do not let a stale
            // object-local index or display name masquerade as canonical.
            return { tag: 3, parts: [] };
        }
        // Legacy/test-only fallback. Explicitly domain-separate it from both
        // canonical identity and an unresolved configured resolver.
        const fallback = String(this.trueOwner.id ?? this.trueOwner.name ?? this.trueOwner.country?.id ?? "");
        return { tag: 2, parts: [fallback.length, fallback] };
    }
    evacuate(context: GameContext, forceDestroy: boolean = false): void {
        const building: any = this.building;
        const units = this.units;
        if (units.length) {
            const speedTypeMap = new Map<string, Unit[]>();
            for (const unit of units) {
                speedTypeMap.set((unit as any).rules.speedType, (speedTypeMap.get((unit as any).rules.speedType) || []).concat(unit));
            }
            for (const [speedType, typeUnits] of speedTypeMap) {
                const finder = new RadialTileFinder((context as any).map.tiles, (context as any).map.mapBounds, building.tile, building.art.foundation, 1, 1, (tile) => {
                    return (context as any).map.terrain.getPassableSpeed(tile, speedType, true, false) > 0 &&
                        Math.abs(tile.z - building.tile.z) < 2 &&
                        !(context as any).map.terrain.findObstacles({ tile, onBridge: undefined }, typeUnits[0]).length;
                });
                const exitTile = finder.getNextTile();
                for (const unit of typeUnits) {
                    const unitIndex = units.indexOf(unit);
                    if (exitTile) {
                        units.splice(unitIndex, 1);
                        (unit as any).aresGarrisonOccupantTrait?.release?.();
                        (context as any).unlimboObject(unit, exitTile);
                        (unit as any).unitOrderTrait.addTask(new ScatterTask(context as any));
                    }
                    else if (!forceDestroy) {
                        (context as any).destroyObject(unit, { player: (unit as any).owner });
                        // The occupant trait removes itself from units during
                        // destroyObject; only splice if it did not.
                        const remainingIndex = units.indexOf(unit);
                        if (remainingIndex >= 0) units.splice(remainingIndex, 1);
                    }
                }
            }
            const oldOwner = building.owner;
            if (!units.length && !building.isDestroyed) {
                // Ares Bunker.Raidable and retail neutral urban buildings both
                // revert to the owner captured at temporary-entry time.
                this.restoreTemporaryOwnerIfEmpty(context);
            }
            if (!building.isDestroyed &&
                building.rules.occupantsPowerBonus &&
                building.rules.power > 0) {
                building.owner.powerTrait?.updateFrom(building, "update", context);
            }
            if (!building.isDestroyed) {
                this.updateOccupantWeapons(context);
            }
            (context as any).events.dispatch(new BuildingEvacuateEvent(building, oldOwner));
        }
    }
}

function requiredObjectId(object: any): number {
    if (!Number.isSafeInteger(object?.id) || object.id < 0) {
        throw new Error("Cannot serialize garrison reference without a valid object id");
    }
    return object.id;
}
