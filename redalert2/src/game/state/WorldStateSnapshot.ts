import {ORDINARY_PAID_AIRCRAFT_ORIGIN_KEY} from "@/game/rules/YrOrdinaryPaidAircraftRepairPolicy";
import {preflightOrdinaryPaidAircraftRepairWorld} from "./OrdinaryPaidAircraftRepairPreflight";
import {captureOrdinarySuppressionStance,ORDINARY_SUPPRESSION_STANCE_KEY,type OrdinarySuppressionStance} from "@/game/rules/YrOrdinaryDerivedInfantryStancePolicy";
import {preflightOrdinarySuppressionWorld} from "./OrdinarySuppressionStancePreflight";
import {assertNoActiveStockCampaignTeamSnapshot} from "./StockCampaignPaidAiDemandPreflight";
import {assertNoActiveOrdinaryHospitalSnapshot} from "./YrOrdinaryHospitalPreflight";
import {preflightOrdinaryBuildingCrew} from "./AresOrdinaryBuildingCrewPreflight";
import {requireExclusiveOrdinaryPersistenceWitnesses} from "./ExclusiveOrdinaryPersistencePreflight";
import {preflightOrdinaryPaidBuildingBuildup} from "./OrdinaryPaidBuildingBuildupPreflight";
import {validatePlayerNeutralGarrisonWorld,assertPlayerNeutralGarrisonWire} from "./PlayerNeutralGroundGarrisonPreflight";
import {validateEasyNeutralGarrisonWorld} from "./OrdinaryEasyNeutralGarrisonPreflight";
import {ORDINARY_PAID_DEPOT_REPAIR_KEY} from "@/game/gameobject/task/OrdinaryPaidDepotRepairType";
import {prepareOrdinaryPaidDepotRepairRestore} from "./OrdinaryPaidDepotRepairPreflight";
import {assertOrdinaryPaidGatherWire,validateOrdinaryPaidOreGatherWorld} from "./OrdinaryPaidOreGatherPreflight";
import {preflightOrdinaryPaidOreUnload} from "./OrdinaryPaidOreUnloadPreflight";
import {preflightSelfHealingTimers} from "./SelfHealingPreflight";
import {parseCampaignRedeploySnapshot,preflightCampaignRedeploy,type CampaignRedeploySnapshot} from "@/extensions/phobos/CampaignRedeployState";
import {preflightPaidVehicleExit} from "./PaidVehicleExitPreflight";
import {preflightPaidInfantryExit} from "./PaidInfantryExitPreflight";
import {preflightPlayerNeutralCapture} from "./PlayerNeutralCapturePreflight";
import {preflightPlayerEngineerRepair} from "./PlayerEngineerRepairPreflight";
import {preflightPlayerGroundGarrison} from "./PlayerGroundGarrisonPreflight";
import {preflightPlayerGroundBoarding} from "./PlayerGroundBoardingPreflight";
import { prepareGeneratedCrateRestore, validateGeneratedCrates, type GeneratedCrateState } from "./GeneratedCrateCheckpoint";
import { Coords } from "@/game/Coords";
import { roundToDecimals } from "@/util/math";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { DockableTrait } from "@/game/gameobject/trait/DockableTrait";
import { selectGarrisonOccupyWeapon,isOrdinaryGarrisonWeaponHost } from "@/game/gameobject/trait/GarrisonOccupyWeapon";
import type { PreparedOccupiedGarrisonWeapon } from "@/game/gameobject/trait/ArmedTrait";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import { ObjectType } from "@/engine/type/ObjectType";
import { resolveAresTunnelType } from "@/extensions/ares/AresTunnelTypes";
import { Vector2 } from "@/game/math/Vector2";
import { PrngState } from "@/game/Prng";
import { getObjectTraitFactory, getRuntimeAttachKey } from "@/game/state/ObjectTraitFactoryRegistry";

export const WORLD_STATE_SNAPSHOT_VERSION = 1 as const;

export interface WorldTraitState {
    key: string;
    state: unknown;
}

/**
 * A trait the object factory does not build, so restore must re-attach it from
 * a registered factory before applying its state.
 */
export interface WorldAttachedTraitState {
    key: string;
    context: unknown;
    state: unknown;
}

export interface WorldObjectState {
    id: number;
    type: number;
    name: string;
    ownerIndex: number | null;
    spawned: boolean;
    limbo?: {
        selected: boolean;
        controlGroup?: number;
        inTransport: boolean;
        /** Only Ares house/type tunnel limbo; ordinary transports omit this. */
        tunnelType?: string;
    };
    position?: {
        rx: number;
        ry: number;
        subCell: number;
        /** Exact offset before the object's own foundation center. Absent from older v1 snapshots. */
        tileOffset?: [number, number];
        desiredSubCell?: number;
        tileElevation: number;
        worldY: number;
    };
    core: Record<string, unknown>;
    traits: WorldTraitState[];
    attachedTraits?: WorldAttachedTraitState[];
}

export interface WorldPlayerState {
    index: number;
    credits: number;
    score: number;
    cratesPickedUp?: number;
    buildingsCaptured?: number; // absent in earlier v1 checkpoints
    defeated: boolean;
    resigned: boolean;
    dropped: boolean;
    aresFirestormActive: boolean;
    aresFirestormSuperWeaponActive?: boolean;
    aresFirestormTriggerActive?: boolean;
    productionEnabled: boolean;
    aiTriggersEnabled: boolean;
    cheerCooldownTicks: number;
    buildLimitState?: unknown;
    unitsBuilt: Record<string, number>;
    unitsKilled: Record<string, number>;
    unitsLost: Record<string, number>;
    traits: WorldTraitState[];
}

export interface WorldAllianceState {
    first: number;
    second: number;
    status: number;
}

export interface WorldSelectionState {
    selected: number[];
    groups: [number, number[]][];
}

export interface WorldTraitOwnerState {
    key: string;
    state: unknown;
}

export interface WorldStateSnapshot {
    version: typeof WORLD_STATE_SNAPSHOT_VERSION;
    tick: number;
    currentTime: number;
    nextObjectId: number;
    status: number;
    prng: PrngState;
    players: WorldPlayerState[];
    objects: WorldObjectState[];
    limboObjects: WorldObjectState[];
    alliances: WorldAllianceState[];
    alliancesFixed: boolean;
    selection?: WorldSelectionState;
    teamState?: unknown;
    secretLabState?: unknown;
    generatedCrates?: GeneratedCrateState;
    phobosCampaignRedeploy?: CampaignRedeploySnapshot;
    traits: WorldTraitOwnerState[];
}

export interface WorldStateRestoreOptions {
    strict?: boolean;
    resolveObjectById?: (id: number) => any;
    resolvePlayerByIndex?: (index: number) => any;
    createObject?: (type: number, name: string) => any;
    spawnObject?: (object: any, tile: any) => void;
    unspawnObject?: (object: any) => void;
}

function isFiniteNumber(value: unknown): value is number {
    return typeof value === "number" && Number.isFinite(value);
}

function assertSafeId(value: unknown, label: string): number {
    if (!Number.isSafeInteger(value) || (value as number) < 0) {
        throw new Error(`Invalid world state ${label}`);
    }
    return value as number;
}

function assertBoolean(value: unknown, label: string): boolean {
    if (typeof value !== "boolean") {
        throw new Error(`Invalid world state ${label}`);
    }
    return value;
}

function assertString(value: unknown, label: string): string {
    if (typeof value !== "string") {
        throw new Error(`Invalid world state ${label}`);
    }
    return value;
}

function playerIndex(player: any): number | null {
    return Number.isSafeInteger(player?.playerListIndex) && player.playerListIndex >= 0
        ? player.playerListIndex
        : null;
}

function objectKey(trait: any): string {
    const explicit = trait?.deterministicStateKey ?? trait?.stateKey;
    if (typeof explicit === "string" && explicit.length) {
        return explicit;
    }
    const name = trait?.constructor?.name;
    return typeof name === "string" && name.length ? name : "anonymous-trait";
}

function captureTraitState(trait: any): WorldTraitState | undefined {
    const method = typeof trait?.captureState === "function"
        ? "captureState"
        : typeof trait?.serializeState === "function"
            ? "serializeState"
            : undefined;
    if (!method) {
        return undefined;
    }
    return { key: objectKey(trait), state: trait[method]() };
}

