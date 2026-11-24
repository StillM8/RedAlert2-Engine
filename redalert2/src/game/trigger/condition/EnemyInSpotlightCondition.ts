import { EventType } from "@/game/event/EventType";
import { TriggerCondition } from "@/game/trigger/TriggerCondition";

/**
 * Shared consumer for trigger events 35 and 66.
 * The simulation producer must emit a discrete find occurrence, not a per-tick
 * "currently illuminated" state.
 */
export class EnemyInSpotlightCondition extends TriggerCondition {
    check(_context: any, events: any[]): any[] {
        const targets = new Set<any>();
        for (const event of events) {
            if (event.type === EventType.AresSpotlightDiscovery && this.targets.includes(event.target)) {
                targets.add(event.target);
            }
        }
        return [...targets];
    }
}
