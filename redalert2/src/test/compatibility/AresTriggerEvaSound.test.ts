import { describe, expect, test } from "bun:test";
import { SoundHandler } from "@/gui/screen/game/SoundHandler";
import { EventType } from "@/game/event/EventType";
import { TriggerEvaEvent } from "@/game/event/TriggerEvaEvent";

describe("SoundHandler EVA trigger speech", () => {
    test("plays the authored EVA dialog name through the side voice table", () => {
        const evaCalls: string[] = [];
        const handler = new SoundHandler(
            {},
            { playEffect: () => undefined },
            { play: (name: string) => evaCalls.push(name) },
            {},
            {},
            {},
            {},
            {},
        );
        (handler as any).handleGameEvent(new TriggerEvaEvent("EVA_OurBaseIsUnderAttack"));
        expect(evaCalls).toEqual(["EVA_OurBaseIsUnderAttack"]);
    });

    test("ignores trigger speech events without a dialog name", () => {
        const evaCalls: string[] = [];
        const handler = new SoundHandler(
            {},
            { playEffect: () => undefined },
            { play: (name: string) => evaCalls.push(name) },
            {},
            {},
            {},
            {},
            {},
        );
        (handler as any).handleGameEvent({ type: EventType.TriggerEva, soundId: undefined });
        expect(evaCalls).toEqual([]);
    });

    test("plays owner-scoped EVA only on that player's HUD and forwards queue policy", () => {
        const localPlayer = {};
        const remotePlayer = {};
        const evaCalls: Array<[string, boolean | undefined]> = [];
        const sequenceCalls: Array<[readonly string[], boolean | undefined]> = [];
        const handler = new SoundHandler(
            {},
            { playEffect: () => undefined },
            {
                play: (name: string, queue?: boolean) => evaCalls.push([name, queue]),
                playSequence: (names: readonly string[], queue?: boolean) => sequenceCalls.push([names, queue]),
            },
            {},
            {},
            {},
            {},
            localPlayer,
        );

        (handler as any).handleGameEvent(new TriggerEvaEvent("EVA_RemoteUnlock", remotePlayer, true));
        (handler as any).handleGameEvent(new TriggerEvaEvent("EVA_LocalUnlock", localPlayer, true));
        (handler as any).handleGameEvent(new TriggerEvaEvent([
            "EVA_ReverseEngineeredInfantry",
            "EVA_NewTechnologyAcquired",
        ], localPlayer, true));

        expect(evaCalls).toEqual([["EVA_LocalUnlock", true]]);
        expect(sequenceCalls).toEqual([[
            ["EVA_ReverseEngineeredInfantry", "EVA_NewTechnologyAcquired"],
            true,
        ]]);
    });
});
