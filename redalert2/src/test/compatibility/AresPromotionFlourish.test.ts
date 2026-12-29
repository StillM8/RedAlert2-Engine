import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import { ObjectType } from "@/engine/type/ObjectType";
import { ArmorRegistry } from "@/extensions/ares/AresArmor";
import { AudioVisualRules } from "@/game/rules/AudioVisualRules";
import { TechnoRules } from "@/game/rules/TechnoRules";
import { UnitPromoteEvent } from "@/game/event/UnitPromoteEvent";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import { SoundKey } from "@/engine/sound/SoundKey";
import { SoundHandler } from "@/gui/screen/game/SoundHandler";
import {
    resolveAresPromotionFlourish,
    resolveAresPromotionStage,
    shouldAresPromotionIncludePassengers,
} from "@/extensions/ares/AresPromotionFlourish";
import {
    advanceAresPromotionFlash,
    isAresPromotionFlashActive,
    startAresPromotionFlash,
} from "@/extensions/ares/AresPromotionFlashRuntime";
import { getAresPassengerRules, registerAresPassengerRules } from "@/extensions/ares/AresPassengers";
import { VeteranTrait } from "@/game/gameobject/trait/VeteranTrait";

/**
 * The Ares promotion flourish.
 *
 * Antares' `TechnoExt::HandlePromotion` plays a sound, announces the
 * promotion over EVA, and starts the unit's flashing timer. It also promotes
 * the passengers of a transport with `HandlePromotion(passenger, true, false)`,
 * so the passengers change rank silently and do not flash.
 */

function techno(section: IniSection): TechnoRules {
    return new TechnoRules(ObjectType.Infantry, section, 0, {}, new ArmorRegistry());
}

function makeHandler(): { handler: any; played: any[]; spoken: string[] } {
    const played: any[] = [];
    const spoken: string[] = [];
    const handler: any = Object.create(SoundHandler.prototype);
    handler.player = { name: "Soviet" };
    handler.sound = { play: (...args: any[]) => played.push(args) };
    handler.eva = { play: (name: string) => spoken.push(name) };
    return { handler, played, spoken };
}

describe("Ares promotion flourish decision", () => {
    test("selects the veteran stage for a rookie-to-veteran promotion", () => {
        expect(resolveAresPromotionStage(VeteranLevel.Veteran)).toBe("veteran");
        expect(resolveAresPromotionStage(VeteranLevel.Elite)).toBe("elite");
        expect(resolveAresPromotionStage(VeteranLevel.None)).toBe("veteran");
    });

    test("uses the per-type flash frames and falls back to the global timers", () => {
        const authored = resolveAresPromotionFlourish(VeteranLevel.Veteran, {
            veteranFlash: 20,
            veteranFlashTimer: 18,
        });
        expect(authored.flashFrames).toBe(20);
        expect(authored.flash).toBe(true);

        const global = resolveAresPromotionFlourish(VeteranLevel.Veteran, {
            veteranFlashTimer: 18,
        });
        expect(global.flashFrames).toBe(18);

        const elite = resolveAresPromotionFlourish(VeteranLevel.Elite, {
            eliteFlashTimer: 45,
        });
        expect(elite.flashFrames).toBe(45);
    });

    test("treats a missing or negative flash duration as no flash", () => {
        expect(resolveAresPromotionFlourish(VeteranLevel.Veteran, {}).flashFrames).toBe(0);
        expect(resolveAresPromotionFlourish(VeteranLevel.Veteran, {}).flash).toBe(false);
        expect(resolveAresPromotionFlourish(VeteranLevel.Veteran, { veteranFlash: -5 }).flashFrames).toBe(0);
    });

    test("a silent promotion announces nothing but may still flash", () => {
        const silent = resolveAresPromotionFlourish(VeteranLevel.Veteran, {
            veteranSound: "UpgradeVeteranHero",
            veteranFlash: 20,
        }, { silent: true });
        expect(silent.announce).toBe(false);
        // Antares' silent and flash flags are independent.
        expect(silent.flash).toBe(true);
        expect(silent.flashFrames).toBe(20);
        // The sound is still resolved; the consumer decides whether to play it.
        expect(silent.sound).toBe("UpgradeVeteranHero");
    });

    test("a passenger promotion is silent and does not flash", () => {
        const passenger = resolveAresPromotionFlourish(VeteranLevel.Veteran, {
            veteranSound: "UpgradeVeteranHero",
            veteranFlash: 20,
        }, { silent: true, flash: false });
        expect(passenger.announce).toBe(false);
        expect(passenger.flash).toBe(false);
        expect(passenger.flashFrames).toBe(0);
    });

    test("an unflashable promotion keeps its frames but does not flash", () => {
        const noFlash = resolveAresPromotionFlourish(VeteranLevel.Veteran, {
            veteranFlash: 20,
        }, { flash: false });
        expect(noFlash.flash).toBe(false);
        expect(noFlash.announce).toBe(true);
    });

    test("reads Promote.IncludePassengers from the promoted type", () => {
        expect(shouldAresPromotionIncludePassengers({})).toBe(false);
        expect(shouldAresPromotionIncludePassengers({ includePassengers: true })).toBe(true);
    });
});

