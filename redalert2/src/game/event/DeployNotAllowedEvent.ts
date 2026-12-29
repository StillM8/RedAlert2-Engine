import { EventType } from "./EventType";
export interface DeployTargetIssue {
    readonly code: "UNRESOLVED_DEPLOY_TARGET";
    readonly target: string;
}
export class DeployNotAllowedEvent {
    public readonly type: EventType;
    constructor(public readonly target: any, public readonly issue?: DeployTargetIssue) {
        this.type = EventType.DeployNotAllowed;
    }
}
