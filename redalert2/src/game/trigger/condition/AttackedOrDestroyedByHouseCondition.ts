import { EventType } from "@/game/event/EventType";
import { TriggerCondition } from "@/game/trigger/TriggerCondition";

/** Ares event 84 includes fatal hits and matches the attacker's house. */
export class AttackedOrDestroyedByHouseCondition extends TriggerCondition {
    private readonly houseReference: unknown;

    constructor(event: any, trigger: any) {
        super(event, trigger);
        this.houseReference = event.params[1];
    }

    check(context: any, events: any[]): any[] {
        return events
            .filter((event) => {
                const target = event.target;
                const attacker = event.type === EventType.ObjectAttacked
                    ? event.attacker?.player
                    : event.type === EventType.ObjectDestroy
                        ? event.attackerInfo?.player
                        : undefined;
                return !!target &&
                    (typeof target.isTechno !== "function" || target.isTechno()) &&
                    this.targets.includes(target) &&
                    !!attacker &&
                    this.matchesHouse(context, attacker, this.houseReference);
            })
            .map((event) => event.target);
    }
}