describe("Ares promotion flourish consumption", () => {
    test("the parsed type drives the flourish through the shared module", () => {
        const section = new IniSection("Promoted");
        section.set("Promote.VeteranSound", "UpgradeVeteranHero");
        section.set("Promote.VeteranFlash", "20");
        section.set("Promote.IncludePassengers", "yes");
        const rules = techno(section);
        const passengerRules = registerAresPassengerRules(rules, section);

        const flourish = resolveAresPromotionFlourish(VeteranLevel.Veteran, {
            veteranSound: rules.promoteVeteranSound,
            veteranFlash: rules.promoteVeteranFlash,
            includePassengers: passengerRules?.promoteIncludePassengers,
        });
        expect(flourish.sound).toBe("UpgradeVeteranHero");
        expect(flourish.flashFrames).toBe(20);
        expect(shouldAresPromotionIncludePassengers({
            includePassengers: passengerRules?.promoteIncludePassengers,
        })).toBe(true);
    });

    test("a silent passenger promotion plays no sound and says nothing", () => {
        const { handler, played, spoken } = makeHandler();
        const target = {
            owner: handler.player,
            rules: { promoteVeteranSound: "UpgradeVeteranHero" },
            veteranLevel: VeteranLevel.Veteran,
        };

        handler.handleUnitPromoteSound(new UnitPromoteEvent(target, VeteranLevel.Veteran, true));
        expect(played).toHaveLength(0);
        expect(spoken).toHaveLength(0);
    });

    test("the transport's own promotion is still announced", () => {
        const { handler, played, spoken } = makeHandler();
        const target = {
            owner: handler.player,
            rules: { promoteVeteranSound: "UpgradeVeteranHero" },
            veteranLevel: VeteranLevel.Veteran,
        };

        handler.handleUnitPromoteSound(new UnitPromoteEvent(target, VeteranLevel.Veteran, false));
        expect(played[0][0]).toBe("UpgradeVeteranHero");
        expect(spoken[0]).toBe("EVA_UnitPromoted");
    });

    test("the global flash timer drives the flash when the type names none", () => {
        const audioVisual = new AudioVisualRules().readIni(new IniSection("AudioVisual"));
        expect(audioVisual.veteranFlashTimer).toBe(0);

        const section = new IniSection("AudioVisual");
        section.set("VeteranFlashTimer", "18");
        const parsed = new AudioVisualRules().readIni(section);
        const flourish = resolveAresPromotionFlourish(VeteranLevel.Veteran, {
            veteranFlashTimer: parsed.veteranFlashTimer,
        });
        expect(flourish.flashFrames).toBe(18);

        const state = startAresPromotionFlash(
            { level: VeteranLevel.None, ticksRemaining: 0 },
            VeteranLevel.Veteran,
            { veteranFlash: flourish.flashFrames, eliteFlash: flourish.flashFrames },
        );
        expect(state.ticksRemaining).toBe(18);
        expect(isAresPromotionFlashActive(state)).toBe(true);
        const advanced = advanceAresPromotionFlash(state);
        expect(advanced.ticksRemaining).toBe(17);
    });

    test("a promotion with no authored flash never starts a flash", () => {
        const flourish = resolveAresPromotionFlourish(VeteranLevel.Veteran, {});
        const state = startAresPromotionFlash(
            { level: VeteranLevel.None, ticksRemaining: 0 },
            VeteranLevel.Veteran,
            { veteranFlash: flourish.flashFrames, eliteFlash: flourish.flashFrames },
        );
        expect(state.ticksRemaining).toBe(0);
        expect(isAresPromotionFlashActive(state)).toBe(false);
    });

    test("the elite sound and EVA are used for an elite promotion", () => {
        const { handler, played, spoken } = makeHandler();
        const target = {
            owner: handler.player,
            rules: {
                promoteEliteSound: "UpgradeEliteYunru",
                evaElitePromoted: "EVA_EliteUnitPromoted",
            },
            veteranLevel: VeteranLevel.Elite,
        };

        handler.handleUnitPromoteSound(new UnitPromoteEvent(target, VeteranLevel.Elite));
        expect(played[0][0]).toBe("UpgradeEliteYunru");
        expect(spoken[0]).toBe("EVA_EliteUnitPromoted");
        expect(SoundKey.UpgradeEliteSound).toBeDefined();
    });
});

