import { ObjectType } from "@/engine/type/ObjectType";
import { getAresBuildingSuperWeaponProviderNames, type AresSuperWeaponProviderBuilding } from "@/extensions/ares/AresSuperWeaponProviders";

/**
 * Pure availability rules for Ares superweapons.
 *
 * The evaluator deliberately knows nothing about a particular mod, profile,
 * building name, or UI. Callers provide the current house state and the
 * provider building types that are currently owned. This keeps the same
 * availability decision usable by the runtime, AI, and presentation layers.
 */

export type AresAvailabilityList = string | readonly string[] | Iterable<string>;

export interface AresSuperWeaponAvailabilityRules {
    requiredHouses?: AresAvailabilityList;
    forbiddenHouses?: AresAvailabilityList;
    legacyAuxBuilding?: string;
    auxBuildings?: AresAvailabilityList;
    negBuildings?: AresAvailabilityList;
    allowPlayer?: boolean | string;
    allowAI?: boolean | string;
    shots?: number | string;
    alwaysGranted?: boolean | string;
    /** Charge/Drain handlers do not support SW.Shots. */
    useChargeDrain?: boolean;

    /** Raw parsed Ares entries, as retained by AresSuperWeaponDefinition. */
    extensionEntries?: ReadonlyMap<string, string | string[]>;
}

/** Shell restrictions disable ordinary provider grants, but campaign does not
 * use multiplayer's superweapons switch. Existing gift grants remain separate. */
export function isAresSuperWeaponDisabledFromShell(rules: any, world: any): boolean {
    return rules?.disableableFromShell === true && world?.gameOpts?.superWeapons === false &&
        world?.campaignMode !== true;
}

export interface AresSuperWeaponAvailabilityContext {
    countryId?: string;
    isAi: boolean;
    defeated?: boolean;
    /** All currently owned building type names, used by Aux/NegBuildings. */
    ownedBuildingTypes: Iterable<string>;
    /** Provider building types currently owned for this superweapon. */
    ownedProviderBuildingTypes: Iterable<string>;
    shotsFired?: number;
}

export interface AresSuperWeaponOwnerLike {
    country?: { id?: string; name?: string };
    isAi?: boolean;
    defeated?: boolean;
    buildings?: Iterable<AresSuperWeaponProviderBuilding>;
    getOwnedObjectsByType?: (type: ObjectType) => Iterable<AresSuperWeaponProviderBuilding>;
}

/**
 * Immutable building-state projection used by the runtime reconciliation
 * loop. Provider slots are indexed once per ownership change instead of
 * being normalized once for every Ares superweapon on every game tick.
 */
export interface AresSuperWeaponAvailabilityOwnerSnapshot {
    countryId?: string;
    isAi: boolean;
    defeated: boolean;
    ownedBuildingTypes: readonly string[];
    providerBuildingTypesBySuperWeapon: ReadonlyMap<string, readonly string[]>;
}

export type AresSuperWeaponAvailabilityFailure =
    | "defeated"
    | "forbidden-house"
    | "missing-required-house"
    | "player-not-allowed"
    | "ai-not-allowed"
    | "missing-aux-building"
    | "has-negative-building"
    | "shot-limit"
    | "missing-provider-building";

const AVAILABILITY_KEYS = new Set([
    "sw.requiredhouses",
    "sw.forbiddenhouses",
    "sw.auxbuildings",
    "sw.negbuildings",
    "sw.allowplayer",
    "sw.allowai",
    "sw.shots",
    "sw.alwaysgranted",
]);

/** Whether a definition explicitly opts into the shared availability layer. */
export function hasAresSuperWeaponAvailabilityConfiguration(
    rules: AresSuperWeaponAvailabilityRules,
): boolean {
    if (rules.requiredHouses !== undefined ||
        rules.forbiddenHouses !== undefined ||
        rules.legacyAuxBuilding !== undefined ||
        rules.auxBuildings !== undefined ||
        rules.negBuildings !== undefined ||
        rules.allowPlayer !== undefined ||
        rules.allowAI !== undefined ||
        rules.shots !== undefined ||
        rules.alwaysGranted !== undefined) {
        return true;
    }
    return [...(rules.extensionEntries?.keys() ?? [])]
        .some((key) => AVAILABILITY_KEYS.has(normalize(key)));
}

export interface AresSuperWeaponAvailabilityResult {
    available: boolean;
    /** Stable reason list for callers that only need explainability. */
    reasons: readonly AresSuperWeaponAvailabilityFailure[];
    /** Detailed alias retained for diagnostics and existing callers. */
    failures: readonly AresSuperWeaponAvailabilityFailure[];
    providerBuildingPresent: boolean;
    shotsLimit: number;
    shotsRemaining?: number;
}

function normalize(value: string): string {
    return value.trim().toLocaleLowerCase("en-US");
}

