import { TriggerEventType } from "@/data/map/trigger/TriggerEventType";
import { EventType } from "@/game/event/EventType";
import { RangeHelper } from "@/game/gameobject/unit/RangeHelper";
import { TriggerCondition } from "@/game/trigger/TriggerCondition";

/** Ares trigger events 75–77: superweapon activation/deactivation incidents. */
export class SuperWeaponCondition extends TriggerCondition {
    private readonly superWeaponName: string;
    private waypointTile?: any;

    constructor(event: any, trigger: any) {
        super(event, trigger);
        const nameParam = event.type === TriggerEventType.SuperWeaponActivatedNearWaypoint ? 2 : 1;
        this.superWeaponName = normalize(event.params?.[nameParam]);
    }

    init(game: any): void {
        super.init(game);
        if (this.event.type === TriggerEventType.SuperWeaponActivatedNearWaypoint) {
            const waypointId = Number(this.event.params?.[1]);
            this.waypointTile = game.map?.getTileAtWaypoint?.(waypointId);
            if (!this.waypointTile) {
                console.warn(`No valid location found for waypoint ${waypointId}. ` +
                    `Skipping event ${this.event.triggerId ?? this.event.type}.`);
            }
        }
    }

    check(context: any, events: any[]): boolean {
        if (!this.player) return false;
        if (this.event.type === TriggerEventType.SuperWeaponActivatedNearWaypoint && !this.waypointTile) {
            return false;
        }

        return events.some(event => {
            const activated = this.event.type !== TriggerEventType.SuperWeaponDeactivated;
            const expectedEventType = activated ? EventType.SuperWeaponActivate : EventType.AresSuperWeaponDeactivate;
            if (event.type !== expectedEventType || event.owner !== this.player ||
                superWeaponNameOf(event) !== this.superWeaponName) {
                return false;
            }

            if (this.event.type !== TriggerEventType.SuperWeaponActivatedNearWaypoint) {
                return true;
            }

            const tile = event.atTile;
            if (!tile) return false;
            const rangeHelper = new RangeHelper(context.map?.tileOccupation);
            return rangeHelper.tileDistance(tile, this.waypointTile) < 2;
        });
    }
}

function normalize(value: unknown): string {
    return String(value ?? "").trim().toLocaleLowerCase("en-US");
}

function superWeaponNameOf(event: any): string {
    return normalize(event.name ?? event.rules?.name);
}
