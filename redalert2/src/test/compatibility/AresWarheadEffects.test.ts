import { describe, expect, test } from "bun:test";
import { AresWarheadEffectTrait } from "@/game/gameobject/trait/AresWarheadEffectTrait";
import { NotifyTick } from "@/game/gameobject/trait/interface/NotifyTick";
import {
    advanceAresWarheadEffectState,
    aresEffectTicks,
    areAresWeaponsDisabled,
    createAresWarheadEffectState,
    extendAresEffectTimer,
    isAresSonarRevealed,
} from "@/extensions/ares/AresWarheadEffectState";

/**
 * The Ares warhead effects that stop a unit doing what it normally does.
 *
 * Antares lets a warhead name `Sonar.Duration` and `DisableWeapons.Duration`.
 * Both timers are only ever extended, so a shorter effect that lands later
 * does not shorten a longer one already running.
 */
describe("the Ares warhead effects", () => {
    /** A unit with the effect trait. */
    function unitWithEffect(): any {
        const gameObject: any = {
            rules: {},
            attackTrait: {
                disabled: false,
                setDisabled: (value: boolean) => { gameObject.attackTrait.disabled = value; },
            },
        };
        const trait = new AresWarheadEffectTrait(gameObject);
        gameObject.trait = trait;
        return gameObject;
    }

    test("the timers only ever grow", () => {
        expect(extendAresEffectTimer(100, 50)).toBe(100);
        expect(extendAresEffectTimer(50, 100)).toBe(100);
        expect(extendAresEffectTimer(0, 0)).toBe(0);
    });

    test("a negative duration is an effect that lasts for good", () => {
        expect(extendAresEffectTimer(100, -1)).toBe(-1);
        expect(aresEffectTicks(-1)).toBe(-1);
    });

    test("a duration in seconds is worth its ticks", () => {
        expect(aresEffectTicks(2)).toBe(120);
        expect(aresEffectTicks(0)).toBe(0);
    });

    test("a unit that is revealed by the sonar says so", () => {
        const unit = unitWithEffect();
        expect(unit.trait.isRevealedBySonar()).toBe(false);
        unit.trait.revealBySonar(5);
        expect(unit.trait.isRevealedBySonar()).toBe(true);
    });

    test("a unit whose weapons are disabled says so", () => {
        const unit = unitWithEffect();
        expect(unit.trait.areWeaponsDisabled()).toBe(false);
        unit.trait.disableWeapons(5);
        expect(unit.trait.areWeaponsDisabled()).toBe(true);
    });

    test("a shorter effect does not shorten a longer one", () => {
        const unit = unitWithEffect();
        unit.trait.disableWeapons(10);
        unit.trait.disableWeapons(2);
        expect(unit.trait.captureState().disableWeaponsTicks).toBe(600);
    });

    test("the weapons are disabled while the timer runs", () => {
        const unit = unitWithEffect();
        unit.trait.disableWeapons(1);
        unit.trait[NotifyTick.onTick](unit, undefined);
        expect(unit.attackTrait.disabled).toBe(true);
    });

    test("the state survives the save container round trip", () => {
        const unit = unitWithEffect();
        unit.trait.disableWeapons(5);
        unit.trait.revealBySonar(3);
        const state = unit.trait.captureState();

        const other = unitWithEffect();
        other.trait.restoreState(state);
        expect(other.trait.captureState()).toEqual(state);
        expect(other.trait.getHash()).toBe(unit.trait.getHash());
    });

    test("two units with different timers hash differently", () => {
        const first = unitWithEffect();
        const second = unitWithEffect();
        expect(first.trait.getHash()).toBe(second.trait.getHash());
        first.trait.disableWeapons(5);
        expect(first.trait.getHash()).not.toBe(second.trait.getHash());
    });

    test("a timer of zero is not running", () => {
        const state = createAresWarheadEffectState();
        expect(areAresWeaponsDisabled(state)).toBe(false);
        expect(isAresSonarRevealed(state)).toBe(false);
        const advanced = advanceAresWarheadEffectState(state);
        expect(advanced.disableWeaponsTicks).toBe(0);
    });
});
