import { ObjectType } from "@/engine/type/ObjectType";
import { LocomotorType } from "@/game/type/LocomotorType";
import { MovementZone } from "@/game/type/MovementZone";
import { SpeedType } from "@/game/type/SpeedType";

/** The pinned single positive aggregate variant. Other native variants
 * (vector limits, AnyMatch, extra providers, conversions) are not inferred. */
export interface PhobosAggregateBuildLimitGroup {
    readonly memberNames: readonly string[];
    readonly limit: number;
}
function positiveInt(text: string): number | undefined {
    const value = Number(text);
    return /^\+?\d+$/.test(text) && Number.isInteger(value) && value > 0 && value <= 2147483647
        ? value : undefined;
}
function nativeBool(text: string): boolean | undefined {
    const first = text[0]?.toUpperCase();
    return first === "Y" || first === "T" || first === "1" ? true :
        first === "N" || first === "F" || first === "0" ? false : undefined;
}
export function readPhobosBuildLimitGroupFactor(ini: any): number | undefined {
    const raw = ini.getString("BuildLimitGroup.Factor").trim();
    return raw ? positiveInt(raw) : 1;
}
export function readPhobosAggregateBuildLimitGroup(ini: any): PhobosAggregateBuildLimitGroup | undefined {
    const list = ini.getString("BuildLimitGroup.Types").trim();
    const limit = positiveInt(ini.getString("BuildLimitGroup.Nums").trim());
    if (!list || limit === undefined) return undefined;
    const anyMatch = ini.getString("BuildLimitGroup.ContentIfAnyMatch").trim();
    const queueMatch = ini.getString("BuildLimitGroup.NotBuildableIfQueueMatch").trim();
    if ((anyMatch && nativeBool(anyMatch) !== false) || (queueMatch && nativeBool(queueMatch) === undefined)) return undefined;
    if (["Types", "Nums", "MaxCount"].some(k => ini.getString("BuildLimitGroup.ExtraLimit." + k).trim())) return undefined;
    const extraMax = ini.getString("BuildLimitGroup.ExtraLimit.MaxNum").trim();
    if (extraMax && extraMax !== "0") return undefined;
    const memberNames = list.split(",").map(name => name.trim().toUpperCase());
    if (memberNames.some(name => !name || name === "<NONE>") || new Set(memberNames).size !== memberNames.length) return undefined;
    return { memberNames, limit };
}

/** Only ordinary land vehicles with the standard paid ground output path.
 * Native deployed-family, clone and special production cases are separate. */
export function isOrdinaryPhobosGroupVehicle(object: any): boolean {
    return object?.type === ObjectType.Vehicle && !object.naval && !object.consideredAircraft &&
        object.locomotor === LocomotorType.Vehicle &&
        [SpeedType.Track, SpeedType.Wheel].includes(object.speedType) &&
        [MovementZone.Normal, MovementZone.Crusher, MovementZone.CrusherAll, MovementZone.Destroyer].includes(object.movementZone) &&
        !object.deploysInto && !object.undeploysInto && !object.deployer && !object.deployFire &&
        object.ini?.getBool("IsSimpleDeployer", false) !== true &&
        !object.clonedAt?.length && !object.clonedAs && !object.aresAntaresType?.convert &&
        !object.factoryOwners?.length && !object.factoryOwnersForbidden?.length &&
        !object.prerequisiteOverride?.some((value: string) => value.trim() !== "" && value.trim().toLowerCase() !== "none");
}

/** Both implemented group paths share this exact edition/house boundary.
 * Explicit mixed profiles and AI retain their existing non-group behavior. */
export function isSelectedPhobosBuildLimitGroup(rules: any, player: any): boolean {
    return rules?.phobosEdition === "0.4.0.2" && rules?.npatchEdition === "none" && player?.isAi === false;
}

/** The independently qualified incoming owned-now branch uses regular
 * Foot infantry and ordinary non-factory land buildings, never Vehicles or
 * Aircraft. An owned building member can be unbuildable (the captured
 * OUTPOST control); its own sidebar category is not the candidate's queue. */
export function isOrdinaryPhobosOwnedGroupMember(object: any): boolean {
    if (!object?.ini || object.naval || object.consideredAircraft ||
        object.deploysInto || object.undeploysInto || object.powersUpBuilding ||
        object.deployer || object.deployFire || object.ini.getBool("IsSimpleDeployer", false) ||
        object.clonedAt?.length || object.clonedAs || object.aresAntaresType?.convert ||
        object.factoryOwners?.length || object.factoryOwnersForbidden?.length ||
        object.prerequisiteOverride?.some((value: string) => value.trim() !== "" && value.trim().toLowerCase() !== "none")) return false;
    if (object.type === ObjectType.Infantry) {
        return object.locomotor === LocomotorType.Infantry &&
            object.speedType === SpeedType.Foot && object.movementZone === MovementZone.Infantry &&
            !(object.occupier || object.assaulter || object.engineer || object.agent || object.infiltrate ||
                object.ivan || object.c4 || object.saboteur || object.vehicleThief || object.canDisguise ||
                object.permaDisguise || object.disguiseWhenStill || object.teleporter || object.civilian ||
                object.fraidycat || object.isCow || object.isDesolator || object.slaved || object.balloonHover ||
                object.passengers || object.operatorAny || object.operator?.length);
    }
    return object.type === ObjectType.Building &&
        !(object.factory || object.constructionYard || object.wall || object.waterBound || object.underwater ||
            object.upgradeSlots || object.freeUnit || object.secretLab || object.cloning || object.grinding ||
            object.factoryPlantBonuses || object.bunker || object.canBeOccupied || object.enslaves || object.slaved ||
            object.unitRepair || object.unitReload || object.unitSell || object.hospital ||
            object.superWeapon || object.superWeapon2 || object.superWeapons?.length ||
            object.aresBuilding?.cloningFacility || object.aresBuilding?.tunnel);
}

