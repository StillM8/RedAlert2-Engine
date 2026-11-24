import { ObjectType } from "@/engine/type/ObjectType";
import { resolveHousePlayer } from "@/game/trigger/HouseReference";
import { TriggerCondition } from "@/game/trigger/TriggerCondition";

/** Ares event 88 remains satisfied after a house loses every KeepAlive building. */
export class AllKeepAliveBuildingsDestroyedCondition extends TriggerCondition {
    private readonly houseReference: unknown;

    constructor(event: any, trigger: any) {
        super(event, trigger);
        this.houseReference = event.params[1];
    }

    check(context: any): boolean {
        const owner = resolveHousePlayer(context, this.houseReference);
        if (!owner) return false;
        const objects = owner.getOwnedObjects?.(true) ?? [];
        return !objects.some((object: any) =>
            object.rules?.keepAlive === true &&
            (object.isBuilding?.() === true || object.rules?.type === ObjectType.Building) &&
            !object.isDestroyed &&
            !object.isDisposed);
    }
}
