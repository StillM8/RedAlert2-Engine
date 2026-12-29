import {
    AresIfvModeRules,
    AresPoweredByRules,
    DEFAULT_ARES_IFV_MODE,
    DEFAULT_ARES_WEAPON_TURRET_INDEX,
    getAresWeaponTurretIndex,
} from "@/extensions/ares/AresTechnoExtensions";

/**
 * Runtime decision inputs intentionally use structural probes.  This keeps
 * the adapter independent from Techno, Vehicle, Building, and their traits;
 * integration can pass those objects later without making this module own
 * lifecycle or state changes.
 */
export interface AresIfvPassengerLike {
    ifvMode?: number;
    rules?: { ifvMode?: number };
}

export interface AresIfvDecision {
    mode: number;
    weaponNumber: number;
    turretIndex: number;
    uiName?: string;
}

export interface AresPoweredByProviderLike {
    typeId?: string;
    name?: string;
    rules?: { id?: string; name?: string };
    isBuilding?: () => boolean;
    isSpawned?: boolean | (() => boolean);
    isDestroyed?: boolean;
    isCrashing?: boolean;
    isDisposed?: boolean;
    isAlive?: boolean | (() => boolean);
    health?: number;
    healthTrait?: { health?: number };
    buildStatus?: boolean | number | string;
    operational?: boolean | (() => boolean);
    isOperational?: () => boolean;
    isReady?: () => boolean;
    isWarpedOut?: boolean | (() => boolean);
    underEMP?: boolean | (() => boolean);
    operated?: boolean | (() => boolean);
    powerOnline?: boolean | (() => boolean);
    warpedOutTrait?: { isActive?: () => boolean };
    empTrait?: { isUnderEMP?: () => boolean };
    operatorTrait?: { isOffline?: () => boolean };
    poweredTrait?: { isPoweredOn?: () => boolean };
}

export interface AresPoweredByDecision {
    powered: boolean;
    matchingProviderCount: number;
    onlineProvider?: AresPoweredByProviderLike;
}

type BooleanProbe = boolean | (() => boolean) | undefined;

function normalizeId(value: unknown): string {
    return String(value ?? "").trim().toLocaleLowerCase("en-US");
}

function finiteMode(value: unknown): number {
    return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
        ? value
        : DEFAULT_ARES_IFV_MODE;
}

function readBoolean(value: BooleanProbe): boolean | undefined {
    if (typeof value === "function") return value();
    return value;
}

function passengerMode(passenger: AresIfvPassengerLike | undefined): number {
    return finiteMode(passenger?.ifvMode ?? passenger?.rules?.ifvMode);
}

/**
 * Resolves the weapon/turret decision for an IFV and its first passenger.
 * Ares uses the first passenger only; WeaponX is 1-based while IFVMode is
 * 0-based, so IFVMode=4 selects Weapon5. With no gunner the host
 * returns to the same ordinary slot (Weapon1) used by its base armament.
 */
export function resolveAresIfvDecision(
    hostRules: AresIfvModeRules,
    passengers: readonly AresIfvPassengerLike[] = [],
): AresIfvDecision {
    const mode = passengerMode(passengers[0]);
    const weaponNumber = mode + 1;
    const uiName = hostRules.weaponUiNames.get(weaponNumber);
    return {
        mode,
        weaponNumber,
        turretIndex: getAresWeaponTurretIndex(hostRules, weaponNumber),
        ...(uiName === undefined ? {} : { uiName }),
    };
}

/** Returns the authored provider/building ID used for case-insensitive matching. */
export function getAresPoweredByProviderId(provider: AresPoweredByProviderLike): string {
    return [provider.typeId, provider.rules?.id, provider.rules?.name, provider.name]
        .find(value => typeof value === "string" && value.trim().length > 0) ?? "";
}

export function matchesAresPoweredByProvider(
    rules: AresPoweredByRules,
    provider: AresPoweredByProviderLike,
): boolean {
    const providerId = normalizeId(getAresPoweredByProviderId(provider));
    if (!providerId) return false;
    return rules.providers.some(expected => normalizeId(expected) === providerId);
}

