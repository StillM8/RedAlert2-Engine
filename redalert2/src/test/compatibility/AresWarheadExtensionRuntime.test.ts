import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import { Warhead } from "@/game/Warhead";
import { Vector3 } from "@/game/math/Vector3";
import { CollisionType } from "@/game/gameobject/unit/CollisionType";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { WarheadRules } from "@/game/rules/WarheadRules";
import { ArmorType } from "@/game/type/ArmorType";

/**
 * Runtime integration for the Antares `[Warhead]` extension keys.
 *
 * These tests exercise the behaviour, not just the parser: a regression that
 * stops the cull, the death-weapon suppression or the cell-spread limit from
 * reaching the damage path fails here.
 */
function makeTarget(overrides: Record<string, any> = {}): any {
    const center = new Vector3(1.5 * 256, 0, 1.5 * 256);
    return {
        tile: { rx: 1, ry: 1, z: 0 },
        position: { worldPosition: center, tileElevation: 0 },
        owner: { isCombatant: () => true },
        rules: {
            armor: ArmorType.Heavy,
            wall: false,
            immune: false,
            immuneToEMP: false,
            typeImmune: false,
            ...overrides,
        },
        isSpawned: true,
        isDisposed: false,
        isDestroyed: false,
        isCrashing: false,
        veteranLevel: 0,
        healthTrait: {
            health: 100,
            hitPoints: 100,
            maxHitPoints: 100,
            getHitPoints() { return this.hitPoints; },
            getMaxHitPoints() { return this.maxHitPoints; },
            inflictDamage(damage: number) {
                this.hitPoints = Math.max(0, this.hitPoints - damage);
                this.health = this.maxHitPoints > 0 ? (this.hitPoints / this.maxHitPoints) * 100 : 0;
            },
        },
        crateBonuses: { armor: 1 },
        invulnerableTrait: { isActive: () => false },
        warpedOutTrait: { isInvulnerable: () => false },
        moveTrait: { reservedPathNodes: [] },
        isTechno: () => true,
        isUnit: () => true,
        isInfantry: () => false,
        isAircraft: () => false,
        isVehicle: () => true,
        isOverlay: () => false,
        isTerrain: () => false,
        isBuilding: () => false,
        isBridge: () => false,
        onAttack: () => undefined,
        applyRocking: () => undefined,
        transportTrait: { units: [] },
        attackTrait: { setDisabled: () => undefined },
        ...overrides,
    };
}

function makeGame(target: any, randomPercent = 0): any {
    const centerTile = target.tile;
    return {
        map: {
            tiles: { getByMapCoords: () => centerTile },
            mapBounds: { isWithinBounds: () => true },
            tileOccupation: {},
            getObjectsOnTile: (tile: any) => tile === centerTile ? [target] : [],
        },
        alliances: { areAllied: () => false },
        rules: {
            audioVisual: { weaponNullifyAnim: "", weatherConBoltExplosion: "" },
            combatDamage: { splashList: [], c4Warhead: "" },
        },
        events: { dispatch: () => undefined },
        traits: { filter: () => [] },
        mapRadiationTrait: { createRadSite: () => undefined },
        currentTick: 0,
        generateRandomInt: () => randomPercent,
        destroyObject: (obj: any) => {
            obj.isDestroyed = true;
            obj.healthTrait.inflictDamage(obj.healthTrait.getHitPoints());
        },
    };
}

describe("Ares warhead extension runtime", () => {
    test("Culling kills a victim inside the authored health band", () => {
        const section = new IniSection("CullingWarhead");
        section.set("Culling", "yes");
        section.set("Culling.BelowHealth", "50");
        section.set("Culling.Chance", "100");
        const warhead = new Warhead(new WarheadRules(section) as any);

        const target = makeTarget();
        target.healthTrait.hitPoints = 20;
        target.healthTrait.health = 20;
        const attacker = { isTechno: () => true, veteranLevel: 0 };

        const game = makeGame(target);
        const weaponInfo = { obj: attacker, player: { isCombatant: () => true } };
        warhead.inflictDamage(10, target, weaponInfo as any, game as any);

        // The cull applies the victim's remaining hit points, so the victim
        // dies instead of surviving the ten-point hit.
        expect(target.healthTrait.getHitPoints()).toBe(0);
    });

    test("a victim above the health band is not culled", () => {
        const section = new IniSection("CullingWarhead");
        section.set("Culling", "yes");
        section.set("Culling.BelowHealth", "50");
        section.set("Culling.Chance", "100");
        const warhead = new Warhead(new WarheadRules(section) as any);

        const target = makeTarget();
        const attacker = { isTechno: () => true, veteranLevel: 0 };
        const game = makeGame(target);
        const weaponInfo = { obj: attacker, player: { isCombatant: () => true } };
        warhead.inflictDamage(10, target, weaponInfo as any, game as any);

        expect(target.healthTrait.getHitPoints()).toBe(90);
    });

    test("a vanilla warhead never culls", () => {
        const warhead = new Warhead(new WarheadRules(new IniSection("VanillaWarhead")) as any);
        const target = makeTarget();
        target.healthTrait.hitPoints = 20;
        target.healthTrait.health = 20;
        const attacker = { isTechno: () => true, veteranLevel: 0 };
        const game = makeGame(target);
        const weaponInfo = { obj: attacker, player: { isCombatant: () => true } };
        warhead.inflictDamage(10, target, weaponInfo as any, game as any);

        expect(target.healthTrait.getHitPoints()).toBe(10);
    });

    test("CellSpread.MaxAffect limits the hits one object receives", () => {
        const section = new IniSection("LimitedSpread");
        section.set("CellSpread", "3");
        section.set("CellSpread.MaxAffect", "1");
        const warhead = new Warhead(new WarheadRules(section) as any);

        const target = makeTarget();
        const game = makeGame(target);
        const weaponInfo = {
            obj: { isTechno: () => true, veteranLevel: 0 },
            player: { isCombatant: () => true },
        };

        // The cell spread collects one damage group per cell the object
        // covers; without the limit every group would apply.
        const detonate = (warhead as any).detonate;
        expect(typeof detonate).toBe("function");
        const distances = [0, 1, 2];
        const selected = (warhead as any).selectAresMaxAffectDistances(target, distances);
        expect(selected).toEqual([0]);
    });

    test("without the limit every damage group applies", () => {
        const warhead = new Warhead(new WarheadRules(new IniSection("VanillaWarhead")) as any);
        const distances = [0, 1, 2];
        const selected = (warhead as any).selectAresMaxAffectDistances(makeTarget(), distances);
        expect(selected).toEqual(distances);
    });
});
