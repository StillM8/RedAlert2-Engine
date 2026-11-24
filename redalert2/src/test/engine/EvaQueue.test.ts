import { describe, expect, test } from "bun:test";
import { Eva } from "@/engine/sound/Eva";
import { EvaPriority } from "@/engine/sound/EvaSpecs";

describe("EVA queue", () => {
    test("plays all explicitly queued cues in order while another cue is active", () => {
        const cues = [
            "EVA_ReverseEngineeredInfantry",
            "EVA_NewTechnologyAcquired",
            "EVA_ReverseEngineeredVehicle",
            "EVA_NewTechnologyAcquired",
        ];
        const activeCue = "EVA_ExistingAnnouncement";
        const specs = new Map([activeCue, ...new Set(cues)].map((name) => [name, {
            sound: name,
            priority: EvaPriority.Normal,
        }]));
        const played: string[] = [];
        let active: { sound: string; isPlaying(): boolean } | undefined;
        const eva = new Eva(
            { getSpec: (name: string) => specs.get(name) },
            {
                getWavFile: (name: string) => name,
                audioSystem: {
                    playWavFile: (sound: string) => {
                        played.push(sound);
                        active = { sound, isPlaying: () => active?.sound === sound };
                        return active;
                    },
                },
            },
            { onFrame: { subscribe: () => undefined, unsubscribe: () => undefined } },
        );

        eva.play(activeCue);
        eva.playSequence(cues.slice(0, 2), true);
        eva.playSequence(cues.slice(2), true);
        (eva as any).handleFrame(6000);
        expect(played).toEqual([activeCue]);

        active = undefined;
        (eva as any).handleFrame(12000);
        expect(played).toEqual([activeCue, cues[0]]);

        active = undefined;
        (eva as any).handleFrame(18000);
        expect(played).toEqual([activeCue, cues[0], cues[1]]);

        active = undefined;
        (eva as any).handleFrame(24000);
        expect(played).toEqual([activeCue, ...cues.slice(0, 3)]);

        active = undefined;
        (eva as any).handleFrame(30000);
        expect(played).toEqual([activeCue, ...cues]);
    });
});
