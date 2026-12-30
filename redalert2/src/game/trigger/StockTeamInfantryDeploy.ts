import { DeployOrder } from "@/game/order/DeployOrder";
import { StanceType } from "@/game/gameobject/infantry/StanceType";
import { MoveState } from "@/game/gameobject/trait/MoveTrait";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { LocomotorType } from "@/game/type/LocomotorType";
import { MovementZone } from "@/game/type/MovementZone";
import { SpeedType } from "@/game/type/SpeedType";
import { resolveHousePlayers } from "./HouseReference";
import { resolveTaskForce, taskForceEntries, type ResolvedTeamType } from "./TeamReference";

/** The qualified slice is one explicitly authored conventional ground
 * defensive infantry. Never broaden script 9 to a morph, area-fire deployer,
 * mixed formation, alternate locomotor, implicit house or cargo operation. */
export function stockTeamDeployMember(context: any, team: ResolvedTeamType, members: readonly any[]): any | undefined {
    if (members.length !== 1) return undefined;
    const unit = members[0], rules = unit?.rules;
    const taskForce = resolveTaskForce(context, team);
    if (!taskForce || [...taskForce.entries.keys()].filter(key => /^\d+$/.test(key)).length !== 1) return undefined;
    const specs = taskForceEntries(context, team);
    const house = team.section.getString("House").trim();
    const owners = house && !["<none>", "none"].includes(house.toLowerCase()) ? resolveHousePlayers(context, house) : [];
    if (!unit?.isInfantry?.() || specs.length !== 1 || specs[0].count !== 1 ||
        specs[0].type.toUpperCase() !== String(unit.name).toUpperCase() || owners.length !== 1 ||
        owners[0] !== unit.owner || unit.owner.isNeutral || unit.owner.isObserver ||
        !Number.isSafeInteger(unit.id) || unit.id < 0 || unit.owner.getOwnedObjectById(unit.id) !== unit ||
        unit.isDestroyed || unit.isDisposed || unit.isCrashing || !unit.isSpawned || unit.limboData ||
        unit.isPanicked || unit.warpedOutTrait?.isActive?.() || unit.mindControllerTrait?.isActive?.() ||
        unit.mindControllableTrait?.isActive?.() ||
        !context.world?.hasObjectId?.(unit.id) || context.world.getObjectById(unit.id) !== unit ||
        !unit.tile || unit.zone !== ZoneType.Ground || unit.onBridge ||
        context.map?.tiles?.getByMapCoords?.(unit.tile.rx, unit.tile.ry) !== unit.tile ||
        !context.map.mapBounds.isWithinBounds(unit.tile) || context.map.tileOccupation.getBridgeOnTile(unit.tile) ||
        context.map.getTileZone(unit.tile) !== ZoneType.Ground ||
        !rules?.deployer || !rules.deployFire || !unit.deployerTrait || !unit.unitOrderTrait ||
        rules.locomotor !== LocomotorType.Infantry || rules.movementZone !== MovementZone.Infantry ||
        rules.speedType !== SpeedType.Foot || rules.naval || rules.balloonHover || rules.consideredAircraft ||
        rules.isDesolator || rules.undeployDelay || rules.deploysInto || rules.undeploysInto ||
        rules.aresAntaresType?.convert?.deploy || rules.aresAntaresType?.convert?.undeploy ||
        rules.aresAntaresType?.deployDir !== undefined || unit.transportTrait ||
        !unit.primaryWeapon || !unit.secondaryWeapon ||
        unit.primaryWeapon.rules.areaFire || unit.secondaryWeapon.rules.areaFire) return undefined;
    return unit;
}
export function canStartStockTeamDeploy(unit: any): boolean {
    return !unit.deployerTrait.isDeployed() && unit.stance === StanceType.None &&
        !unit.moveTrait?.isDisabled?.() && unit.moveTrait?.moveState === MoveState.Idle &&
        unit.unitOrderTrait.isIdle();
}

// A receipt is set only by processing this exact real autonomous order; a
// replacement player deploy cannot impersonate it. The normal CallbackTask
// performs the toggle/event immediately in that unit update, before the team
// script runs in the same tick. The pending instruction is explicitly held by
// strict restore, so no transient order origin is represented as a player order.
const processedOrders = new WeakSet<object>();
export function consumeStockTeamDeployReceipt(run: object): boolean {
    const processed = processedOrders.has(run);
    processedOrders.delete(run);
    return processed;
}
export function issueStockTeamDeploy(context: any, team: ResolvedTeamType, unit: any, run: object): boolean {
    class ScriptDeployOrder extends DeployOrder {
        isValid(): boolean {
            return stockTeamDeployMember(context, team, [unit]) === unit &&
                !unit.deployerTrait.isDeployed() && unit.stance === StanceType.None &&
                !unit.moveTrait?.isDisabled?.() && unit.moveTrait?.moveState === MoveState.Idle && super.isValid();
        }
        process() {
            const tasks = super.process();
            if (tasks?.length) processedOrders.add(run);
            return tasks;
        }
    }
    const order = new ScriptDeployOrder(context, false).set(unit, undefined);
    if (!canStartStockTeamDeploy(unit) || !order.isValid() || !order.isAllowed()) return false;
    unit.unitOrderTrait.addOrder(order);
    return true;
}