describe("Ares passenger promotion stays silent", () => {
    function makeTraitObject(owner: any): any {
        return {
            owner,
            rules: {
                cost: 100,
                trainable: true,
                dontScore: false,
                insignificant: false,
                veteranAbilities: new Set(),
                eliteAbilities: new Set(),
            },
            traits: { find: () => undefined, add: () => undefined, getAll: () => [] },
            veteranLevel: VeteranLevel.None,
            isTechno: () => true,
            isInfantry: () => true,
            isDestroyed: false,
            isCrashing: false,
        };
    }

    test("a passenger promoted by a transport is silent and does not flash", () => {
        const dispatched: UnitPromoteEvent[] = [];
        const gameManager: any = {
            rules: { general: { cloakDelay: 0 } },
            events: { dispatch: (event: UnitPromoteEvent) => dispatched.push(event) },
            areFriendly: () => false,
            addObjectTrait: () => undefined,
        };
        const veteranRules = {
            veteranRatio: 1,
            veteranCap: VeteranLevel.Elite,
            veteranSpeed: 1,
            veteranArmor: 1,
            veteranCombat: 1,
            veteranROF: 1,
            veteranSight: 1,
        };
        const passenger = makeTraitObject({ name: "Soviet" });
        const trait = new VeteranTrait(passenger, veteranRules);
        passenger.veteranTrait = trait;

        trait.setRankFromTransport(VeteranLevel.Veteran, gameManager, true);

        expect(dispatched).toHaveLength(1);
        expect(dispatched[0].silent).toBe(true);
        expect(dispatched[0].flash).toBe(false);
        expect(trait.getPromotionPresentation()).toEqual({ level: VeteranLevel.Veteran, flash: false });
    });

    test("the unit's own promotion is announced and may flash", () => {
        const dispatched: UnitPromoteEvent[] = [];
        const gameManager: any = {
            rules: { general: { cloakDelay: 0 } },
            events: { dispatch: (event: UnitPromoteEvent) => dispatched.push(event) },
            areFriendly: () => false,
            addObjectTrait: () => undefined,
        };
        const veteranRules = {
            veteranRatio: 1,
            veteranCap: VeteranLevel.Elite,
            veteranSpeed: 1,
            veteranArmor: 1,
            veteranCombat: 1,
            veteranROF: 1,
            veteranSight: 1,
        };
        const unit = makeTraitObject({ name: "Soviet" });
        const trait = new VeteranTrait(unit, veteranRules);
        unit.veteranTrait = trait;

        trait.setRankFromTransport(VeteranLevel.Veteran, gameManager, false);

        expect(dispatched).toHaveLength(1);
        expect(dispatched[0].silent).toBe(false);
        expect(dispatched[0].flash).toBe(true);
        expect(trait.getPromotionPresentation()).toEqual({ level: VeteranLevel.Veteran, flash: true });
    });
});
