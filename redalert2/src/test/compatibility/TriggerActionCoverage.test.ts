import { describe, expect, test } from "bun:test";
import { TriggerActionType } from "@/data/map/trigger/TriggerActionType";
import { TriggerExecutorFactory } from "@/game/trigger/TriggerExecutorFactory";

/**
 * Every trigger action id the engine knows must have an executor.
 *
 * A map trigger whose actions include an id the engine does not implement is
 * skipped in its entirety (TriggerManager.update checks
 * `hasUnknownActions`), so one unsupported id silently disables every other
 * action on that trigger. A trigger action id with no executor case would
 * also reach the factory's `default:` branch, which used to throw and abort
 * the whole match.
 */
describe("trigger action coverage", () => {
    const factory = new TriggerExecutorFactory();

    test("every known action id produces an executor instead of throwing", () => {
        const ids = Object.entries(TriggerActionType)
            .filter(([, value]) => typeof value === "number")
            .map(([name, value]) => [name, value as number] as const);

        expect(ids.length).toBeGreaterThan(80);

        const unsupported: string[] = [];
        for (const [name, id] of ids) {
            try {
                const executor = factory.create({ type: id, params: [] }, { name: "test" });
                // The fallback executor is acceptable for ids the engine
                // deliberately does not implement, but it must exist and must
                // not throw when created.
                expect(executor).toBeDefined();
                if (executor?.constructor?.name === "UnsupportedActionExecutor") {
                    unsupported.push(`${name} (${id})`);
                }
            }
            catch (error) {
                throw new Error(
                    `Action id ${id} (${name}) threw instead of returning an executor: ${String(error)}`,
                );
            }
        }
        // No known action id may fall through to the unsupported fallback.
        expect(unsupported).toEqual([]);
    });

    test("the retail Yuri's Revenge action ids are all implemented", () => {
        // These are the retail ids that Mental Omega uses. Each one used to
        // disable whole triggers because the engine skipped any trigger with
        // an unknown action.
        const requiredRetailActions: [string, number][] = [
            ["ParticleAnim", 88],
            ["LightningStrikeAt", 90],
            ["PlaySoundEffectRandom", 98],
            ["FlashTeam", 104],
            ["TalkBubble", 105],
            ["ReinforcementByChrono", 107],
            ["CenterCameraAtWaypoint", 112],
            ["DestroyAllBuildings", 120],
            ["DestroyAllLandUnits", 121],
            ["MindControlBase", 123],
            ["FlashBuildingsOfType", 131],
            ["RetintRed", 142],
            ["RetintGreen", 143],
            ["RetintBlue", 144],
            ["JumpCameraHome", 145],
        ];
        for (const [name, id] of requiredRetailActions) {
            expect(TriggerActionType[name as keyof typeof TriggerActionType]).toBe(id);
        }
    });

    test("the retail camera actions keep their distinct ids", () => {
        // Retail id 48 moves the camera to a waypoint, while id 112 centres
        // it. Collapsing them would break maps that use either.
        expect(TriggerActionType.MoveCameraToWaypoint).toBe(48);
        expect(TriggerActionType.CenterCameraAtWaypoint).toBe(112);
    });

    test("the retail lightning actions keep their distinct ids", () => {
        // Retail id 90 is a single strike; id 102 is the storm.
        expect(TriggerActionType.LightningStrikeAt).toBe(90);
        expect(TriggerActionType.LightningStormStrike).toBe(102);
    });

    test("the Ares trigger actions are registered with their documented ids", () => {
        expect(TriggerActionType.AuxiliaryPower).toBe(146);
        expect(TriggerActionType.KillDriversOf).toBe(147);
        expect(TriggerActionType.SetEvaVoice).toBe(148);
        expect(TriggerActionType.SetGroup).toBe(149);
    });
});