function captureObjectCore(object: any, game:any): Record<string, unknown> {
    const core: Record<string, unknown> = {
        isCrashing: object?.isCrashing === true,
        isDestroyed: object?.isDestroyed === true,
        isDisposed: object?.isDisposed === true,
        isSpawned: object?.isSpawned === true,
        deathType: object?.deathType,
    };
    const fields = [
        "direction",
        "zone",
        "onBridge",
        "isFiring",
        "isPanicked",
        "guardMode",
        "purchaseValue",
        "infDeathType",
        "spinVelocity",
        "turretNo",
        "isSinker",
        "pitch",
        "yaw",
        "roll",
        "overlayId",
        "value",
        "radarInvisible",
    ];
    for (const field of fields) {
        if (object && Object.prototype.hasOwnProperty.call(object, field)) {
            const value = object[field];
            if (value === undefined || typeof value === "function") {
                continue;
            }
            if (typeof value === "number" || typeof value === "string" || typeof value === "boolean") {
                core[field] = value;
            }
        }
    }
    if (object?.type === ObjectType.Building) {
        core.initialFactoryOwnerId = object.initialFactoryOwnerId ?? null;
        if (object.rules?.returnable || object.rules?.npatchReturnOnDefeat || object.initialReturnOwnerIndex !== undefined) {
            core.initialReturnOwnerIndex = object.initialReturnOwnerIndex ?? null;
        }
    }
    if (object?.isInfantry?.()) {
        core.stance = object.stance;
        const suppression=captureOrdinarySuppressionStance(game,object);
        if(suppression)core[ORDINARY_SUPPRESSION_STANCE_KEY]=suppression;
    }
    if (object?.healthTrait && typeof object.healthTrait.getHitPoints === "function") {
        core.healthHitPoints = object.healthTrait.getHitPoints();
    }
    if (object?.veteranTrait && typeof object.veteranTrait.captureState === "function") {
        core.veteranState = object.veteranTrait.captureState();
    }
    if (object?.ammoTrait && typeof object.ammoTrait.captureState === "function") {
        core.ammoState = object.ammoTrait.captureState();
    }
    if (object?.poweredTrait && typeof object.poweredTrait.isPoweredOn === "function") {
        core.poweredOn = object.poweredTrait.isPoweredOn(false);
    }
    // B66 ordinary emitted-shot provenance is canonical in-flight but
    // the general active-projectile restore codec is not yet qualified.
    if (object?.isProjectile?.() && object.npatchGarrisonFiring) core.npatchGarrisonFiringPending = true;
    // The Ares wave's own state: the remaining energy and the age decide
    // how the wave behaves, so a save taken mid-wave has to carry them.
    if (object?.isProjectile?.() && typeof object.captureAresWaveState === "function") {
        const waveState = object.captureAresWaveState();
        if (waveState) {
            core.aresWaveState = waveState;
        }
    }
    return core;
}

/** This codec only covers assigned, stationary, conventional airport-bound
 * descent. Reservation/approach/callback-bearing tasks keep their existing
 * unsupported status. Do not generalize absolute-Y to terrain-based units. */
function airportLandingOffset(pad:any,slot:number,tile:any): [number,number]|undefined {
    const dockOffset=pad.dockTrait.getDockOffset(slot),map=pad.position.getMapPosition();
    const offset:[number,number]=[map?.x+dockOffset?.x-tile.rx*Coords.LEPTONS_PER_TILE,
        map?.y+dockOffset?.z-tile.ry*Coords.LEPTONS_PER_TILE];
    return offset.every(Number.isFinite)?offset:undefined;
}
function captureAirportLandingDescent(object:any): {version:1;padId:number}|undefined {
    const pad=object?.airportBoundTrait?.preferredAirport,tile=object?.position?.tile;
    if(!object?.isAircraft?.()||object.zone!==ZoneType.Air||!object.isSpawned||object.isDestroyed||object.isCrashing||
        !object.rules?.landable||object.spawnLinkTrait?.getParent?.()||!object.moveTrait?.isIdle?.()||
        object.unitOrderTrait?.getTasks?.().length!==0||!pad?.helipadTrait||pad.owner!==object.owner||
        !pad.isSpawned||pad.isDestroyed||!pad.dockTrait?.isValidUnitForDock(object)||!pad.dockTrait.isDocked(object)||
        !pad.dockTrait.getAllDockTiles().includes(tile)||tile?.rampType!==0||tile?.onBridgeLandType||
        object.position.worldPosition.y<=Coords.tileHeightToWorld(tile.z)||
        object.position.getAbsoluteElevationWorld?.()!==object.position.worldPosition.y||
        !Number.isSafeInteger(pad.id)||pad.id<0)return undefined;
    const slot=pad.dockTrait.captureState().docked.indexOf(object.id);
    if(slot<0)return undefined;
    const expected=airportLandingOffset(pad,slot,tile),actual=object.position.getTileOffset?.();
    if(!expected||!actual||actual.x!==expected[0]||actual.y!==expected[1])return undefined;
    return {version:1,padId:pad.id};
}

function captureObject(object: any, game: any, spawned: boolean): WorldObjectState {
    const id = assertSafeId(object?.id, "object id");
    const type = assertSafeId(object?.type, `object ${id} type`);
    const name = assertString(object?.name, `object ${id} name`);
    const owner = playerIndex(object?.owner);
    const objectTraits = object?.traits?.getAll?.() ?? [];
    const attachedTraits = objectTraits
        .filter((trait: any) => getRuntimeAttachKey(trait) !== undefined)
        .map((trait: any): WorldAttachedTraitState => {
            const captured = captureTraitState(trait);
            if (!captured) {
                throw new Error(`Runtime-attached trait on object ${id} is not snapshot-capable`);
            }
            const context = typeof trait.captureContext === "function" ? trait.captureContext() : {};
            return { key: getRuntimeAttachKey(trait)!, context, state: captured.state };
        });
    const record: WorldObjectState = {
        id,
        type,
        name,
        ownerIndex: owner,
        spawned,
        core: captureObjectCore(object,game),
        traits: objectTraits
            .filter((trait: any) => getRuntimeAttachKey(trait) === undefined)
            .map(captureTraitState)
            .filter((entry: WorldTraitState | undefined): entry is WorldTraitState => !!entry),
        ...(attachedTraits.length ? { attachedTraits } : {}),
    };
    const paidAircraft=object?.traits?.find?.(DockableTrait)?.getOrdinaryPaidAircraftRepairOrigin?.();
    if(paidAircraft)record.core[ORDINARY_PAID_AIRCRAFT_ORIGIN_KEY]=paidAircraft;
    const crateOrigin = game?.crateGeneratorTrait?.getGeneratedOrigin?.(object);
    if (crateOrigin) record.core.generatedCrateOrigin = { ...crateOrigin };
    const landing=spawned?captureAirportLandingDescent(object):undefined;
    if(landing) record.core.airportLandingDescent=landing;
    const depotClock=spawned?object.unitRepairTrait?.captureOrdinaryPaidDepotRepairCheckpoint?.(object,game):undefined;
    if(depotClock) record.core[ORDINARY_PAID_DEPOT_REPAIR_KEY]=depotClock;
    if (spawned && object?.position) {
        const tile = object.position.tile;
        if (!tile || !Number.isSafeInteger(tile.rx) || !Number.isSafeInteger(tile.ry)) {
            throw new Error(`Invalid world state object ${id} position`);
        }
        const offset = object.position.getTileOffset?.();
        if (offset !== undefined && (!isFiniteNumber(offset?.x) || !isFiniteNumber(offset?.y))) {
            throw new Error(`Invalid world state object ${id} position offset`);
        }
        record.position = {
            rx: tile.rx,
            ry: tile.ry,
            subCell: Number.isSafeInteger(object.position.subCell) ? object.position.subCell : 0,
            ...(Number.isSafeInteger(object.position.desiredSubCell) ? { desiredSubCell: object.position.desiredSubCell } : {}),
            ...(offset !== undefined ? { tileOffset: [offset.x, offset.y] as [number, number] } : {}),
            tileElevation: isFiniteNumber(object.position.tileElevation) ? object.position.tileElevation : 0,
            worldY: isFiniteNumber(object.position.worldPosition?.y) ? object.position.worldPosition.y : 0,
        };
    }
    if (!spawned && object?.limboData) {
        record.limbo = {
            selected: object.limboData.selected === true,
            ...(Number.isSafeInteger(object.limboData.controlGroup)
                ? { controlGroup: object.limboData.controlGroup }
                : {}),
            inTransport: object.limboData.inTransport === true,
            ...(object.limboData.tunnelType!==undefined?{tunnelType:object.limboData.tunnelType}:{}),
        };
    }
    return record;
}

function capturePlayer(player: any, index: number): WorldPlayerState {
    if (player?.playerListIndex !== index) {
        throw new Error(`Cannot capture world state: player slot ${index} is not canonical`);
    }
    const unitsBuilt: Record<string, number> = {};
    const unitsKilled: Record<string, number> = {};
    const unitsLost: Record<string, number> = {};
    for (const type of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]) {
        const built = player.getUnitsBuilt?.(type);
        const killed = player.getUnitsKilled?.(type);
        const lost = player.getUnitsLost?.(type);
        if (typeof built === "number") unitsBuilt[String(type)] = built;
        if (typeof killed === "number") unitsKilled[String(type)] = killed;
        if (typeof lost === "number") unitsLost[String(type)] = lost;
    }
    return {
        index,
        credits: player.credits,
        score: player.score,
        cratesPickedUp: player.cratesPickedUp ?? 0,
        buildingsCaptured: player.buildingsCaptured ?? 0,
        defeated: player.defeated === true,
        resigned: player.resigned === true,
        dropped: player.dropped === true,
        aresFirestormActive: player.aresFirestormActive === true,
        aresFirestormSuperWeaponActive: player.aresFirestormSuperWeaponActive === true,
        aresFirestormTriggerActive: player.aresFirestormTriggerActive === true,
        productionEnabled: player.productionEnabled !== false,
        aiTriggersEnabled: player.aiTriggersEnabled !== false,
        cheerCooldownTicks: Number.isSafeInteger(player.cheerCooldownTicks) ? player.cheerCooldownTicks : 0,
        ...(typeof player.captureBuildLimitState === "function"
            ? { buildLimitState: player.captureBuildLimitState() }
            : {}),
        unitsBuilt,
        unitsKilled,
        unitsLost,
        traits: (player?.traits?.getAll?.() ?? [])
            .map(captureTraitState)
            .filter((entry: WorldTraitState | undefined): entry is WorldTraitState => !!entry),
    };
}

