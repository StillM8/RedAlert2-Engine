import { describe, expect, test } from "bun:test";
import { LandType } from "@/game/type/LandType";
import { ObjectType } from "@/engine/type/ObjectType";
import { SuperWeaponStatus } from "@/game/SuperWeapon";
import { SuperWeaponType } from "@/game/type/SuperWeaponType";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { SuperweaponOfficer } from "@/game/ai/thirdpartbot/builtIn/bot/logic/superweapons";
import {
    AttackMission,
    AttackMissionState,
} from "@/game/ai/thirdpartbot/builtIn/bot/logic/mission/missions/attackMission";
import { Vector2 } from "@/game/math/Vector2";

/**
 * Ares superweapon AI behaviour in the built-in bot's superweapon officer.
 *
 * Two behaviours are covered here:
 *  - the two-stage `SW.PostDependent` pair: the AI fires the SOURCE and its
 *    DEPENDENT together, because the dependent has no effect of its own;
 *  - the presentation preference: when several weapons are ready, the AI
 *    considers the one whose presentation the content actually authored first.
 */

function unit(
    id: string,
    owner: string,
    type: ObjectType,
    rx: number,
    ry: number,
    rules: Record<string, unknown> = {},
): any {
    return {
        id,
        owner,
        type,
        name: String(rules.name ?? id),
        tile: { rx, ry },
        maxHitPoints: 100,
        hitPoints: 100,
        rules: { name: id, cost: 100, ...rules },
        primaryWeapon: undefined,
    };
}

/**
 * A host whose superweapon list and units are supplied by the test.
 *
 * The attack mission the officer reads for a chronoshift candidate is
 * supplied through `missions`.
 */
function host(options: {
    superWeapons: any[];
    units?: any[];
    missions?: any[];
    ownStart?: { x: number; y: number };
    enemyStart?: { x: number; y: number };
}) {
    const ownStart = options.ownStart ?? { x: 5, y: 5 };
    const enemyStart = options.enemyStart ?? { x: 40, y: 40 };
    const units = options.units ?? [];
    const actions: any[] = [];
    const byId = new Map(units.map((item) => [item.id, item]));
    const plannedTargets: Array<{
        playerName: string;
        kind: "offensive" | "defensive";
        cell?: { x: number; y: number };
    }> = [];
    const game: any = {
        getCurrentTick: () => 1000,
        getAllSuperWeaponData: () => options.superWeapons,
        getPlayers: () => ["AI", "Enemy"],
        getPlayerData: (name: string) => ({
            name,
            isCombatant: true,
            isAi: name === "AI",
            startLocation: name === "AI" ? ownStart : enemyStart,
            power: { isLowPower: false },
        }),
        areAlliedPlayers: () => false,
        getVisibleUnits: (playerName: string, relation: string, filter = () => true) => units
            .filter((item) => {
                if (!filter(item.rules)) return false;
                if (relation === "self") return item.owner === playerName;
                return item.owner !== playerName;
            })
            .map((item) => item.id),
        getAllUnits: () => units.map((item) => item.id),
        getUnitData: (id: string) => byId.get(id),
        generateRandomInt: () => 0,
        mapApi: {
            getTile: (x: number, y: number) => ({ x, y, rx: x, ry: y, landType: LandType.Clear }),
            getTileZone: () => ZoneType.Ground,
            getObjectsOnTile: () => [],
            getRealMapSize: () => ({ width: 64, height: 64 }),
        },
        isSuperWeaponEffectActive: () => false,
        // The officer tells the player where the AI is aiming. The test
        // records it so the plan can be checked.
        setAresSuperWeaponPlannedTarget: (
            playerName: string,
            kind: "offensive" | "defensive",
            cell: { x: number; y: number } | undefined,
        ) => {
            plannedTargets.push({ playerName, kind, cell });
        },
    };
    const context: any = {
        game,
        player: {
            name: "AI",
            actions: {
                activateSuperWeapon: (...args: any[]) => actions.push(args),
            },
        },
        matchAwareness: {
            getMainRallyPoint: () => ({ x: 2, y: 2 }),
        },
    };
    const missionController: any = {
        getMissions: () => options.missions ?? [],
    };
    const officer = new SuperweaponOfficer({ difficultyId: "normal" } as any);
    officer.onAiUpdate(context, missionController, () => undefined);
    return { actions, officer, plannedTargets };
}

