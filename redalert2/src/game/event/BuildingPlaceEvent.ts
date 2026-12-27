import { EventType } from "./EventType";
export class BuildingPlaceEvent {
    public readonly type: EventType;
    constructor(public readonly target: any, public readonly placementTile?: any, public readonly upgradeType?: string) {
        this.type = EventType.BuildingPlace;
    }
}
