import { describe, expect, test } from "bun:test";
import { TriggerEventType } from "@/data/map/trigger/TriggerEventType";
import { TriggerConditionFactory } from "@/game/trigger/TriggerConditionFactory";
import { ObjectLostCondition } from "@/game/trigger/condition/ObjectLostCondition";

/**
 * The retail aliases of a trigger event.
 *
 * Several retail trigger events have more than one name: "DestroyedOrCaptured",
 * "ObjectLost", "DestroyedFakesAll" and "DestroyedByAnythingExceptInfiltration"
 * are all the same event number. A map may author any of the names, so every
 * one of them has to reach the same condition.
 */
describe("the trigger event aliases", () => {
    /** The names that share the event number 29. */
    const aliases = [
        "DestroyedOrCaptured",
        "ObjectLost",
        "DestroyedFakesAll",
        "DestroyedByAnythingExceptInfiltration",
    ];

    test("the aliases all name the same event", () => {
        for (const name of aliases) {
            expect((TriggerEventType as any)[name]).toBe(29);
        }
    });

    test("every alias reaches the object-lost condition", () => {
        for (const name of aliases) {
            const event = { type: (TriggerEventType as any)[name] };
            const trigger = { name: "probe" };
            const condition = new TriggerConditionFactory().create(event, trigger);
            expect(condition).toBeInstanceOf(ObjectLostCondition);
        }
    });
});