function captureSelection(selection: any, resolveId: (object: any) => number): WorldSelectionState | undefined {
    if (!selection) {
        return undefined;
    }
    const selected = (selection.getSelectedUnits?.() ?? [])
        .map(resolveId)
        .filter((id: number) => Number.isSafeInteger(id))
        .sort((a, b) => a - b);
    const groups: [number, number[]][] = [];
    for (let group = 1; group <= 10; group++) {
        const units = selection.getGroupUnits?.(group) ?? [];
        const ids = units.map(resolveId).filter((id: number) => Number.isSafeInteger(id)).sort((a, b) => a - b);
        if (ids.length) {
            groups.push([group, ids]);
        }
    }
    return { selected, groups };
}

// Several world systems are restored separately via ExtensionStateSnapshot.
// Opt in tested codecs by identity; enumerating all world traits here would
// also enable unrelated, potentially overlapping serializers.
function captureWorldTraits(game: any): WorldTraitOwnerState[] {
    const shroud = captureTraitState(game?.mapShroudTrait);
    return shroud ? [shroud] : [];
}

function parseObjectState(value: unknown, label: string): WorldObjectState {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
        throw new Error(`Invalid world state ${label}`);
    }
    const candidate = value as WorldObjectState;
    assertSafeId(candidate.id, `${label} id`);
    assertSafeId(candidate.type, `${label} type`);
    assertString(candidate.name, `${label} name`);
    if (candidate.ownerIndex !== null && !Number.isSafeInteger(candidate.ownerIndex)) {
        throw new Error(`Invalid world state ${label} owner`);
    }
    if (typeof candidate.spawned !== "boolean" || !candidate.core || !Array.isArray(candidate.traits)) {
        throw new Error(`Invalid world state ${label}`);
    }
    if (candidate.core.npatchGarrisonFiringPending !== undefined &&
        (candidate.type !== ObjectType.Projectile || candidate.core.npatchGarrisonFiringPending !== true))
        throw Error("Invalid world state: active garrison firing marker");
    const originalCountry = candidate.core.initialFactoryOwnerId;
    if (originalCountry !== undefined && (candidate.type !== ObjectType.Building ||
        (originalCountry !== null && (typeof originalCountry !== "string" || !originalCountry.length)))) {
        throw new Error(`Invalid world state ${label} initial building country`);
    }
    const originalHouse = candidate.core.initialReturnOwnerIndex;
    if (originalHouse !== undefined && (candidate.type !== ObjectType.Building ||
        (originalHouse !== null && (!Number.isSafeInteger(originalHouse) || (originalHouse as number) < 0)))) {
        throw new Error(`Invalid world state ${label} initial return house`);
    }
    if (candidate.position) {
        const position = candidate.position;
        if (!Number.isSafeInteger(position.rx) || !Number.isSafeInteger(position.ry) ||
            !Number.isSafeInteger(position.subCell) || !isFiniteNumber(position.tileElevation) ||
            !isFiniteNumber(position.worldY) ||
            (position.desiredSubCell !== undefined && (!Number.isInteger(position.desiredSubCell) || position.desiredSubCell < 0 || position.desiredSubCell > 4)) ||
            (position.tileOffset !== undefined && (!Array.isArray(position.tileOffset) || position.tileOffset.length !== 2 ||
                !isFiniteNumber(position.tileOffset[0]) || !isFiniteNumber(position.tileOffset[1])))) {
            throw new Error(`Invalid world state ${label} position`);
        }
    }
    if (candidate.limbo && (typeof candidate.limbo.selected !== "boolean" ||
        typeof candidate.limbo.inTransport !== "boolean")) {
        throw new Error(`Invalid world state ${label} limbo data`);
    }
    if(candidate.limbo?.tunnelType!==undefined&&(candidate.spawned||!candidate.limbo.inTransport||
        typeof candidate.limbo.tunnelType!=="string"||!candidate.limbo.tunnelType.trim()||
        candidate.limbo.tunnelType!==candidate.limbo.tunnelType.trim().toLocaleLowerCase("en-US")||
        candidate.limbo.tunnelType==="none"||candidate.limbo.tunnelType==="<none>")){
        throw new Error(`Invalid world state ${label} tunnel limbo marker`);
    }
    if (candidate.attachedTraits !== undefined) {
        if (!Array.isArray(candidate.attachedTraits)) {
            throw new Error(`Invalid world state ${label} attached traits`);
        }
        const keys = new Set<string>();
        for (const entry of candidate.attachedTraits) {
            if (!entry || typeof entry.key !== "string" || entry.key.length === 0 ||
                !("context" in entry) || !("state" in entry)) {
                throw new Error(`Invalid world state ${label} attached trait entry`);
            }
            if (keys.has(entry.key)) {
                throw new Error(`Invalid world state ${label}: duplicate attached trait ${entry.key}`);
            }
            keys.add(entry.key);
        }
    }
    return candidate;
}

/** Existing explicit ordinary holders of in-transport limbo objects.
 * A queued boarding request is a conflicting reference to a tunnel occupant,
 * but is not evidence of actual containment. */
function otherContainerReferences(trait:WorldTraitState,includeLoadQueue=false):number[]{
    const state=trait.state as {heldUnitIds?:number[];loadQueueUnitIds?:number[];occupantObjectIds?:number[];cargoId?:number|null};
    const refs=trait.key==="TransportTrait"?
        [state?.heldUnitIds,...(includeLoadQueue?[state?.loadQueueUnitIds]:[])]:
        trait.key==="GarrisonTrait"?[state?.occupantObjectIds]:
        trait.key==="ares-carryall-hold"&&Number.isSafeInteger(state?.cargoId)?[[state.cargoId as number]]:[];
    return refs.flatMap(list=>Array.isArray(list)?list:[]);
}

function parseWorldState(value: unknown): WorldStateSnapshot {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
        throw new Error("Invalid world state: expected an object");
    }
    const candidate = value as WorldStateSnapshot;
    if (candidate.version !== WORLD_STATE_SNAPSHOT_VERSION) {
        throw new Error(`Unsupported world state version: ${String((value as any).version)}`);
    }
    if (!Number.isSafeInteger(candidate.tick) || candidate.tick < 0 ||
        !Number.isSafeInteger(candidate.nextObjectId) || candidate.nextObjectId < 0 ||
        !Number.isSafeInteger(candidate.status) || !isFiniteNumber(candidate.currentTime) ||
        !candidate.prng || !Array.isArray(candidate.players) || !Array.isArray(candidate.objects) ||
        !Array.isArray(candidate.limboObjects) || !Array.isArray(candidate.alliances) ||
        typeof candidate.alliancesFixed !== "boolean" || !Array.isArray(candidate.traits)) {
        throw new Error("Invalid world state: malformed collections");
    }
    const ids = new Set<number>();
    for (const object of [...candidate.objects, ...candidate.limboObjects]) {
        const parsed = parseObjectState(object, "object");
        if (ids.has(parsed.id)) {
            throw new Error(`Invalid world state: duplicate object ${parsed.id}`);
        }
        ids.add(parsed.id);
    }
    // The incoming boolean/generic-trait representation is not authority for
    // our canonical immutable generator origin. Reject it even if its old
    // companion registry was omitted; never downgrade a marked row to static.
    if ([...candidate.objects, ...candidate.limboObjects].some(o => o.core.generatedCrate !== undefined))
        throw Error("Invalid generated crate checkpoint: obsolete boolean provenance");
    validateGeneratedCrates(candidate);
    const seenPlayerIndexes = new Set<number>();
    for (const player of candidate.players) {
        if (!player || !Number.isSafeInteger(player.index) || player.index < 0 ||
            !Number.isSafeInteger(player.credits) || player.credits < 0 ||
            (player.cratesPickedUp !== undefined && (!Number.isSafeInteger(player.cratesPickedUp) || player.cratesPickedUp < 0)) ||
            (player.buildingsCaptured !== undefined && (!Number.isSafeInteger(player.buildingsCaptured) || player.buildingsCaptured < 0)) ||
            !Number.isSafeInteger(player.score) || !Number.isSafeInteger(player.cheerCooldownTicks) ||
            !Array.isArray(player.traits)) {
            throw new Error("Invalid world state: player entry");
        }
        if (seenPlayerIndexes.has(player.index)) {
            throw new Error(`Invalid world state: duplicate player slot ${player.index}`);
        }
        seenPlayerIndexes.add(player.index);
    }
    // A present canonical registry, even empty, retains the actual per-player
    // pickup counters. Truly old unmarked/no-registry snapshots may omit them.
    if (candidate.generatedCrates !== undefined && candidate.players.some(p => p.cratesPickedUp === undefined))
        throw Error("Invalid generated crate checkpoint: missing pickup counters");
    // Tunnel occupants are owned limbo objects; their only containment roster
    // is the corresponding house/type queue. Validate the two representations
    // before any restore mutations, without affecting ordinary transport state.
    if(candidate.objects.some(o=>o.limbo?.tunnelType!==undefined))throw Error("Invalid world state: tunnel occupant outside limbo collection");
    const tunnelObjects=new Map(candidate.limboObjects.filter(o=>o.limbo?.tunnelType!==undefined).map(o=>[o.id,o]));
    const tunnelIds=new Set<number>();
    for(const player of candidate.players){
        const entries=player.traits.filter(t=>t?.key==="ares-tunnel-networks");
        if(entries.length>1)throw Error("Invalid world state: duplicate tunnel roster");
        if(!entries.length)continue;
        const roster=entries[0].state as {version?:number;networks?:{name:string;passengers:number[]}[]};
        if(roster?.version!==1||!Array.isArray(roster.networks))throw Error("Invalid world state: tunnel roster");
        const names=new Set<string>();
        for(const network of roster.networks){
            if(!network||typeof network.name!=="string"||names.has(network.name)||!Array.isArray(network.passengers)||!network.passengers.length)
                throw Error("Invalid world state: tunnel network roster");
            names.add(network.name);
            for(const id of network.passengers){
                const occupant=tunnelObjects.get(id);
                if(!occupant||occupant.ownerIndex!==player.index||occupant.limbo?.tunnelType!==network.name||tunnelIds.has(id))
                    throw Error("Invalid world state: tunnel occupant roster mismatch");
                tunnelIds.add(id);
            }
        }
    }
    if(tunnelIds.size!==tunnelObjects.size)throw Error("Invalid world state: missing tunnel occupant roster");
    if(tunnelIds.size){
        for(const obj of [...candidate.objects,...candidate.limboObjects]){
            for(const trait of obj.traits){
                if(otherContainerReferences(trait,true).some(id=>tunnelIds.has(id)))
                    throw Error("Invalid world state: tunnel occupant also held by another container");
            }
        }
    }
    for (const object of [...candidate.objects, ...candidate.limboObjects]) {
        const originalHouse = object.core.initialReturnOwnerIndex;
        if (typeof originalHouse === "number" && !seenPlayerIndexes.has(originalHouse)) {
            throw new Error("Invalid world state: initial return house is unresolved");
        }
    }
    if (candidate.teamState !== undefined) {
        const teamState = candidate.teamState as { version?: unknown; teams?: unknown };
        if (teamState.version !== 1 || !Array.isArray(teamState.teams)) {
            throw new Error("Invalid world state: team state");
        }
    }
    if(candidate.phobosCampaignRedeploy!==undefined)parseCampaignRedeploySnapshot(candidate.phobosCampaignRedeploy);
    if (candidate.secretLabState !== undefined) {
        const secretLabState = candidate.secretLabState as { version?: unknown };
        if (secretLabState.version !== 1) {
            throw new Error("Invalid world state: secret lab state");
        }
    }
    return candidate;
}

