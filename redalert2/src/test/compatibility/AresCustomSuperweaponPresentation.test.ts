import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import {
    parseAresSuperWeaponDefinition,
} from "@/extensions/ares/AresSuperWeapons";
import {
    resolveAresSuperWeaponEva,
    resolveAresSuperWeaponImpatientEva,
    resolveAresSuperWeaponOverlayText,
    resolveAresSuperWeaponStageEva,
} from "@/extensions/ares/AresSuperWeaponPresentation";
import { SoundHandler } from "@/gui/screen/game/SoundHandler";
import { AresSuperWeaponMessageEvent } from "@/game/event/AresSuperWeaponMessageEvent";

/**
 * The remaining Ares superweapon presentation keys.
 *
 * Ares names six EVA lines and five sidebar overlay texts for a superweapon.
 * The engine used to consume only three of the EVA lines and three of the
 * overlay texts, so an author who named `EVA.Impatient`,
 * `EVA.InsufficientFunds`, `EVA.SelectTarget`, `Text.Preparing` or
 * `Text.Hold` got silence.
 */

function definition(entries: Record<string, string>): any {
    const section = new IniSection("MOBlast");
    section.set("Type", "GenericWarhead");
    for (const [key, value] of Object.entries(entries)) {
        section.set(key, value);
    }
    return parseAresSuperWeaponDefinition(section)!;
}

function makeHandler(): { handler: any; spoken: string[]; messages: any[] } {
    const spoken: string[] = [];
    const messages: any[] = [];
    const handler: any = Object.create(SoundHandler.prototype);
    handler.player = { name: "Soviet", color: "grey" };
    handler.sound = { play: () => undefined };
    handler.eva = { play: (name: string) => spoken.push(name) };
    handler.messageList = { addSystemMessage: (text: string, color: any) => messages.push({ text, color }) };
    handler.strings = { get: (key: string) => key };
    return { handler, spoken, messages };
}

describe("Ares superweapon EVA keys", () => {
    test("parses the three EVA lines the engine had no use for", () => {
        const parsed = definition({
            "EVA.Impatient": "EVA_Impatient",
            "EVA.InsufficientFunds": "EVA_NoCredits",
            "EVA.SelectTarget": "EVA_PickTarget",
        });
        expect(parsed.evaImpatient).toBe("EVA_Impatient");
        expect(parsed.evaInsufficientFunds).toBe("EVA_NoCredits");
        expect(parsed.evaSelectTarget).toBe("EVA_PickTarget");
    });

    test("resolves the impatient line from the authored key", () => {
        const parsed = definition({ "EVA.Impatient": "EVA_Impatient" });
        expect(resolveAresSuperWeaponImpatientEva(parsed)).toBe("EVA_Impatient");
        expect(resolveAresSuperWeaponEva(parsed, "impatient")).toBe("EVA_Impatient");
    });

    test("resolves the insufficient-funds and select-target lines", () => {
        const parsed = definition({
            "EVA.InsufficientFunds": "EVA_NoCredits",
            "EVA.SelectTarget": "EVA_PickTarget",
        });
        expect(resolveAresSuperWeaponStageEva(parsed, "insufficientFunds")).toBe("EVA_NoCredits");
        expect(resolveAresSuperWeaponStageEva(parsed, "selectTarget")).toBe("EVA_PickTarget");
    });

    test("an un-named line stays undefined rather than falling back to a default", () => {
        const parsed = definition({});
        expect(resolveAresSuperWeaponImpatientEva(parsed)).toBeUndefined();
        expect(resolveAresSuperWeaponStageEva(parsed, "insufficientFunds")).toBeUndefined();
        expect(resolveAresSuperWeaponStageEva(parsed, "selectTarget")).toBeUndefined();
    });

    test("an explicitly suppressed line resolves to null", () => {
        const parsed = definition({ "EVA.Impatient": "none" });
        expect(resolveAresSuperWeaponEva(parsed, "impatient")).toBeNull();
        expect(resolveAresSuperWeaponImpatientEva(parsed)).toBeUndefined();
    });

    test("the insufficient-funds refusal plays both the message and the EVA", () => {
        const { handler, spoken, messages } = makeHandler();
        const parsed = definition({
            "EVA.InsufficientFunds": "EVA_NoCredits",
            "Message.InsufficientFunds": "MSG_NoCredits",
        });
        handler.handleAresSuperWeaponMessageEvent(new AresSuperWeaponMessageEvent(
            "insufficientFunds",
            handler.player,
            { ares: parsed },
        ));
        expect(messages.map((entry: any) => entry.text)).toEqual(["MSG_NoCredits"]);
        expect(spoken).toEqual(["EVA_NoCredits"]);
    });

    test("the impatient line plays without a CSF message", () => {
        const { handler, spoken, messages } = makeHandler();
        const parsed = definition({ "EVA.Impatient": "EVA_Impatient" });
        handler.handleAresSuperWeaponMessageEvent(new AresSuperWeaponMessageEvent(
            "impatient",
            handler.player,
            { ares: parsed },
        ));
        expect(messages).toHaveLength(0);
        expect(spoken).toEqual(["EVA_Impatient"]);
    });

    test("another house's refusal is not announced", () => {
        const { handler, spoken, messages } = makeHandler();
        const parsed = definition({ "EVA.InsufficientFunds": "EVA_NoCredits" });
        handler.handleAresSuperWeaponMessageEvent(new AresSuperWeaponMessageEvent(
            "insufficientFunds",
            { name: "Allied" },
            { ares: parsed },
        ));
        expect(messages).toHaveLength(0);
        expect(spoken).toHaveLength(0);
    });
});

describe("Ares superweapon overlay texts", () => {
    test("parses the preparing and hold overlay texts", () => {
        const parsed = definition({
            "Text.Preparing": "TXT_Preparing",
            "Text.Hold": "TXT_Hold",
        });
        expect(parsed.textPreparing).toBe("TXT_Preparing");
        expect(parsed.textHold).toBe("TXT_Hold");
    });

    test("resolves each overlay state from its own key", () => {
        const parsed = definition({
            "Text.Preparing": "TXT_Preparing",
            "Text.Hold": "TXT_Hold",
            "Text.Ready": "TXT_Ready",
            "Text.Charging": "TXT_Charging",
            "Text.Active": "TXT_Active",
        });
        expect(resolveAresSuperWeaponOverlayText(parsed, "preparing")).toBe("TXT_Preparing");
        expect(resolveAresSuperWeaponOverlayText(parsed, "hold")).toBe("TXT_Hold");
        expect(resolveAresSuperWeaponOverlayText(parsed, "ready")).toBe("TXT_Ready");
        expect(resolveAresSuperWeaponOverlayText(parsed, "charging")).toBe("TXT_Charging");
        expect(resolveAresSuperWeaponOverlayText(parsed, "active")).toBe("TXT_Active");
    });

    test("an un-named overlay state has no text", () => {
        const parsed = definition({});
        expect(resolveAresSuperWeaponOverlayText(parsed, "preparing")).toBeUndefined();
        expect(resolveAresSuperWeaponOverlayText(parsed, "hold")).toBeUndefined();
    });
});