function buildingName(building: { name?: string; rules?: { name?: string } }): string | undefined {
    return building.name ?? building.rules?.name;
}

function ownerBuildings(owner: AresSuperWeaponOwnerLike): Iterable<AresSuperWeaponProviderBuilding> {
    // Keep the live-owner adapter's existing limbo semantics: Player's
    // filtered query excludes buildings that are owned but not currently
    // deployed. The world cache still keys off Player.buildings below.
    return owner.getOwnedObjectsByType?.(ObjectType.Building) ?? owner.buildings ?? [];
}

function asValues(value: AresAvailabilityList | string | string[] | undefined): string[] {
    if (value === undefined) return [];
    const values = typeof value === "string" ? [value] : [...value];
    return values
        .flatMap(item => item.split(","))
        .map(item => normalize(item))
        .filter(Boolean);
}

function names(values: Iterable<string>): Set<string> {
    return new Set([...values].map(normalize).filter(Boolean));
}

function rawEntry(
    rules: AresSuperWeaponAvailabilityRules,
    ...keys: string[]
): string | string[] | undefined {
    if (!rules.extensionEntries) return undefined;
    const expected = new Set(keys.map(normalize));
    for (const [key, value] of rules.extensionEntries) {
        if (expected.has(normalize(key))) return value;
    }
    return undefined;
}

function listField(
    rules: AresSuperWeaponAvailabilityRules,
    value: AresAvailabilityList | undefined,
    ...rawKeys: string[]
): string[] {
    const typed = asValues(value);
    if (value !== undefined) return typed;
    return asValues(rawEntry(rules, ...rawKeys));
}

function boolField(
    rules: AresSuperWeaponAvailabilityRules,
    value: boolean | string | undefined,
    defaultValue: boolean,
    ...rawKeys: string[]
): boolean {
    const raw = value !== undefined ? value : rawEntry(rules, ...rawKeys);
    if (typeof raw === "boolean") return raw;
    if (typeof raw === "string") {
        const normalized = normalize(raw);
        if (["yes", "true", "1", "on"].includes(normalized)) return true;
        if (["no", "false", "0", "off"].includes(normalized)) return false;
    }
    return defaultValue;
}

function numberField(
    rules: AresSuperWeaponAvailabilityRules,
    value: number | string | undefined,
    defaultValue: number,
    ...rawKeys: string[]
): number {
    const raw = value !== undefined ? value : rawEntry(rules, ...rawKeys);
    const parsed = typeof raw === "number" ? raw : typeof raw === "string" ? Number(raw.trim()) : NaN;
    return Number.isFinite(parsed) ? Math.trunc(parsed) : defaultValue;
}

function hasHouse(houses: Set<string>, countryId: string | undefined): boolean {
    if (!houses.size || houses.has("none") || houses.has("all")) return true;
    return countryId !== undefined && houses.has(normalize(countryId));
}

function hasAny(values: Set<string>, candidates: readonly string[]): boolean {
    return candidates.some(candidate => values.has(candidate));
}

/**
 * Evaluate the common Ares superweapon availability gates.
 *
 * Every failure is returned in a stable order so callers can present a
 * useful diagnostic without changing the decision. `AlwaysGranted` bypasses
 * only the provider-building requirement; Ares still applies the house,
 * auxiliary-building, player/AI, shot, and defeated-player restrictions.
 */