function restorePlayer(
    player: any,
    state: WorldPlayerState,
    options: WorldStateRestoreOptions,
    context?: unknown,
): void {
    const strict = options.strict === true;
    if (strict && player.playerListIndex !== state.index) {
        throw new Error(`Cannot restore world state: player slot ${state.index} identity changed`);
    }
    player.credits = state.credits;
    player.score = state.score;
    if (state.cratesPickedUp !== undefined) player.cratesPickedUp = state.cratesPickedUp;
    player.buildingsCaptured = state.buildingsCaptured ?? 0;
    player.defeated = state.defeated;
    player.resigned = state.resigned;
    player.dropped = state.dropped;
    player.aresFirestormSuperWeaponActive = state.aresFirestormSuperWeaponActive ?? state.aresFirestormActive;
    player.aresFirestormTriggerActive = state.aresFirestormTriggerActive === true;
    player.aresFirestormActive = player.aresFirestormSuperWeaponActive || player.aresFirestormTriggerActive;
    player.productionEnabled = state.productionEnabled;
    player.aiTriggersEnabled = state.aiTriggersEnabled;
    player.cheerCooldownTicks = state.cheerCooldownTicks;
    if (state.buildLimitState !== undefined && typeof player.restoreBuildLimitState === "function") {
        if (strict) player.validateBuildLimitState(state.buildLimitState);
        player.restoreBuildLimitState(state.buildLimitState);
    }
    for (let type = 0; type <= 9; type++) {
        player.restoreUnitsBuiltState?.(type, 0);
        player.restoreUnitsKilledState?.(type, 0);
        player.restoreUnitsLostState?.(type, 0);
    }
    for (const [key, value] of Object.entries(state.unitsBuilt)) {
        player.restoreUnitsBuiltState?.(Number(key), value);
    }
    for (const [key, value] of Object.entries(state.unitsKilled)) {
        player.restoreUnitsKilledState?.(Number(key), value);
    }
    for (const [key, value] of Object.entries(state.unitsLost)) {
        player.restoreUnitsLostState?.(Number(key), value);
    }
    const used = new Set<any>();
    for (const entry of state.traits) {
        const trait = findTrait(player, entry.key, used);
        if (!trait) {
            if (options.strict) throw new Error(`Cannot restore player trait ${entry.key}`);
            continue;
        }
        used.add(trait);
        const method = typeof trait.restoreState === "function"
            ? "restoreState"
            : typeof trait.deserialize === "function"
                ? "deserialize"
                : undefined;
        if (!method) {
            if (options.strict) throw new Error(`Cannot restore player trait ${entry.key}`);
            continue;
        }
        trait[method](entry.state, context);
    }
}

function findTrait(object: any, key: string, used: Set<any>): any {
    const traits = object?.traits?.getAll?.() ?? [];
    return traits.find((trait: any) => !used.has(trait) && objectKey(trait) === key);
}

function restoreObjectCore(object: any, state: WorldObjectState, provenSuppression:ReadonlySet<number>): void {
    const core = state.core;
    object.isCrashing = core.isCrashing === true;
    object.isDestroyed = core.isDestroyed === true;
    object.isDisposed = core.isDisposed === true;
    object.deathType = core.deathType;
    for (const field of [
        "direction",
        "zone",
        "onBridge",
        "isFiring",
        "isPanicked",
        "guardMode",
        "purchaseValue",
        "infDeathType",
        "spinVelocity",
        "turretNo",
        "isSinker",
        "pitch",
        "yaw",
        "roll",
        "overlayId",
        "value",
        "radarInvisible",
    ]) {
        if (Object.prototype.hasOwnProperty.call(core, field)) {
            object[field] = core[field];
        }
    }
    if (core.stance !== undefined && object.isInfantry?.()) {
        object.stance = provenSuppression.has(state.id)
            ? (core[ORDINARY_SUPPRESSION_STANCE_KEY] as OrdinarySuppressionStance).underlying
            : core.stance;
    }
    if (core.healthHitPoints !== undefined && object.healthTrait?.setHitPoints) {
        object.healthTrait.setHitPoints(core.healthHitPoints);
    }
    if (core.aresWaveState !== undefined && typeof object.restoreAresWaveState === "function") {
        object.restoreAresWaveState(core.aresWaveState);
    }
    if (core.veteranState !== undefined && object.veteranTrait?.restoreState) {
        object.veteranTrait.restoreState(core.veteranState);
    }
    if (core.ammoState !== undefined && object.ammoTrait?.restoreState) {
        object.ammoTrait.restoreState(core.ammoState);
    }
    if (core.poweredOn !== undefined && object.poweredTrait?.setTurnedOn) {
        object.poweredTrait.setTurnedOn(core.poweredOn === true);
    }
}

function restoreObjectTraits(object: any, states: WorldTraitState[], strict: boolean, context?: unknown): void {
    const used = new Set<any>();
    // Queued attacks bind to actual equipped weapon instances. Armed/Gattling
    // restore may replace them; resolve the task queue after its dependencies.
    const orderKey=object.unitOrderTrait ? objectKey(object.unitOrderTrait) : undefined;
    const ordered=orderKey && states.some(entry=>entry.key===orderKey && (entry.state as any)?.tasks?.length)
        ? [...states.filter(entry=>entry.key!==orderKey),...states.filter(entry=>entry.key===orderKey)] : states;
    for (const entry of ordered) {
        const trait = findTrait(object, entry.key, used);
        if (!trait) {
            if (strict) {
                throw new Error(`Cannot restore world state: object ${object.id} trait ${entry.key} is unresolved`);
            }
            continue;
        }
        used.add(trait);
        const method = typeof trait.restoreState === "function"
            ? "restoreState"
            : typeof trait.deserialize === "function"
                ? "deserialize"
                : undefined;
        if (!method) {
            if (strict) {
                throw new Error(`Cannot restore world state: object ${object.id} trait ${entry.key} is not restorable`);
            }
            continue;
        }
        trait[method](entry.state, context);
    }
}

function resolveTile(game: any, state: WorldObjectState): any {
    if (!state.position) {
        return undefined;
    }
    return game?.map?.tiles?.getByMapCoords?.(state.position.rx, state.position.ry);
}

