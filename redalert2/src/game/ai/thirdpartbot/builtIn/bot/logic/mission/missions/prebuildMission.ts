import { Mission, MissionAction, noop, requestUnits } from "../mission";
import { MissionContext } from "../../common/context";
import { DebugLogger } from "../../common/utils";

/**
 * A team that is built before the mission that needs it.
 *
 * Retail `TeamType.Prebuild=yes` marks a team to be built in advance, so
 * its members are produced ahead of the fight rather than during it. This
 * mission keeps the members in production: it asks for them and then keeps
 * asking, so the team is ready when the mission that needs it is launched.
 *
 * A content that marks no team for prebuilding never creates this mission,
 * so the AI behaves exactly as it did before.
 */
export class PrebuildMission extends Mission<void> {
    /** How often the members are asked for again, in ticks. */
    private static readonly REQUEST_INTERVAL_TICKS = 150;

    private lastRequestAt = 0;

    constructor(
        private readonly unitNames: string[],
        logger: DebugLogger,
    ) {
        super("prebuild", logger);
    }

    public _onAiUpdate(context: MissionContext): MissionAction {
        const tick = context.game.getCurrentTick();
        if (tick < this.lastRequestAt + PrebuildMission.REQUEST_INTERVAL_TICKS) {
            return noop();
        }
        this.lastRequestAt = tick;
        // Every member is asked for at the same, modest priority: the team
        // is built in the background, and it must never starve the
        // structures the AI needs to defend itself.
        const priorities = Object.fromEntries(this.unitNames.map((name) => [name, PREBUILD_PRIORITY]));
        return requestUnits(priorities);
    }

    public getGlobalDebugText(): string | undefined {
        return `Prebuilding ${this.unitNames.length} unit types`;
    }

    public getPriority(): number {
        // Below every fighting mission: the prebuilt team is produced in the
        // gaps, not ahead of the fight.
        return 1;
    }
}

/**
 * The priority a prebuilt member is asked for at.
 */
export const PREBUILD_PRIORITY = 1;