export function evaluateAresSuperWeaponAvailability(
    rules: AresSuperWeaponAvailabilityRules,
    context: AresSuperWeaponAvailabilityContext,
): AresSuperWeaponAvailabilityResult {
    const requiredHouses = new Set(listField(rules, rules.requiredHouses, "SW.RequiredHouses", "RequiredHouses"));
    const forbiddenHouses = new Set(listField(rules, rules.forbiddenHouses, "SW.ForbiddenHouses", "ForbiddenHouses"));
    const auxBuildings = listField(rules, rules.auxBuildings, "SW.AuxBuildings", "AuxBuildings");
    const legacyAux = normalize(rules.legacyAuxBuilding ?? "");
    const negBuildings = listField(rules, rules.negBuildings, "SW.NegBuildings", "NegBuildings");
    const ownedBuildings = names(context.ownedBuildingTypes);
    const ownedProviders = names(context.ownedProviderBuildingTypes);
    const providerBuildingPresent = ownedProviders.size > 0;
    const parsedShotsLimit = numberField(rules, rules.shots, -1, "SW.Shots", "Shots");
    // Ares documents -1 as the unlimited sentinel. Treat other negative
    // values as the same safe unlimited fallback instead of inventing a
    // second, undocumented shot policy.
    const shotsLimit = rules.useChargeDrain === true
        ? -1
        : parsedShotsLimit < -1 ? -1 : parsedShotsLimit;
    const shotsFired = Math.max(0, Math.trunc(context.shotsFired ?? 0));
    const shotsRemaining = shotsLimit >= 0 ? Math.max(0, shotsLimit - shotsFired) : undefined;
    const alwaysGranted = boolField(rules, rules.alwaysGranted, false, "SW.AlwaysGranted", "AlwaysGranted");
    const failures: AresSuperWeaponAvailabilityFailure[] = [];

    if (context.defeated === true) failures.push("defeated");
    if (hasAny(forbiddenHouses, [normalize(context.countryId ?? "")]) ||
        forbiddenHouses.has("all")) {
        failures.push("forbidden-house");
    }
    if (!hasHouse(requiredHouses, context.countryId)) failures.push("missing-required-house");
    if (context.isAi && !boolField(rules, rules.allowAI, true, "SW.AllowAI", "AllowAI")) {
        failures.push("ai-not-allowed");
    }
    if (!context.isAi && !boolField(rules, rules.allowPlayer, true, "SW.AllowPlayer", "AllowPlayer")) {
        failures.push("player-not-allowed");
    }
    if ((legacyAux && legacyAux !== "none" && legacyAux !== "<none>" && !ownedBuildings.has(legacyAux)) ||
        (auxBuildings.length && !hasAny(ownedBuildings, auxBuildings))) {
        failures.push("missing-aux-building");
    }
    if (hasAny(ownedBuildings, negBuildings)) failures.push("has-negative-building");
    if (shotsLimit >= 0 && shotsFired >= shotsLimit) failures.push("shot-limit");
    if (!alwaysGranted && !providerBuildingPresent) failures.push("missing-provider-building");

    return {
        available: failures.length === 0,
        reasons: failures,
        failures,
        providerBuildingPresent,
        shotsLimit,
        shotsRemaining,
    };
}

/**
 * Create the owner-side state needed by all Ares superweapon gates. The
 * snapshot is intentionally mod-neutral and can be safely cached by the
 * world trait until the owner's building collection changes.
 */
export function createAresSuperWeaponAvailabilityOwnerSnapshot(
    owner: AresSuperWeaponOwnerLike,
): AresSuperWeaponAvailabilityOwnerSnapshot {
    const buildings = [...ownerBuildings(owner)];
    const ownedBuildingTypes = buildings
        .map(buildingName)
        .filter((name): name is string => !!name);
    const providerBuildingTypesBySuperWeapon = new Map<string, string[]>();

    for (const building of buildings) {
        const name = buildingName(building);
        if (!name) continue;
        for (const provider of getAresBuildingSuperWeaponProviderNames(building)) {
            const key = normalize(provider);
            if (!key) continue;
            const providerBuildings = providerBuildingTypesBySuperWeapon.get(key) ?? [];
            providerBuildings.push(name);
            providerBuildingTypesBySuperWeapon.set(key, providerBuildings);
        }
    }

    return {
        countryId: owner.country?.id ?? owner.country?.name,
        isAi: owner.isAi === true,
        defeated: owner.defeated === true,
        ownedBuildingTypes,
        providerBuildingTypesBySuperWeapon,
    };
}

/** Evaluate one Ares superweapon against a previously-built owner snapshot. */
export function evaluateAresSuperWeaponAvailabilityForOwnerSnapshot(
    rules: AresSuperWeaponAvailabilityRules,
    owner: AresSuperWeaponAvailabilityOwnerSnapshot,
    superWeaponName: string,
    shotsFired = 0,
): AresSuperWeaponAvailabilityResult {
    const providerBuildingTypes = owner.providerBuildingTypesBySuperWeapon.get(normalize(superWeaponName)) ?? [];
    return evaluateAresSuperWeaponAvailability(rules, {
        countryId: owner.countryId,
        isAi: owner.isAi,
        defeated: owner.defeated,
        ownedBuildingTypes: owner.ownedBuildingTypes,
        ownedProviderBuildingTypes: providerBuildingTypes,
        shotsFired,
    });
}

/**
 * Build the common availability context from a live owner without teaching
 * the evaluator about Player or Building classes. This is the single runtime
 * adapter used by grants, removal, UI-facing inventory, and activation gates.
 */
export function evaluateAresSuperWeaponAvailabilityForOwner(
    rules: AresSuperWeaponAvailabilityRules,
    owner: AresSuperWeaponOwnerLike,
    superWeaponName: string,
    shotsFired = 0,
): AresSuperWeaponAvailabilityResult {
    return evaluateAresSuperWeaponAvailabilityForOwnerSnapshot(
        rules,
        createAresSuperWeaponAvailabilityOwnerSnapshot(owner),
        superWeaponName,
        shotsFired,
    );
}

/** Generic name for consumers that do not need the Ares-prefixed adapter name. */
export const evaluateSuperWeaponAvailability = evaluateAresSuperWeaponAvailability;