function setObjectPosition(object: any, state: WorldObjectState, tile: any): void {
    if (!state.position || !tile) {
        return;
    }
    const position = object.position;
    // Tile, sub-cell and tile elevation are the authoritative inputs: the
    // world Y is derived from them (including ramp interpolation), so
    // restoring an absolute elevation instead would discard the ramp and
    // bridge contribution and silently move the object.
    const sameCell = position.tile === tile && position.subCell === state.position.subCell;
    position.tile = tile;
    if (state.position.tileOffset !== undefined) {
        // SubCell 0 is ambiguous: a building can have (0,0) plus its
        // foundation center, a vehicle can have (128,128), and a moving unit
        // may be between nominal subcells. Do not add the center twice.
        if (typeof position.setTileOffset !== "function") throw new Error("Cannot restore exact world position offset");
        position.setTileOffset(new Vector2(...state.position.tileOffset));
    } else if (!sameCell && !object.isBuilding?.()) {
        // Old saves lacked a continuous offset. Keep a matching replayed one
        // or reconstruct the recorded coarse unit cell when necessary.
        position.subCell = state.position.subCell;
    }
    if (state.position.desiredSubCell !== undefined) position.desiredSubCell = state.position.desiredSubCell;
    if (state.core.airportLandingDescent !== undefined) {
        // Preflight proves this is a flat assigned-pad air descent, with
        // compatible exact saved Y and tile elevation. Inverting the rounded
        // tile elevation would lose bits of the absolute flight coordinate.
        position.setAbsoluteElevationWorld(state.position.worldY);
    } else {
        position.tileElevation = state.position.tileElevation;
    }
}

function restoreObjectMembership(object: any, state: WorldObjectState, game: any, options: WorldStateRestoreOptions): void {
    const tile = resolveTile(game, state);
    if (state.spawned) {
        if (!tile) {
            throw new Error(`Cannot restore world state: object ${object.id} tile is unresolved`);
        }
        if (object.limboData) {
            options.unspawnObject?.(object);
            object.limboData = undefined;
        }
        if (!object.isSpawned) {
            options.spawnObject?.(object, tile);
        }
        else if (object.position.tile !== tile) {
            const oldTile = object.position.tile;
            if (oldTile && !object.isProjectile?.() && !object.isDebris?.()) {
                game.map.tileOccupation.unoccupyTileRange(oldTile, object);
            }
            setObjectPosition(object, state, tile);
            if (!object.isProjectile?.() && !object.isDebris?.()) {
                game.map.tileOccupation.occupyTileRange(tile, object);
            }
            game.map.technosByTile?.updateObject?.(object);
        }
        else {
            setObjectPosition(object, state, tile);
        }
        object.limboData = undefined;
    }
    else {
        if (object.isSpawned) {
            options.unspawnObject?.(object);
        }
        object.limboData = state.limbo ?? { selected: false, inTransport: false };
    }
}

export function captureWorldState(game: any): WorldStateSnapshot {
    assertNoActiveOrdinaryHospitalSnapshot(game);
    assertNoActiveStockCampaignTeamSnapshot(game);
    const players = (game?.playerList?.getAll?.() ?? []).map((player: any, index: number) => capturePlayer(player, index));
    const objects = (game?.world?.getAllObjects?.() ?? []).map((object: any) => captureObject(object, game, true));
    const limboById = new Map<number, any>();
    for (const player of game?.playerList?.getAll?.() ?? []) {
        for (const object of player.getOwnedObjects?.(true) ?? []) {
            if (object?.limboData) {
                limboById.set(object.id, object);
            }
        }
    }
    const limboObjects = [...limboById.values()]
        .filter((object: any) => !game?.world?.hasObjectId?.(object.id))
        .map((object: any) => captureObject(object, game, false))
        .sort((a, b) => a.id - b.id);
    const resolveId = (object: any): number => object?.id;
    const selection = captureSelection(game?.unitSelection, resolveId);
    const allianceState = game?.alliances?.captureState?.();
    const alliances = (allianceState?.alliances ?? []).map((entry: any) => ({
        first: entry.first,
        second: entry.second,
        status: entry.status,
    }));
    return {
        version: WORLD_STATE_SNAPSHOT_VERSION,
        tick: game.currentTick,
        currentTime: game.currentTime,
        nextObjectId: game.nextObjectId.value,
        status: game.status,
        prng: game.prng.captureState(),
        players,
        objects: objects.sort((a, b) => a.id - b.id),
        limboObjects,
        alliances,
        alliancesFixed: allianceState?.fixed === true,
        ...(selection ? { selection } : {}),
        ...(game?.teamRuntime?.captureState ? { teamState: game.teamRuntime.captureState() } : {}),
        ...(game?.aresSecretLabService?.captureState
            ? { secretLabState: game.aresSecretLabService.captureState() }
            : {}),
        ...(game?.crateGeneratorTrait?.captureState ? { generatedCrates: game.crateGeneratorTrait.captureState() } : {}),
        ...(game.phobosCampaignRedeploy ? {phobosCampaignRedeploy:game.phobosCampaignRedeploy.snapshot()} : {}),
        traits: captureWorldTraits(game),
    };
}

export function validateWorldState(state: unknown): WorldStateSnapshot {
    return parseWorldState(state);
}

/** Loaded rules are needed for semantic tunnel roster validation. Do this
 * before restoring ownership, object cores, or credits: a coherent malformed
 * name/marker pair must not pass structural parse then fail after mutation. */
function preflightTunnelRestore(parsed:WorldStateSnapshot,game:any,players:{player:any;entry:WorldPlayerState}[],strict:boolean):void{
    // A corrupt file may erase both the independent marker and its roster
    // entry. The replay has already reconstructed the real held unit. Only
    // check an actually registered live occupant with matching identity and
    // owner, not every unrelated limbo object. A legitimate displaced
    // snapshot may have released that unit or put it in an explicit ordinary
    // hold; a boarding queue alone does not account for in-transport limbo.
    if(strict){
        const unmarked=new Map(parsed.limboObjects.filter(o=>!o.spawned&&o.limbo?.inTransport===true&&o.limbo.tunnelType===undefined).map(o=>[o.id,o]));
        if(unmarked.size){
            const knownHeld=new Set([...parsed.objects,...parsed.limboObjects].flatMap(o=>o.traits.flatMap(t=>otherContainerReferences(t))));
            for(const {player,entry} of players){
                const network=player.aresTunnelNetworksTrait;
                if(!network)continue;
                for(const unit of player.getOwnedObjects?.(true)??[]){
                    const state=unmarked.get(unit.id);
                    if(state&&state.ownerIndex===entry.index&&state.type===unit.type&&state.name===unit.name&&
                        network.isRegisteredOccupant(unit)&&!knownHeld.has(unit.id)){
                        throw Error("Cannot restore Ares tunnel occupant: missing marker and roster "+unit.id);
                    }
                }
            }
        }
    }
    const active=players.flatMap(({player,entry})=>{
        const state=entry.traits.find(t=>t.key==="ares-tunnel-networks")?.state as {networks?:{name:string;passengers:number[]}[]}|undefined;
        return state?.networks?.length?[{player,entry,networks:state.networks}]:[];
    });
    if(!active.length)return;
    const limboById=new Map(parsed.limboObjects.map(o=>[o.id,o]));
    const entranceTypes=new Map<number,Set<string>>();
    const activeOwners=new Set(active.map(v=>v.entry.index));
    for(const object of parsed.objects){
        if(object.type!==ObjectType.Building||!object.spawned||object.core.isDestroyed===true||object.core.isDisposed===true||
            object.ownerIndex===null||!activeOwners.has(object.ownerIndex))continue;
        let rules:any;
        try{rules=game.rules?.getObject?.(object.name,ObjectType.Building);}catch{continue;}
        const type=resolveAresTunnelType(rules,game.rules);
        if(!type)continue;
        const types=entranceTypes.get(object.ownerIndex)??new Set<string>();
        types.add(type.name);entranceTypes.set(object.ownerIndex,types);
    }
    for(const {player,entry,networks} of active){
        if(!player.aresTunnelNetworksTrait)throw Error("Cannot restore Ares tunnel roster for unresolved player registry");
        for(const roster of networks){
            const type=game.rules?.aresTunnelTypes?.get(roster.name);
            if(!type||roster.passengers.length>type.passengers||!entranceTypes.get(entry.index)?.has(roster.name))
                throw Error("Cannot restore Ares tunnel roster: undeclared, overfull or missing entrance "+roster.name);
            for(const id of roster.passengers){
                const object=limboById.get(id);
                if(!object||object.spawned||object.ownerIndex!==entry.index||object.limbo?.tunnelType!==roster.name||
                    object.core.isDestroyed===true||object.core.isDisposed===true||(object.type!==ObjectType.Infantry&&object.type!==ObjectType.Vehicle))
                    throw Error("Cannot restore invalid Ares tunnel occupant "+id);
                let rules:any;
                try{rules=game.rules?.getObject?.(object.name,object.type);}catch{}
                const size=Number(rules?.size);
                if(!Number.isFinite(size)||size<=0||size>type.maxSize)
                    throw Error("Cannot restore oversize or unresolved Ares tunnel occupant "+id);
            }
        }
    }
}

