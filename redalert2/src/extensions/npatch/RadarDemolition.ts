import { OrderType } from "@/game/order/OrderType";

/** #169 B25 is a human radar-input restriction, not a rule about whether
 * an existing mission or a battlefield order may enter the legacy task.
 * A serialized group command may also reach Attack via priority fallback
 * for a member who cannot accept its requested order. */
export function blocksNpatchRadarDemolition(
    game:any, player:any, selection:any[], target:any, orderType:OrderType,
    acceptsNonDemolitionOrder:(unit:any)=>boolean,
): boolean {
    if(game?.rules?.npatchEdition!=="extended-169" || !target?.isBuilding?.() || !target.c4ChargeTrait) return false;
    const explicitForce=orderType===OrderType.ForceAttack;
    const attack=orderType===OrderType.Attack || orderType===OrderType.ForceAttack ||
        orderType===OrderType.AttackMove || orderType===OrderType.PlaceBomb;
    return selection.some(unit=>unit?.owner===player && unit.isInfantry?.()===true && unit.c4 &&
        unit.attackTrait && !unit.attackTrait.isDisabled() && !unit.rules.spawned && !unit.isDestroyed && !unit.isCrashing && !unit.isDisposed &&
        !unit.warpedOutTrait?.isActive?.() &&
        (explicitForce || !game.areFriendly(target,unit) || !!target.cabHutTrait) &&
        (attack || !acceptsNonDemolitionOrder(unit)));
}
