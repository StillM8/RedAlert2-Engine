import { TriggerEventType } from "@/data/map/trigger/TriggerEventType";
import { EventType } from "@/game/event/EventType";
import { TriggerCondition } from "@/game/trigger/TriggerCondition";

/** Ares trigger events 69–70: a driver or VehicleThief takes the tagged vehicle. */
export class VehicleTakenCondition extends TriggerCondition {
    private readonly houseReference?: unknown;

    constructor(event: any, trigger: any) {
        super(event, trigger);
        if (event.type === TriggerEventType.VehicleTakenByHouse) {
            this.houseReference = event.params?.[1];
        }
    }

    check(context: any, events: any[]): any[] {
        return events
            .filter(event => {
                if (event.type !== EventType.EnterObject || !this.targets.includes(event.target)) {
                    return false;
                }
                const vehicle = event.target;
                const entrant = event.source;
                const isVehicle = vehicle?.isVehicle?.() === true || vehicle?.isAircraft?.() === true;
                const rules = vehicle?.rules ?? {};
                const entrantRules = entrant?.rules ?? {};
                const name = String(entrant?.name ?? entrantRules.name ?? "").trim().toLocaleLowerCase("en-US");
                const operator = rules.operatorAny === true ||
                    (rules.operator ?? []).some((candidate: unknown) =>
                        String(candidate).trim().toLocaleLowerCase("en-US") === name);
                const isDriver = entrant?.isInfantry?.() === true &&
                    (operator || entrantRules.canDrive === true || entrantRules.vehicleThief === true);
                if (!isVehicle || !isDriver) {
                    return false;
                }
                return this.houseReference === undefined ||
                    (!!entrant.owner && this.matchesHouse(context, entrant.owner, this.houseReference));
            })
            .map(event => event.target);
    }
}