/** Narrow pre-mutation validation for ordinary, settled, dynamically armed
 * garrisons. Every supported weapon is derived from independent saved
 * membership/rank and the actual loaded object rules. No other weapon codec
 * or active garrison attack/projectile task is introduced here. */
function prepareOccupiedGarrisonWeapons(parsed:WorldStateSnapshot,resolveObject:(id:number)=>any,strict:boolean):Map<number,PreparedOccupiedGarrisonWeapon>{
    const prepared=new Map<number,PreparedOccupiedGarrisonWeapon>();
    if(!strict)return prepared;
    const limbo=new Map(parsed.limboObjects.map(o=>[o.id,o]));
    for(const saved of parsed.objects){
        if(saved.type!==ObjectType.Building)continue;
        const host=resolveObject(saved.id);
        if(!isOrdinaryGarrisonWeaponHost(host))continue;
        // Use the same actual trait identity as captureObject/restoreObjectTraits.
        // Browser bundlers can rename a class (e.g. AttackTrait2); a literal
        // constructor spelling is not the persisted key of that build.
        const matching=(trait:any)=>trait?saved.traits.filter(t=>t.key===objectKey(trait)):[];
        const garrisons=matching(host.garrisonTrait),
            armed=matching(host.armedTrait),
            attacks=matching(host.attackTrait),
            orders=matching(host.unitOrderTrait);
        const garrison=garrisons[0]?.state as any;
        const hinted=!!host.garrisonTrait.getOccupantWeaponSource?.()||armed.some(t=>
            Array.isArray((t.state as any)?.weapons)&&(t.state as any).weapons.some(Boolean));
        if(!Array.isArray(garrison?.occupantObjectIds)){
            if(hinted)throw Error("Invalid occupied garrison checkpoint roster");
            continue;
        }
        const ids=garrison.occupantObjectIds as number[];
        const descriptors=ids.map(id=>{
            const unit=resolveObject(id),record=limbo.get(id);
            return {id,unit,record,rules:unit?.rules,veteranLevel:(record?.core.veteranState as any)?.level??VeteranLevel.None};
        });
        // Unrelated unarmed garrisons retain their prior restore route.
        const expected=selectGarrisonOccupyWeapon(descriptors.filter(d=>!!d.rules));
        if(!hinted&&!expected)continue;
        if(garrisons.length!==1||garrison.version!==1||
            typeof garrison.temporaryOccupation!=="boolean"||
            (garrison.temporaryOccupation&&!Number.isSafeInteger(garrison.trueOwnerPlayerIndex))||
            (garrison.trueOwnerPlayerIndex!==undefined&&!parsed.players.some(p=>p.index===garrison.trueOwnerPlayerIndex))||
            ids.length>host.rules.maxNumberOccupants||new Set(ids).size!==ids.length)
            throw Error("Invalid occupied garrison checkpoint roster");
        for(const d of descriptors){
            const record=d.record,unit=d.unit;
            const occupantTrait=unit?.aresGarrisonOccupantTrait;
            const membership=occupantTrait?record?.traits.filter(t=>t.key===objectKey(occupantTrait))??[]:[];
            const member=membership[0]?.state as any,rank=record?.core.veteranState as any;
            if(!Number.isSafeInteger(d.id)||!record||!unit||unit.id!==d.id||unit.name!==record.name||
                unit.type!==ObjectType.Infantry||record.type!==ObjectType.Infantry||record.spawned||
                record.core.isDestroyed===true||record.core.isDisposed===true||!record.limbo||record.limbo.inTransport||
                record.ownerIndex===null||playerIndex(unit.owner)!==record.ownerIndex||
                record.ownerIndex!==descriptors[0].record?.ownerIndex||
                membership.length!==1||member?.version!==1||member.buildingId!==saved.id||
                (unit.veteranTrait&&(!Number.isSafeInteger(rank?.level)||rank.level<VeteranLevel.None||rank.level>VeteranLevel.Elite||
                    !Number.isFinite(rank.xp)||rank.xp<0))||
                (!unit.veteranTrait&&record.core.veteranState!==undefined))
                throw Error("Invalid occupied garrison checkpoint member "+d.id);
        }
        if(!expected){
            // A legitimately empty or unarmed ordinary host can have the
            // retained all-null ArmedTrait from an earlier occupation.
            if(armed.length!==1||(armed[0].state as any)?.version!==1||
                (armed[0].state as any).specialWeaponIndex!==0||(armed[0].state as any).guardWeaponRangeOverride!==null||
                !Array.isArray((armed[0].state as any).weapons)||(armed[0].state as any).weapons.length!==3||
                (armed[0].state as any).weapons.some((v:any)=>v!==null))
                throw Error("Invalid occupied garrison checkpoint: missing weapon source");
            continue;
        }
        const attack=attacks[0]?.state as any,order=orders[0]?.state as any;
        if(host.id!==saved.id||host.name!==saved.name||host.type!==saved.type||playerIndex(host.owner)!==saved.ownerIndex||
            !saved.spawned||saved.core.isDestroyed===true||saved.core.isDisposed===true||
            !host.armedTrait||!host.attackTrait||armed.length!==1||attacks.length!==1||orders.length!==1||
            saved.traits.indexOf(garrisons[0])>=saved.traits.indexOf(armed[0])||
            saved.traits.indexOf(armed[0])>=saved.traits.indexOf(attacks[0]))
            throw Error("Invalid occupied garrison checkpoint host or weapon dependency");
        if(attack?.version!==1||attack.disabled!==false||attack.attackState!==0||attack.currentTargetId!==null||
            attack.preciseTarget!==undefined||attack.opportunity!==null||attack.retaliateTargetId!==null||
            !Array.isArray(attack.distributedFireHistory)||attack.distributedFireHistory.length||
            !Number.isSafeInteger(attack.passiveScanCooldownTicks)||attack.passiveScanCooldownTicks<0||
            order?.version!==2||!Array.isArray(order.orders)||order.orders.length||!Array.isArray(order.tasks)||order.tasks.length||
            order.waypointPath!==null||order.currentWaypointIndex!==null||
            parsed.objects.some(o=>o.type===ObjectType.Projectile&&resolveObject(o.id)?.fromObject===host))
            throw Error("Unsupported active occupied garrison checkpoint");
        prepared.set(saved.id,host.armedTrait.prepareOccupiedGarrisonWeapon(armed[0].state,expected));
    }
    return prepared;
}

/** Independent saved slot, rules and exact cell validation, before mutating
 * any object or player. Reject markers on unqualified phases or forged pad
 * identities, even if the actor happens to hold a legitimate dock currently. */
function preflightAirportLandingDescents(parsed:WorldStateSnapshot,resolveObject:(id:number)=>any,strict:boolean):void{
    const snapshots=[...parsed.objects,...parsed.limboObjects];
    const records=new Map(snapshots.map(o=>[o.id,o]));
    const recorded=(record:WorldObjectState,trait:any)=>trait?record.traits.filter(e=>e.key===objectKey(trait)):[];
    const docks=snapshots.flatMap(record=>{
        const host=record.type===ObjectType.Building?resolveObject(record.id):undefined;
        return host?.dockTrait ? [{record,host,states:recorded(record,host.dockTrait)}] : [];
    });
    for(const saved of snapshots){
        const marker=saved.core.airportLandingDescent as any;
        if(marker===undefined&&(saved.type!==ObjectType.Aircraft||saved.core.zone!==ZoneType.Air))continue;
        const actor=resolveObject(saved.id),pos=saved.position;
        const orders=recorded(saved,actor?.unitOrderTrait),move=recorded(saved,actor?.moveTrait);
        const stationary=orders.length===1&&Array.isArray((orders[0].state as any)?.tasks)&&
            (orders[0].state as any).tasks.length===0&&move.length===1&&(move[0].state as any)?.moveState===0&&
            Array.isArray((move[0].state as any)?.reservedPathNodes)&&(move[0].state as any).reservedPathNodes.length===0&&
            (move[0].state as any)?.currentWaypoint==null;
        const assignments=docks.flatMap(d=>{
            const slots=d.states[0]?.state as any;
            return Array.isArray(slots?.docked) && slots.docked.includes(saved.id)?[{...d,slots,slot:slots.docked.indexOf(saved.id)}]:[];
        });
        if(marker===undefined){
            // A saved positive-altitude, stopped aircraft already assigned
            // to a valid same-owner flat helipad cell needs an explicit
            // elevation authority. Do not guess the missing legacy state.
            if(strict&&actor?.airportBoundTrait&&actor.rules?.landable&&stationary&&pos&&pos.tileElevation>0&&assignments.some(d=>{
                const cell=d.host.dockTrait.getAllDockTiles()[d.slot];
                return d.host.helipadTrait&&d.record.ownerIndex===saved.ownerIndex&&cell?.rampType===0&&!cell.onBridgeLandType&&
                    cell.rx===pos.rx&&cell.ry===pos.ry&&d.host.dockTrait.isValidUnitForDock(actor);
            }))throw Error("Missing airport landing descent checkpoint marker");
            continue;
        }
        const padRecord=records.get(marker?.padId),pad=resolveObject(marker?.padId);
        const fail=()=>{throw Error("Invalid airport landing descent checkpoint");};
        if(!marker||typeof marker!=="object"||Array.isArray(marker)||Object.keys(marker).sort().join(",")!=="padId,version"||
            marker.version!==1||!Number.isSafeInteger(marker.padId)||marker.padId<0||
            !saved.spawned||saved.type!==ObjectType.Aircraft||saved.core.zone!==ZoneType.Air||
            saved.core.isDestroyed||saved.core.isDisposed||saved.core.isCrashing||!(Number(saved.core.healthHitPoints)>0)||
            !actor?.isAircraft?.()||actor.name!==saved.name||!actor.airportBoundTrait||!actor.rules?.landable||
            actor.owner?.playerListIndex!==saved.ownerIndex||actor.spawnLinkTrait?.getParent?.()||
            !actor.traits?.find(DockableTrait)||!pos||!stationary||
            !padRecord||!padRecord.spawned||padRecord.type!==ObjectType.Building||padRecord.ownerIndex!==saved.ownerIndex||
            padRecord.core.isDestroyed||padRecord.core.isDisposed||!pad?.helipadTrait||!pad.dockTrait||
            pad.owner?.playerListIndex!==saved.ownerIndex||pad.name!==padRecord.name||!pad.dockTrait.isValidUnitForDock(actor)||
            padRecord.position?.rx!==pad.tile?.rx||padRecord.position?.ry!==pad.tile?.ry||
            padRecord.position?.tileOffset?.[0]!==pad.position.getTileOffset?.().x||
            padRecord.position?.tileOffset?.[1]!==pad.position.getTileOffset?.().y)fail();
        if(assignments.length!==1||assignments[0].host!==pad||assignments[0].states.length!==1)fail();
        const {slots,slot}=assignments[0];
        if(slots?.version!==1||slots.docked.lastIndexOf(saved.id)!==slot||
            slots.docked.length!==pad.dockTrait.getAllDockTiles().length||
            !Array.isArray(slots.reserved)||slots.reserved.length!==slots.docked.length||slots.reserved[slot]!==null||
            docks.some(d=>d.states.some(e=>Array.isArray((e.state as any)?.reserved)&&(e.state as any).reserved.includes(saved.id))))fail();
        const cell=pad.dockTrait.getAllDockTiles()[slot];
        if(!cell||cell.rampType!==0||cell.onBridgeLandType||cell.rx!==pos!.rx||cell.ry!==pos!.ry||
            pos!.tileElevation<=0||pos!.worldY<=Coords.tileHeightToWorld(cell.z)||
            roundToDecimals(Coords.worldToTileHeight(pos!.worldY),14)-cell.z!==pos!.tileElevation)fail();
        const offset=airportLandingOffset(pad,slot,cell);
        if(!offset||pos!.tileOffset?.[0]!==offset[0]||pos!.tileOffset?.[1]!==offset[1])fail();
    }
}

