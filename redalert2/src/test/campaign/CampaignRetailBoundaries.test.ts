import { describe, expect, test } from "bun:test";
import { resolveCampaignPlayerHouse } from "@/campaign/CampaignPlayerHouse";
import { GameSpeed } from "@/game/GameSpeed";
import { ElapsedTimeCondition } from "@/game/trigger/condition/ElapsedTimeCondition";
import { EventType } from "@/game/event/EventType";
import { SoundHandler } from "@/gui/screen/game/SoundHandler";
import { Strings } from "@/data/Strings";
import { MessageList } from "@/gui/screen/game/component/hud/viewmodel/MessageList";
import { ObjectSelectedCondition } from "@/game/trigger/condition/ObjectSelectedCondition";
import { GameFactory } from "@/game/GameFactory";

const h = (name: string, index: number, country: string, playerControl = true) =>
    ({ name, sectionName: name, country, index, playerControl });

describe("authored campaign boundaries", () => {
    test("Basic.Player chooses the explicit house, not the first controllable house, country alias, or session hint", () => {
        const houses = [h("Auxiliary", 0, "Blue"), h("Blue", 6, "Dawn"), h("Guard", 9, "Blue")];
        expect(resolveCampaignPlayerHouse(houses, " BLUE ", "Auxiliary")).toBe(houses[1]);
        expect(resolveCampaignPlayerHouse([...houses].reverse(), "6")).toBe(houses[1]);
        expect(resolveCampaignPlayerHouse(houses, "", "Dawn")).toBe(houses[1]);
        expect(resolveCampaignPlayerHouse(houses)).toBeUndefined();
        expect(resolveCampaignPlayerHouse([houses[0], h("Reserve", 2, "Green", false)])).toBe(houses[0]);
    });

    test("scenario starting allies are not reported as a midgame change before fog and units exist", () => {
        const lead = {}, ally = {}, formed: unknown[] = [];
        (GameFactory as any).applyCampaignAlliances({
            getPlayerByHouseName: () => lead, resolveMapOwner: () => ally,
            alliances: { areAllied: () => false, forceAlliance: (...pair: unknown[]) => formed.push(pair) },
            onAllianceChange: () => { throw new Error("Change event before Game.init"); },
        }, { houses: [{ name: "Lead", allies: ["Helper"] }] });
        expect(formed).toEqual([[lead, ally]]);
    });

    test("editor event 13 uses gameplay seconds, resets independently and accepts immediate triggers", () => {
        const timer = new ElapsedTimeCondition({ params: [0, 30] }, {});
        for (let pass = 0; pass < 2; pass++) {
            for (let i = 0; i < 30 * GameSpeed.BASE_TICKS_PER_SECOND; i++) expect(timer.check({}, [])).toBe(false);
            expect(timer.check({}, [])).toBe(true);
            timer.reset();
        }
        expect(new ElapsedTimeCondition({ params: [0, 0] }, {}).check({}, [])).toBe(true);
    });

    test("event 33 in a campaign follows the human selection, not the trigger owner's name", () => {
        const host = {}, triggerHouse = {}, target = {}, campaign = { campaignMode: true, localPlayer: host };
        const condition = new ObjectSelectedCondition({ type: 33, params: [0, "0"] }, { houseName: "Guard" });
        condition.player = triggerHouse;
        condition.setTargets([target]);
        const make = (player: object, object = target) => ({ type: EventType.ObjectSelected, target: object, player });
        expect(condition.check(campaign, [make(triggerHouse), make(host, {}), make(host)])).toEqual([target]);
        expect(condition.check({ campaignMode: true }, [make(host)])).toEqual([]);
        expect(condition.check({}, [make(host), make(triggerHouse)])).toEqual([target]);
    });

    test("scenario text reaches the HUD in the active language without an audio device", () => {
        const strings = new Strings({ "Mission:Test": "Move to the beacon" });
        const messages = new MessageList(10, 5, undefined);
        const handler = new SoundHandler({}, {}, {}, {}, {}, messages, strings, undefined);
        for (const label of ["", undefined, " mission:TEST "]) {
            (handler as any).handleGameEvent({ type: EventType.TriggerText, label });
        }
        expect(messages.getAll().map(m => m.text)).toEqual(["Move to the beacon"]);
    });
});
