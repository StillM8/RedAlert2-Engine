import { TriggerExecutor } from "@/game/trigger/TriggerExecutor";

/**
 * Placeholder for a trigger action the engine does not implement.
 *
 * A map may use an action from a mod the engine does not support. Throwing
 * would abort the whole match on the first trigger that fires, which turns a
 * missing feature into an unplayable map. Instead the action is ignored and
 * reported once, so the gap is visible in the log without taking the game
 * down with it.
 */
export class UnsupportedActionExecutor extends TriggerExecutor {
    private static readonly reported = new Set<string>();

    execute(context: any): void {
        const type = this.action?.type;
        const triggerName = this.trigger?.name ?? this.action?.triggerId ?? "unknown";
        const key = `${type}:${triggerName}`;
        if (UnsupportedActionExecutor.reported.has(key)) {
            return;
        }
        UnsupportedActionExecutor.reported.add(key);
        console.warn(
            `[Trigger] Action type ${String(type)} on trigger "${triggerName}" is not implemented; ` +
            `the action is ignored.`,
        );
    }
}
