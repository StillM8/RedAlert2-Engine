import { describe, expect, test } from "bun:test";
import { Eva } from "@/engine/sound/Eva";
import { EvaPriority } from "@/engine/sound/EvaSpecs";

/**
 * The EVA queue.
 *
 * A line that is not marked as queued interrupts the one that is playing,
 * so a critical announcement is not held up by a routine one. A queued line
 * waits for its turn.
 */
describe("the EVA queue", () => {
    /** The sound and renderer the EVA needs. */
    function harness(specs: Record<string, { sound: string; priority: EvaPriority; queue: boolean }>) {
        const playing: string[] = [];
        let stopped = 0;
        let current: any;
        const sound = {
            getWavFile: (name: string) => ({ name }),
            audioSystem: {
                playWavFile: (file: any) => {
                    playing.push(file.name);
                    current = {
                        fileName: file.name,
                        isPlaying: () => true,
                        stop: () => { stopped++; },
                    };
                    return current;
                },
            },
        };
        const handlers: Array<(time: number) => void> = [];
        const renderer = {
            onFrame: {
                subscribe: (handler: (time: number) => void) => { handlers.push(handler); },
                unsubscribe: () => { },
            },
        };
        const evaSpecs = {
            getSpec: (name: string) => specs[name],
        };
        const eva = new Eva(evaSpecs as any, sound as any, renderer as any);
        eva.init();
        const frame = (time: number) => {
            for (const handler of handlers) {
                handler(time);
            }
        };
        return { eva, frame, playing, stopped: () => stopped, current: () => current };
    }

    test("a line plays when nothing is playing", () => {
        const h = harness({
            Normal: { sound: "EVA_Normal", priority: EvaPriority.Normal, queue: false },
        });
        h.eva.play("Normal");
        h.frame(1000);
        expect(h.playing).toEqual(["EVA_Normal"]);
    });

    test("a queued line waits for the line that is playing", () => {
        const h = harness({
            First: { sound: "EVA_First", priority: EvaPriority.Normal, queue: false },
            Queued: { sound: "EVA_Queued", priority: EvaPriority.Important, queue: true },
        });
        h.eva.play("First");
        h.frame(1000);
        expect(h.playing).toEqual(["EVA_First"]);

        h.eva.play("Queued");
        h.frame(2000);
        // The queued line did not interrupt.
        expect(h.playing).toEqual(["EVA_First"]);
        expect(h.stopped()).toBe(0);
    });

    test("a line that is not queued interrupts the one that is playing", () => {
        const h = harness({
            First: { sound: "EVA_First", priority: EvaPriority.Normal, queue: false },
            Critical: { sound: "EVA_Critical", priority: EvaPriority.Critical, queue: false },
        });
        h.eva.play("First");
        h.frame(1000);
        expect(h.playing).toEqual(["EVA_First"]);

        h.eva.play("Critical");
        h.frame(2000);
        // The first line was stopped and the second took its place.
        expect(h.stopped()).toBe(1);
        expect(h.playing).toEqual(["EVA_First", "EVA_Critical"]);
    });

    test("the highest priority line interrupts first", () => {
        const h = harness({
            Low: { sound: "EVA_Low", priority: EvaPriority.Low, queue: false },
            Normal: { sound: "EVA_Normal", priority: EvaPriority.Normal, queue: false },
            Critical: { sound: "EVA_Critical", priority: EvaPriority.Critical, queue: false },
        });
        h.eva.play("Low");
        h.frame(1000);
        h.eva.play("Normal");
        h.eva.play("Critical");
        h.frame(2000);
        // The critical line won the wait list.
        expect(h.playing[h.playing.length - 1]).toBe("EVA_Critical");
    });

    test("a sequence plays in order once the line before it is done", () => {
        const h = harness({
            First: { sound: "EVA_First", priority: EvaPriority.Normal, queue: false },
            Second: { sound: "EVA_Second", priority: EvaPriority.Normal, queue: false },
        });
        h.eva.playSequence(["First", "Second"]);
        h.frame(1000);
        expect(h.playing).toEqual(["EVA_First"]);
    });
});