interface OwnedGroupState {
    total: number;
    memberTotal: number;
    itemFactor: number;
    members: ReadonlyMap<any, number>;
}
const normalizeOwnedGroupName = (name: string) => name.trim().toUpperCase();

/** Incoming B56's single-total, owned-now interpretation is independent of
 * private B41's Vehicle aggregate admission. Keep its exclusion of queue
 * matching and all extra-limit fields (even an authored zero). */
function readOwnedGroup(
    item: any, player: any, rules: any, isOrdinaryRoute: (object: any) => boolean,
): OwnedGroupState | undefined {
    if (!isSelectedPhobosBuildLimitGroup(rules, player) ||
        !isOrdinaryPhobosOwnedGroupMember(item) || !isOrdinaryRoute(item)) return undefined;
    const ini = item.ini;
    const raw = readPhobosAggregateBuildLimitGroup(ini);
    if (!raw) return undefined;
    const queueMatch = ini.getString("BuildLimitGroup.NotBuildableIfQueueMatch").trim();
    if ((queueMatch && nativeBool(queueMatch) !== false) ||
        ["Types", "Nums", "MaxCount", "MaxNum"].some(suffix =>
            ini.getString("BuildLimitGroup.ExtraLimit." + suffix).trim())) return undefined;
    const itemFactor = readPhobosBuildLimitGroupFactor(ini);
    if (itemFactor === undefined) return undefined;
    const registry = [rules.buildingRules, rules.infantryRules, rules.vehicleRules, rules.aircraftRules];
    const resolve = (name: string) => {
        const matches = registry.flatMap(map => [...(map?.values() ?? [])].filter((value: any) =>
            normalizeOwnedGroupName(value.name) === name));
        return matches.length === 1 ? matches[0] : undefined;
    };
    if (resolve(normalizeOwnedGroupName(item.name)) !== item) return undefined;
    const members = new Map<any, number>();
    for (const name of raw.memberNames) {
        const member = resolve(name);
        if (!member || !isOrdinaryPhobosOwnedGroupMember(member) || !isOrdinaryRoute(member)) return undefined;
        const factor = readPhobosBuildLimitGroupFactor(member.ini);
        if (factor === undefined) return undefined;
        members.set(member, factor);
    }
    let sum = 0;
    for (const owned of player.getOwnedObjects(true)) {
        const factor = members.get(owned.rules);
        if (factor !== undefined && owned.owner === player && !owned.isDestroyed && !owned.isDisposed) sum += factor;
    }
    // Pinned HouseExt::BuildLimitGroupCheck uses limit + 1 - candidate factor.
    return { total: raw.limit, memberTotal: sum, itemFactor, members };
}

export function phobosOwnedBuildLimitReached(
    item: any, player: any, rules: any, isOrdinaryRoute: (object: any) => boolean,
): boolean {
    const group = readOwnedGroup(item, player, rules, isOrdinaryRoute);
    return !!group && group.memberTotal >= group.total + 1 - group.itemFactor;
}

/** B57's unique-record rule, not the private multiple-record Vehicle cap.
 * The pass-start pending record identities prevent a cancellation in one
 * queue from making another group member newly eligible for cancellation
 * during the same production pass. A real later delivery/manual cancel can
 * make the remaining record unique on the following pass. */
export function phobosOwnedGroupQueueExcess(
    item: any, player: any, rules: any, queue: any,
    pendingAtPassStart: readonly { rules: any }[],
    isOrdinaryRoute: (object: any) => boolean,
): number {
    const group = readOwnedGroup(item, player, rules, isOrdinaryRoute);
    if (!group || !group.members.has(item)) return 0;
    const records = queue.find(item);
    if (records.length !== 1) return 0;
    const record = records[0];
    if (!pendingAtPassStart.includes(record)) return 0;
    for (const pending of pendingAtPassStart) {
        if (pending !== record && group.members.has(pending.rules)) return 0;
    }
    // Also refuse a newly pending member introduced during this pass.
    for (const otherQueue of player.production.getAllQueues()) {
        for (const pending of otherQueue.getAll()) {
            if (pending !== record && group.members.has(pending.rules)) return 0;
        }
    }
    const excess = group.memberTotal + record.quantity * group.itemFactor - group.total;
    return excess > 0 ? Math.min(record.quantity, Math.ceil(excess / group.itemFactor)) : 0;
}
