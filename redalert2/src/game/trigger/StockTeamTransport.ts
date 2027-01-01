import { MoveState } from "@/game/gameobject/trait/MoveTrait";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { LocomotorType } from "@/game/type/LocomotorType";
import { MovementZone } from "@/game/type/MovementZone";
import { SpeedType } from "@/game/type/SpeedType";

/** The proved stock slice is one conventional ground carrier and one infantry
 * rider. The ordinary transport task owns the actual approach, load queue,
 * entry and limbo transition; neither preboarding nor a player-origin codec
 * is permitted here. More complicated formations remain unqualified. */
export interface StockTeamTransportPair { host: any; rider: any; }
export function stockTeamTransportPair(context: any, members: readonly any[]): StockTeamTransportPair | undefined {
    if (members.length !== 2) return undefined;
    const host = members.find(unit => unit?.isVehicle?.());
    const rider = members.find(unit => unit?.isInfantry?.());
    if (!host || !rider || host === rider || host.owner !== rider.owner ||
        host.owner?.isObserver || !context.getAllPlayers?.().includes(host.owner)) return undefined;
    const owns = (unit: any) => Number.isSafeInteger(unit.id) && unit.id >= 0 &&
        unit.owner?.getOwnedObjectById?.(unit.id) === unit && !unit.isDestroyed && !unit.isDisposed &&
        !unit.isCrashing && !unit.mindControllerTrait?.isActive?.() &&
        !unit.mindControllableTrait?.isActive?.();
    const ground = (unit: any) => unit.isSpawned && !unit.limboData &&
        context.world?.hasObjectId?.(unit.id) && context.world.getObjectById(unit.id) === unit &&
        unit.tile && unit.zone === ZoneType.Ground && !unit.onBridge &&
        context.map?.tiles?.getByMapCoords?.(unit.tile.rx, unit.tile.ry) === unit.tile &&
        context.map.mapBounds.isWithinBounds(unit.tile) &&
        !context.map.tileOccupation.getBridgeOnTile(unit.tile) &&
        context.map.getTileZone(unit.tile) === ZoneType.Ground;
    if (!owns(host) || !owns(rider) || !ground(host) ||
        host.rules?.locomotor !== LocomotorType.Vehicle || host.rules.movementZone !== MovementZone.Normal ||
        ![SpeedType.Track, SpeedType.Wheel].includes(host.rules.speedType) ||
        host.rules.naval || host.rules.balloonHover || host.rules.gunner || host.rules.openTopped ||
        rider.rules?.locomotor !== LocomotorType.Infantry || rider.rules.movementZone !== MovementZone.Infantry ||
        rider.rules.speedType !== SpeedType.Foot || !host.transportTrait ||
        host.warpedOutTrait?.isActive?.() || host.moveTrait?.isDisabled?.()) return undefined;
    // A held rider must still be the real owned limbo object in this exact
    // host, not merely an unspawned object with a matching type or ID.
    const held = host.transportTrait.units;
    const loaded = held.length === 1 && held[0] === rider &&
        !rider.isSpawned && rider.limboData?.inTransport === true && !context.world.hasObjectId(rider.id);
    if (!loaded && (held.length !== 0 || !ground(rider) || rider.moveTrait?.isDisabled?.())) return undefined;
    const queued = host.transportTrait.captureState()?.loadQueueUnitIds;
    if (!Array.isArray(queued) || queued.length > 1 || queued.some((id: number) => id !== rider.id)) return undefined;
    return {host, rider};
}
export function stockTeamRiderLoaded(context: any, pair: StockTeamTransportPair): boolean {
    const {host,rider}=pair;
    return host.transportTrait.units.length === 1 && host.transportTrait.units[0] === rider &&
        !rider.isSpawned && rider.limboData?.inTransport === true &&
        !context.world.hasObjectId(rider.id);
}
export function canStartStockTeamBoarding(context:any,pair: StockTeamTransportPair): boolean {
    const {host,rider}=pair;
    return rider.isSpawned && !rider.limboData && host.transportTrait.units.length === 0 &&
        !host.transportTrait.hasQueuedEntry() && host.moveTrait?.moveState === MoveState.Idle &&
        host.unitOrderTrait?.isIdle?.() && rider.unitOrderTrait?.isIdle?.() &&
        // Ground approach to the actual host tile must be physically legal.
        context.map.terrain.getPassableSpeed(host.tile,rider.rules.speedType,true,false) > 0 &&
        host.transportTrait.unitFitsInside(rider);
}

/** ScriptType 43 source match: native compares each member's passenger
 * count, not an authored capacity-by-size approximation. Restrict this
 * first slice to the known one ordinary size-one rider / one conventional
 * one- or two-seat carrier, holding all of the extension payload rules. */
export function stockTeamFullLoadBasis(pair:StockTeamTransportPair):number|undefined{
    const {host,rider}=pair,capacity=host.rules?.passengers;
    if((capacity!==1&&capacity!==2)||host.transportTrait?.getMaxCapacity()!==capacity||
        rider.rules?.size!==1||rider.rules?.passengers!==0||rider.transportTrait||
        ["Passengers.BySize","Passengers.Allowed","Passengers.Disallowed","InitialPayload.Types","InitialPayload.Nums",
            "InfantryAbsorb","UnitAbsorb","Promote.IncludePassengers","NoManualEnter","NoManualUnload"].some(key=>host.rules.ini?.has?.(key)||rider.rules.ini?.has?.(key)))return undefined;
    return capacity;
}
export function stockTeamFullLoadState(context:any,pair:StockTeamTransportPair):"full"|"waiting"|undefined{
    const capacity=stockTeamFullLoadBasis(pair);
    if(capacity===undefined||!stockTeamRiderLoaded(context,pair)||pair.host.transportTrait.hasQueuedEntry()||
        pair.host.transportTrait.getOccupiedCapacity()!==1)return undefined;
    return pair.host.transportTrait.units.length===capacity?"full":"waiting";
}