/** The newly admitted stock absolute-cell script remains replay-proven, not
 * a new arbitrary team/movement codec. Check its exact member/order record
 * (including actual queued/current MoveTask) before any restore can mutate
 * the player or actor. Ordinary waypoint-only and other teams are unchanged. */
function preflightStockTeamCellScripts(parsed: WorldStateSnapshot, game: any,
    resolveObject: (id: number) => any, strict: boolean): void {
    const members: number[] = game.teamRuntime?.preflightStockCellScripts?.(parsed.teamState, strict) ?? [];
    if (!members.length) return;
    const rows = [...parsed.objects, ...parsed.limboObjects];
    for (const id of members) {
        const matches = rows.filter(row => row.id === id), actor = resolveObject(id);
        if (parsed.tick !== game.currentTick || !actor || matches.length !== 1 ||
            JSON.stringify(matches[0]) !== JSON.stringify(captureObject(actor, game, actor.isSpawned === true))) {
            throw new Error("Invalid stock team cell script member/order replay state " + id);
        }
    }
}

export function restoreWorldState(game: any, state: unknown, options: WorldStateRestoreOptions = {}): void {
    if(options.strict===true)assertNoActiveOrdinaryHospitalSnapshot(game);
    assertNoActiveStockCampaignTeamSnapshot(game,state);
    const strict = options.strict === true;
    const {neutralGarrison,paidInitialGather,easyNeutralGarrison}=strict?requireExclusiveOrdinaryPersistenceWitnesses(game,state):{neutralGarrison:undefined,paidInitialGather:undefined,easyNeutralGarrison:undefined};
    if(neutralGarrison||easyNeutralGarrison)assertPlayerNeutralGarrisonWire(state);
    if(paidInitialGather)assertOrdinaryPaidGatherWire(state);
    const parsed = parseWorldState(state);
    const provenSuppression=preflightOrdinarySuppressionWorld(game,parsed,()=>captureWorldState(game),strict);
    const provenAircraft=preflightOrdinaryPaidAircraftRepairWorld(game,parsed,()=>captureWorldState(game),strict);
    validatePlayerNeutralGarrisonWorld(parsed,neutralGarrison,()=>captureWorldState(game));
    validateOrdinaryPaidOreGatherWorld(parsed,paidInitialGather,()=>captureWorldState(game));
    validateEasyNeutralGarrisonWorld(parsed,easyNeutralGarrison,()=>captureWorldState(game));
    const redeploy=preflightCampaignRedeploy(game.phobosCampaignRedeploy,parsed.phobosCampaignRedeploy,strict);
    if ([...parsed.objects,...parsed.limboObjects].some(o=>o.core.npatchGarrisonFiringPending===true) ||
        game?.world?.getAllObjects?.().some((o:any)=>o.isProjectile?.() && o.npatchGarrisonFiring))
        throw Error("Cannot restore active #169 garrison projectile: fire-time state not qualified");
    const playerList = game?.playerList?.getAll?.() ?? [];
    const resolvePlayer = options.resolvePlayerByIndex ?? ((index: number) => playerList[index]);
    const resolveObject = options.resolveObjectById ?? ((id: number) => {
        try {
            const worldObject = game?.world?.getObjectById?.(id);
            if (worldObject) return worldObject;
        }
        catch {
        }
        for (const player of playerList) {
            const owned = player?.getOwnedObjects?.(true)?.find((object: any) => object?.id === id);
            if (owned) return owned;
        }
        return undefined;
    });
    for(const id of provenAircraft.objects)if(resolveObject(id)!==game.getWorld().getObjectById(id))
        throw Error("Invalid ordinary paid aircraft repair checkpoint resolver "+id);
    for(const id of provenAircraft.owners)if(resolvePlayer(id)!==game.playerList.getAll()[id])
        throw Error("Invalid ordinary paid aircraft repair owner resolver "+id);
    for(const id of provenSuppression)if(resolveObject(id)!==game.getWorld().getObjectById(id))
        throw Error("Invalid ordinary suppressed infantry stance checkpoint resolver "+id);
    preflightOrdinaryBuildingCrew(parsed,game,resolveObject,strict);
    preflightStockTeamCellScripts(parsed, game, resolveObject, strict);
    if (strict && parsed.players.length !== playerList.length) {
        throw new Error(
            `Cannot restore world state: player set is incomplete (${parsed.players.length} of ${playerList.length})`,
        );
    }
    const players = parsed.players.map((entry) => {
        const player = resolvePlayer(entry.index);
        if (!player) {
            throw new Error(`Cannot restore world state: player slot ${entry.index} is unresolved`);
        }
        if (player.playerListIndex !== entry.index) {
            throw new Error(
                `Cannot restore world state: player slot ${entry.index} identity changed to ${player.playerListIndex}`,
            );
        }
        return { player, entry };
    });
    const restoreGeneratedCrates = prepareGeneratedCrateRestore(game, parsed, obj => captureObject(obj, game, true), objectKey);
    preflightAirportLandingDescents(parsed,resolveObject,strict);
    preflightTunnelRestore(parsed,game,players,strict);
    const occupiedGarrisonWeapons=prepareOccupiedGarrisonWeapons(parsed,resolveObject,strict);
    preflightPlayerGroundBoarding(parsed,game,resolveObject,o=>captureObject(o,game,true),objectKey,strict);
    preflightPlayerGroundGarrison(parsed,game,resolveObject,o=>captureObject(o,game,true),objectKey,strict);
    preflightPlayerEngineerRepair(parsed,game,resolveObject,o=>captureObject(o,game,true),objectKey,strict);
    preflightPlayerNeutralCapture(parsed,game,resolveObject,o=>captureObject(o,game,true),objectKey,strict);
    preflightSelfHealingTimers(parsed,game,resolveObject,o=>captureObject(o,game,true),objectKey,strict);
    preflightPaidInfantryExit(parsed,game,resolveObject,o=>captureObject(o,game,true),objectKey,strict);
    preflightPaidVehicleExit(parsed,game,resolveObject,o=>captureObject(o,game,true),objectKey,strict);
    preflightOrdinaryPaidOreUnload(parsed,game,resolveObject,o=>captureObject(o,game,true),objectKey,strict);
    preflightOrdinaryPaidBuildingBuildup(parsed,game,resolveObject,(o,spawned)=>captureObject(o,game,spawned),objectKey,strict,
        ()=>captureWorldState(game));
    const restoreOrdinaryPaidDepotRepair=prepareOrdinaryPaidDepotRepairRestore(parsed,game,resolveObject,o=>captureObject(o,game,true),objectKey,strict);
    const snapshotIds = new Set(
        [...parsed.objects, ...parsed.limboObjects].map((entry) => entry.id),
    );
    for (const entry of parsed.players) {
        const player = resolvePlayer(entry.index);
        if (!player) throw new Error(`Cannot restore world state: player slot ${entry.index} is unresolved`);
        const expectedOwned = new Set<number>();
        for (const objectState of [...parsed.objects, ...parsed.limboObjects]) {
            if (objectState.ownerIndex === entry.index) expectedOwned.add(objectState.id);
        }
        for (const object of player.getOwnedObjects?.(true) ?? []) {
            if (!expectedOwned.has(object.id)) {
                if (strict) throw new Error(`Cannot restore world state: object ${object.id} ownership is unresolved`);
                player.removeOwnedObject(object);
            }
        }
    }
    const objectMap = new Map<number, any>();
    for (const object of game?.world?.getAllObjects?.() ?? []) {
        if (!snapshotIds.has(object.id)) {
            if (strict) {
                throw new Error(`Cannot restore world state: object ${object.id} is absent from the snapshot`);
            }
            options.unspawnObject?.(object);
            object.owner?.removeOwnedObject?.(object);
        }
    }
    for (const player of playerList) {
        for (const object of player.getOwnedObjects?.(true) ?? []) {
            if (!snapshotIds.has(object.id)) {
                if (strict) {
                    throw new Error(`Cannot restore world state: limbo object ${object.id} is absent from the snapshot`);
                }
                player.removeOwnedObject?.(object);
                object.dispose?.();
            }
        }
    }
    for (const objectState of [...parsed.objects, ...parsed.limboObjects]) {
        let object = resolveObject(objectState.id);
        const newlyCreated = !object;
        if (!object && options.createObject) {
            object = options.createObject(objectState.type, objectState.name);
            if (object) object.id = objectState.id;
        }
        if (!object) {
            throw new Error(`Cannot restore world state: object ${objectState.id} is unresolved`);
        }
        if (object.type !== objectState.type || object.name !== objectState.name) {
            throw new Error(`Cannot restore world state: object ${objectState.id} identity changed`);
        }
        objectMap.set(objectState.id, object);
        const owner = objectState.ownerIndex === null ? undefined : resolvePlayer(objectState.ownerIndex);
        if (objectState.ownerIndex !== null && !owner) {
            throw new Error(`Cannot restore world state: object ${objectState.id} owner is unresolved`);
        }
        if (objectState.type === ObjectType.Building) {
            if (Object.prototype.hasOwnProperty.call(objectState.core, "initialFactoryOwnerId")) {
                object.initialFactoryOwnerId = objectState.core.initialFactoryOwnerId;
            } else if (newlyCreated) {
                // Old snapshots did not store the initial country. Only a building still
                // present from scenario initialization has a trustworthy pre-capture owner.
                object.initialFactoryOwnerId = null;
            }
            if (Object.prototype.hasOwnProperty.call(objectState.core, "initialReturnOwnerIndex")) {
                object.initialReturnOwnerIndex = objectState.core.initialReturnOwnerIndex;
            } else if ((object.rules?.returnable || object.rules?.npatchReturnOnDefeat) && (newlyCreated || object.initialReturnOwnerIndex === undefined)) {
                // Do not infer a missing original house from its current country.
                // Replay-backed existing objects retain their proven origin.
                object.initialReturnOwnerIndex = null;
            }
        }
        if (owner && object.owner !== owner) {
            if (typeof game?.changeObjectOwner === "function") game.changeObjectOwner(object, owner);
            else object.owner = owner;
        }
        restoreObjectMembership(object, objectState, game, options);
        restoreObjectCore(object, objectState,provenSuppression);
    }
    const traitContext = {
        retiredShotTargets: new Map<number, { sig: string; obj: any }>(),
        checkpointNextObjectId: parsed.nextObjectId,
        game,
        gameObject: undefined as any,
        strict,
        resolveObjectById: resolveObject,
        // Ares garrison occupants serialize a building reference separately.
        // Only resolve an actual building; the trait rejects stale/mismatched IDs.
        resolveBuildingById: (id: number) => {
            const object = objectMap.get(id);
            return object?.type === ObjectType.Building ? object : undefined;
        },
        resolvePlayerByIndex: resolvePlayer,
        resolveTile: (x: number, y: number) => game?.map?.tiles?.getByMapCoords?.(x, y),
        createTarget: (object: any, tile: any) => game?.createTarget?.(object, tile),
        resolveRules: (name: string, type: number) => game?.rules?.getObject?.(name, type),
        resolvePowerup: (type: string) => (game?.rules?.powerups?.powerups ?? [])
            .find((powerup: any) => String(powerup?.type ?? "") === String(type)),
    };
    for (const { player, entry } of players) {
        restorePlayer(player, entry, options, traitContext);
    }
    for (const objectState of [...parsed.objects, ...parsed.limboObjects]) {
        const object = objectMap.get(objectState.id);
        if (object) {
            const recorded = (trait:any) => trait && objectState.traits.find(entry => entry.key === objectKey(trait))?.state;
            const objectContext = { ...traitContext, gameObject: object,
                checkpointAttack: recorded(object.attackTrait), checkpointOrders: recorded(object.unitOrderTrait),
                occupiedGarrisonWeapon:occupiedGarrisonWeapons.get(object.id) };
            restoreObjectTraits(object, objectState.traits, strict, objectContext);
            for (const entry of objectState.attachedTraits ?? []) {
                const factory = getObjectTraitFactory(entry.key);
                if (!factory) {
                    if (strict) {
                        throw new Error(
                            `Cannot restore world state: object ${object.id} attached trait ${entry.key} has no factory`,
                        );
                    }
                    continue;
                }
                const alreadyAttached = (object?.traits?.getAll?.() ?? [])
                    .some((trait: any) => getRuntimeAttachKey(trait) === entry.key);
                if (alreadyAttached) {
                    if (strict) {
                        throw new Error(
                            `Cannot restore world state: object ${object.id} already has attached trait ${entry.key}`,
                        );
                    }
                    continue;
                }
                const trait = factory(entry.context, game);
                if (!trait) {
                    if (strict) {
                        throw new Error(
                            `Cannot restore world state: object ${object.id} attached trait ${entry.key} factory failed`,
                        );
                    }
                    continue;
                }
                if (typeof game?.addObjectTrait === "function") {
                    game.addObjectTrait(object, trait);
                }
                else if (object?.traits?.add === "function") {
                    object.traits.add(trait);
                }
                if (typeof trait.restoreState === "function") {
                    trait.restoreState(entry.state, objectContext);
                }
            }
        }
    }
    for(const entry of parsed.objects){
        const marker=entry.core.airportLandingDescent as any;
        if(marker!==undefined){
            const actor=objectMap.get(entry.id),pad=objectMap.get(marker.padId);
            actor.airportBoundTrait.preferredAirport=pad;
        }
    }
    if (typeof game?.alliances?.restoreState === "function") {
        game.alliances.restoreState({
            version: 1,
            fixed: parsed.alliancesFixed,
            alliances: parsed.alliances,
        });
    }
    if (parsed.teamState !== undefined) {
        if (typeof game?.teamRuntime?.validateState !== "function" || typeof game.teamRuntime.restoreState !== "function") {
            throw new Error("Cannot restore world state: team runtime is unresolved");
        }
        game.teamRuntime.validateState(parsed.teamState);
        game.teamRuntime.restoreState(parsed.teamState, {
            strict,
            resolveObjectById: id => objectMap.get(id),
        });
    }
    if (parsed.secretLabState !== undefined) {
        const service = game?.aresSecretLabService;
        if (!service || typeof service.validateState !== "function" || typeof service.restoreState !== "function") {
            throw new Error("Cannot restore world state: secret lab runtime is unresolved");
        }
        service.validateState(parsed.secretLabState);
        service.restoreState(parsed.secretLabState, { strict });
    }
    if (parsed.selection && game?.unitSelection?.restoreState) {
        game.unitSelection.restoreState(parsed.selection, {
            resolveObjectById: id => objectMap.get(id),
            strict,
        });
    }
    if (parsed.traits.length) {
        const used = new Set<any>();
        for (const entry of parsed.traits) {
            const trait = findTrait(game, entry.key, used);
            if (!trait) {
                if (strict) throw new Error(`Cannot restore world state: world trait ${entry.key} is unresolved`);
                continue;
            }
            used.add(trait);
            const method = typeof trait.restoreState === "function"
                ? "restoreState"
                : typeof trait.deserialize === "function"
                    ? "deserialize"
                    : undefined;
            if (!method) {
                if (strict) throw new Error(`Cannot restore world state: world trait ${entry.key} is not restorable`);
                continue;
            }
            trait[method](entry.state, traitContext);
        }
    }
    restoreOrdinaryPaidDepotRepair();
    restoreGeneratedCrates?.();
    if(redeploy!==undefined)game.phobosCampaignRedeploy?.restoreEnabled(redeploy);
    game.currentTick = parsed.tick;
    game.currentTime = parsed.currentTime;
    game.status = parsed.status;
    game.nextObjectId.value = parsed.nextObjectId;
    game.prng.restoreState(parsed.prng);
}
