import { EventType } from "./EventType";
export class UnitDeployUndeployEvent {
    public readonly type: EventType;
    constructor(public readonly unit: any, public readonly deployType: any, public readonly soundOverride?: string | null) {
        this.type = EventType.UnitDeployUndeploy;
    }
}