function isOperationalBuilding(provider: AresPoweredByProviderLike): boolean {
    if (provider.isBuilding?.() !== true || readBoolean(provider.isSpawned) !== true) {
        return false;
    }
    if (provider.isDestroyed === true || provider.isCrashing === true || provider.isDisposed === true ||
        readBoolean(provider.isAlive) === false) {
        return false;
    }
    const health = provider.healthTrait?.health ?? provider.health;
    if (typeof health === "number" && health <= 0) {
        return false;
    }
    const operational = readBoolean(provider.operational) ??
        readBoolean(provider.isOperational ? () => provider.isOperational!() : undefined);
    if (operational === false) {
        return false;
    }
    const ready = readBoolean(provider.isReady ? () => provider.isReady!() : undefined) ??
        (typeof provider.buildStatus === "boolean"
            ? provider.buildStatus
            : provider.buildStatus === 1 ||
                (typeof provider.buildStatus === "string" && provider.buildStatus.toLocaleLowerCase("en-US") === "ready"));
    if (ready !== undefined) {
        return ready;
    }
    return operational === true;
}

function isWarpedOut(provider: AresPoweredByProviderLike): boolean {
    return readBoolean(provider.isWarpedOut) ??
        readBoolean(provider.warpedOutTrait?.isActive
            ? () => provider.warpedOutTrait!.isActive!()
            : undefined) ?? false;
}

function isUnderEmp(provider: AresPoweredByProviderLike): boolean {
    return readBoolean(provider.underEMP) ??
        readBoolean(provider.empTrait?.isUnderEMP
            ? () => provider.empTrait!.isUnderEMP!()
            : undefined) ?? false;
}

function isOperated(provider: AresPoweredByProviderLike): boolean {
    const explicit = readBoolean(provider.operated);
    if (explicit !== undefined) return explicit;
    const operatorOffline = readBoolean(provider.operatorTrait?.isOffline
        ? () => provider.operatorTrait!.isOffline!()
        : undefined);
    return operatorOffline === undefined ? true : !operatorOffline;
}

function isPowerOnline(provider: AresPoweredByProviderLike): boolean {
    return readBoolean(provider.powerOnline) ??
        readBoolean(provider.poweredTrait?.isPoweredOn
            ? () => provider.poweredTrait!.isPoweredOn!()
            : undefined) ?? true;
}

export function isAresPoweredByProviderOnline(provider: AresPoweredByProviderLike): boolean {
    return isOperationalBuilding(provider) &&
        !isWarpedOut(provider) &&
        !isUnderEmp(provider) &&
        isOperated(provider) &&
        isPowerOnline(provider);
}

/**
 * Resolves the current PoweredBy state from the owner's provider collection.
 * The fixed Ares relation is OR: one matching online provider is sufficient.
 */
export function resolveAresPoweredByDecision(
    rules: AresPoweredByRules,
    providers: Iterable<AresPoweredByProviderLike> = [],
): AresPoweredByDecision {
    let matchingProviderCount = 0;
    let onlineProvider: AresPoweredByProviderLike | undefined;
    for (const provider of providers) {
        if (!matchesAresPoweredByProvider(rules, provider)) continue;
        matchingProviderCount++;
        if (onlineProvider === undefined && isAresPoweredByProviderOnline(provider)) {
            onlineProvider = provider;
        }
    }
    return {
        powered: onlineProvider !== undefined,
        matchingProviderCount,
        ...(onlineProvider === undefined ? {} : { onlineProvider }),
    };
}

export function isAresPoweredBySatisfied(
    rules: AresPoweredByRules,
    providers: Iterable<AresPoweredByProviderLike> = [],
): boolean {
    return resolveAresPoweredByDecision(rules, providers).powered;
}

export { DEFAULT_ARES_WEAPON_TURRET_INDEX };