/**
 * A chronoshift-eligible attacking squad.
 *
 * The officer reads a REAL AttackMission instance (it checks the class), so
 * the test builds one and drives it into the Attacking state.
 */
function attackingMission(units: any[]): AttackMission {
    const mission = new AttackMission(
        "attack_test",
        1,
        new Vector2(2, 2),
        new Vector2(40, 40),
        15,
        { composition: {}, minimumUnits: 1, maximumUnits: 8 },
        () => undefined,
    );
    for (const unit of units) {
        mission.addUnit(unit.id);
    }
    // The officer only accepts a mission in the Attacking state, and reads
    // its attack area as the chronoshift destination.
    (mission as any).state = AttackMissionState.Attacking;
    (mission as any).attackArea = new Vector2(40, 40);
    (mission as any).updateCenterOfMass = () => undefined;
    (mission as any).centerOfMass = new Vector2(20, 20);
    (mission as any).maxDistanceToCenterOfMass = 4;
    return mission;
}

describe("Ares superweapon AI behaviour", () => {
    test("a source with a PostDependent fires the pair, not the source alone", () => {
        const tanks = [
            unit("t1", "AI", ObjectType.Vehicle, 20, 20),
            unit("t2", "AI", ObjectType.Vehicle, 21, 20),
            unit("t3", "AI", ObjectType.Vehicle, 22, 20),
            unit("t4", "AI", ObjectType.Vehicle, 23, 20),
            unit("t5", "AI", ObjectType.Vehicle, 24, 20),
        ];
        const { actions } = host({
            units: tanks,
            missions: [attackingMission(tanks)],
            superWeapons: [
                {
                    playerName: "AI",
                    index: 0,
                    name: "ChronoSphereSpecial",
                    type: SuperWeaponType.ChronoSphere,
                    typeId: "ChronoSphere",
                    status: SuperWeaponStatus.Ready,
                    ares: { swPostDependent: "ChronoWarpSpecial" },
                },
                {
                    playerName: "AI",
                    index: 1,
                    name: "ChronoWarpSpecial",
                    type: SuperWeaponType.ChronoWarp,
                    typeId: "ChronoWarp",
                    status: SuperWeaponStatus.Ready,
                    ares: { extensionType: "ChronoWarp" },
                },
            ],
        });

        // The source AND the dependent are activated: two actions.
        expect(actions.length).toBeGreaterThanOrEqual(2);
        expect(actions[0][0]).toBe("ChronoSphereSpecial");
        expect(actions[1][0]).toBe("ChronoWarpSpecial");
        // The source cell comes first, the destination second.
        expect(actions[0][1]).toEqual({ rx: 20, ry: 20 });
        expect(actions[1][1]).toEqual({ rx: 40, ry: 40 });
    });

    test("a dependent never fires on its own", () => {
        const { actions } = host({
            superWeapons: [
                {
                    playerName: "AI",
                    index: 1,
                    name: "ChronoWarpSpecial",
                    type: SuperWeaponType.ChronoWarp,
                    typeId: "ChronoWarp",
                    status: SuperWeaponStatus.Ready,
                    ares: { extensionType: "ChronoWarp" },
                },
            ],
        });

        expect(actions).toHaveLength(0);
    });

    test("the pair is not fired when the dependent is not ready", () => {
        const tanks = [
            unit("t1", "AI", ObjectType.Vehicle, 20, 20),
            unit("t2", "AI", ObjectType.Vehicle, 21, 20),
            unit("t3", "AI", ObjectType.Vehicle, 22, 20),
            unit("t4", "AI", ObjectType.Vehicle, 23, 20),
            unit("t5", "AI", ObjectType.Vehicle, 24, 20),
        ];
        const { actions } = host({
            units: tanks,
            missions: [attackingMission(tanks)],
            superWeapons: [
                {
                    playerName: "AI",
                    index: 0,
                    name: "ChronoSphereSpecial",
                    type: SuperWeaponType.ChronoSphere,
                    typeId: "ChronoSphere",
                    status: SuperWeaponStatus.Ready,
                    ares: { swPostDependent: "ChronoWarpSpecial" },
                },
                {
                    playerName: "AI",
                    index: 1,
                    name: "ChronoWarpSpecial",
                    type: SuperWeaponType.ChronoWarp,
                    typeId: "ChronoWarp",
                    status: SuperWeaponStatus.NotReady,
                    ares: { extensionType: "ChronoWarp" },
                },
            ],
        });

        // The source alone would be useless, so nothing fires.
        expect(actions).toHaveLength(0);
    });

    test("a content with no PostDependent keeps the ordinary single-weapon path", () => {
        const { actions } = host({
            superWeapons: [
                {
                    playerName: "AI",
                    index: SuperWeaponType.MultiMissile,
                    name: "MultiMissile",
                    type: SuperWeaponType.MultiMissile,
                    typeId: "MultiMissile",
                    status: SuperWeaponStatus.Ready,
                    ares: { swAITargeting: "MultiMissile" },
                },
            ],
            units: [unit("enemy", "Enemy", ObjectType.Building, 12, 12, { cost: 5000 })],
        });

        expect(actions).toHaveLength(1);
        expect(actions[0][0]).toBe("MultiMissile");
    });

    test("the AI prefers the ready weapon whose presentation is authored", () => {
        // Both weapons target the same enemy cluster, so the ORDER in which
        // the officer considers them decides which one fires.
        const { actions } = host({
            units: [unit("enemy", "Enemy", ObjectType.Building, 12, 12, { cost: 5000 })],
            superWeapons: [
                {
                    playerName: "AI",
                    index: 0,
                    name: "PlainStrike",
                    typeId: "GenericWarhead",
                    status: SuperWeaponStatus.Ready,
                    ares: { extensionType: "GenericWarhead", swAITargeting: "Offensive" },
                },
                {
                    playerName: "AI",
                    index: 1,
                    name: "ShowyStrike",
                    typeId: "GenericWarhead",
                    status: SuperWeaponStatus.Ready,
                    ares: {
                        extensionType: "GenericWarhead",
                        swAITargeting: "Offensive",
                        swShowCameo: true,
                        swAnimation: "GAFSDF_A",
                        swAnimationVisibility: "all",
                    },
                },
            ],
        });

        // Both ready weapons fire; the preferred one goes FIRST.
        expect(actions.length).toBeGreaterThanOrEqual(1);
        expect(actions[0][0]).toBe("ShowyStrike");
    });

    test("a hidden weapon is not preferred over a visible one", () => {
        const { actions } = host({
            units: [unit("enemy", "Enemy", ObjectType.Building, 12, 12, { cost: 5000 })],
            superWeapons: [
                {
                    playerName: "AI",
                    index: 0,
                    name: "HiddenStrike",
                    typeId: "GenericWarhead",
                    status: SuperWeaponStatus.Ready,
                    ares: {
                        extensionType: "GenericWarhead",
                        swAITargeting: "Offensive",
                        swShowCameo: false,
                    },
                },
                {
                    playerName: "AI",
                    index: 1,
                    name: "VisibleStrike",
                    typeId: "GenericWarhead",
                    status: SuperWeaponStatus.Ready,
                    ares: {
                        extensionType: "GenericWarhead",
                        swAITargeting: "Offensive",
                        swShowCameo: true,
                    },
                },
            ],
        });

        expect(actions.length).toBeGreaterThanOrEqual(1);
        expect(actions[0][0]).toBe("VisibleStrike");
    });

    test("a content with no authored presentation keeps the ordinary order", () => {
        const { actions } = host({
            units: [unit("enemy", "Enemy", ObjectType.Building, 12, 12, { cost: 5000 })],
            superWeapons: [
                {
                    playerName: "AI",
                    index: 0,
                    name: "FirstStrike",
                    typeId: "GenericWarhead",
                    status: SuperWeaponStatus.Ready,
                    ares: { extensionType: "GenericWarhead", swAITargeting: "Offensive" },
                },
                {
                    playerName: "AI",
                    index: 1,
                    name: "SecondStrike",
                    typeId: "GenericWarhead",
                    status: SuperWeaponStatus.Ready,
                    ares: { extensionType: "GenericWarhead", swAITargeting: "Offensive" },
                },
            ],
        });

        expect(actions.length).toBeGreaterThanOrEqual(1);
        expect(actions[0][0]).toBe("FirstStrike");
    });
});
