import { describe, expect, test } from "bun:test";
import { ObjectType } from "@/engine/type/ObjectType";
import { MovementZone } from "@/game/type/MovementZone";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { OrderType } from "@/game/order/OrderType";
import { Vector2 } from "@/game/math/Vector2";
import { CombatSquad } from "@/game/ai/thirdpartbot/builtIn/bot/logic/mission/missions/squads/combatSquad";
import { Mission } from "@/game/ai/thirdpartbot/builtIn/bot/logic/mission/mission";
import { ActionBatcher } from "@/game/ai/thirdpartbot/builtIn/bot/logic/mission/actionBatcher";

/**
 * Ares hazard behaviour in the built-in bot's combat squad.
 *
 * These are the reactions that keep the AI's own units out of harm's way:
 * an unreleased Ivan bomb's blast area, a live Firestorm wall, and an
 * AttachEffect that weakens one of the AI's own units. Each reaction is
 * bounded by a deadline, so a hazard the AI can never clear cannot stop the
 * bot from fighting.
 */

/**
 * The TechnoType name the test host resolves through the rules API.
 *
 * The rules cache is module-global and keyed by the rules API instance, so
 * a distinct name keeps this test independent of every other one.
 */
const HAZARD_TEST_TYPE = "ARESHAZARDTANK";

function unit(id: number, overrides: Record<string, unknown> = {}): any {
    return {
        id,
        type: ObjectType.Vehicle,
        name: "TANK",
        owner: "AI",
        rules: {
            cost: 500,
            harvester: false,
            isBaseDefense: false,
            isSelectableCombatant: true,
            movementZone: MovementZone.Normal,
            speed: 6,
        },
        tile: { rx: 20, ry: 20 },
        zone: ZoneType.Ground,
        primaryWeapon: {
            rules: {},
            projectileRules: { isAntiAir: false, isAntiGround: true },
            minRange: 0,
            maxRange: 5,
        },
        maxHitPoints: 100,
        hitPoints: 100,
        ammo: 1,
        isWarpedOut: false,
        ...overrides,
    };
}

/**
 * A minimal mission that owns the squad's units.
 *
 * The units are added through the base class, because the squad reads them
 * from the mission's own unit list.
 */
class TestMission extends Mission {
    constructor(ids: number[]) {
        super("test-mission", () => undefined);
        for (const id of ids) {
            this.addUnit(id);
        }
    }
    public _onAiUpdate(): any {
        return { type: "noop" };
    }
    public getGlobalDebugText(): string | undefined {
        return undefined;
    }
    public getPriority(): number {
        return 1;
    }
    public getCenterOfMass(): Vector2 | null {
        return new Vector2(20, 20);
    }
    public getMaxDistanceToCenterOfMass(): number | null {
        return 4;
    }
}

interface HostOptions {
    ownUnits?: any[];
    hostileUnits?: any[];
    tick?: number;
}

function host(options: HostOptions) {
    const ownUnits = options.ownUnits ?? [unit(1)];
    const hostileUnits = options.hostileUnits ?? [];
    const all = [...ownUnits, ...hostileUnits];
    const byId = new Map(all.map((item) => [item.id, item]));
    const currentTick = options.tick ?? 1000;
    const orders: any[] = [];
    const game: any = {
        getCurrentTick: () => currentTick,
        getUnitData: (id: number) => byId.get(id),
        getVisibleUnits: (playerName: string, relation: string, filter = () => true) =>
            (relation === "self" ? ownUnits : hostileUnits)
                .filter((item) => filter(item.rules))
                .map((item) => item.id),
        getGameObjectData: (id: number) => {
            const found = byId.get(id);
            if (!found) {
                return undefined;
            }
            return {
                id: found.id,
                name: HAZARD_TEST_TYPE,
                type: found.type,
                rules: found.rules,
                tile: found.tile,
            };
        },
        getGeneralRules: () => ({}),
        getPlayers: () => ["AI", "Enemy"],
        getPlayerData: (name: string) => ({
            name,
            isCombatant: true,
            isAi: name === "AI",
            startLocation: { x: 5, y: 5 },
            power: { isLowPower: false },
        }),
        areAlliedPlayers: () => false,
        mapApi: {
            getTile: (x: number, y: number) => ({ x, y, rx: x, ry: y }),
            getTileZone: () => ZoneType.Ground,
            getObjectsOnTile: () => [],
            getRealMapSize: () => ({ width: 64, height: 64 }),
        },
        rulesApi: {
            getWarhead: () => ({ cellSpread: 3 }),
            aircraftRules: new Map(),
            buildingRules: new Map(),
            infantryRules: new Map(),
            vehicleRules: new Map([[HAZARD_TEST_TYPE, {
                name: HAZARD_TEST_TYPE,
                isSelectableCombatant: true,
                movementZone: MovementZone.Normal,
                speed: 6,
                cost: 500,
                harvester: false,
                isBaseDefense: false,
            }]]),
        },
    };
    const actionBatcher = new ActionBatcher();
    const context: any = {
        game,
        actionBatcher,
        player: {
            name: "AI",
            actions: {
                orderUnits: function (unitIds: any[], orderType: any, ...rest: any[]) {
                    // The real API takes (unitIds, orderType, targetId) for a
                    // target order and (unitIds, orderType, x, y) for a move.
                    const isPoint = rest.length >= 2;
                    orders.push({
                        unitIds,
                        orderType,
                        target: isPoint ? undefined : rest[0],
                        x: isPoint ? rest[0] : undefined,
                        y: isPoint ? rest[1] : undefined,
                    });
                },
            },
        },
        matchAwareness: {
            getHostilesNearPoint: (x: number, y: number, radius: number) =>
                hostileUnits
                    .filter((item) => Math.hypot(item.tile.rx - x, item.tile.ry - y) <= radius)
                    .map((item) => ({ unitId: item.id, x: item.tile.rx, y: item.tile.ry })),
            getHostilesNearPoint2d: (point: Vector2, radius: number) =>
                context.matchAwareness.getHostilesNearPoint(point.x, point.y, radius),
            getSectorCache: () => ({ getCell: () => undefined }),
        },
    };
    const mission = new TestMission(ownUnits.map((item) => item.id));
    const squad = new CombatSquad(new Vector2(2, 2), new Vector2(40, 40), 15, false);
    return { game, context, actionBatcher, mission, squad, orders, ownUnits, hostileUnits };
}

function runSquad(host: ReturnType<typeof host>) {
    // The squad starts in Gathering; the hazard behaviour only applies once
    // it is advancing on the target.
    (host.squad as any).state = 1;
    host.squad.onAiUpdate(host.context as any, host.mission as any, () => undefined);
    host.actionBatcher.resolve(host.context.player.actions);
}

describe("Ares hazard behaviour in the combat squad", () => {
    test("the AI moves its unit out of an unreleased bomb's blast area", () => {
        const bombCarrier = unit(2, {
            owner: "Enemy",
            tile: { rx: 21, ry: 20 },
            tntCharge: {
                hasCharge: true,
                ticksLeft: 100,
                deathBomb: false,
                canBeDisarmed: false,
                warhead: "IvanBomb",
            },
        });
        const h = host({ hostileUnits: [bombCarrier] });

        runSquad(h);

        // The unit is ordered somewhere AWAY from the bomb, not onto it.
        const move = h.orders.find((order) => order.orderType === OrderType.AttackMove);
        expect(move).toBeDefined();
        const bombX = bombCarrier.tile.rx;
        expect(Math.hypot(move.x - bombX, move.y - bombCarrier.tile.ry)).toBeGreaterThan(1.5);
    });

    test("a unit with no bomb is ordered onto its target as usual", () => {
        const enemy = unit(2, { owner: "Enemy", tile: { rx: 22, ry: 20 } });
        const h = host({ hostileUnits: [enemy] });

        runSquad(h);

        // The squad attacks the enemy; no avoidance move was issued.
        const attack = h.orders.find((order) => order.orderType === OrderType.Attack);
        expect(attack).toBeDefined();
        expect(attack.target).toBe(2);
    });

    test("a live Firestorm wall is destroyed rather than walked into", () => {
        // The wall sits right next to our unit, so it is in the way, and it
        // is FARTHER from us than the enemy. The ordinary target weighting
        // would therefore pick the enemy, so only the live-wall reaction can
        // make the AI shoot the wall instead.
        const wall = unit(2, {
            owner: "Enemy",
            type: ObjectType.Building,
            tile: { rx: 21, ry: 20 },
            rules: {
                cost: 100,
                harvester: false,
                isBaseDefense: false,
                firestormWall: true,
            },
        });
        // The enemy is much CLOSER than the wall, so the ordinary target
        // weighting would clearly pick it. Only the live-wall reaction makes
        // the AI shoot the wall instead.
        const enemy = unit(3, { owner: "Enemy", tile: { rx: 20, ry: 20 } });
        const h = host({ hostileUnits: [wall, enemy] });
        // The enemy house has an active firestorm, so the wall is a hazard.
        h.context.game.getPlayerData = (name: string) => ({
            name,
            isCombatant: true,
            isAi: name === "AI",
            startLocation: { x: 5, y: 5 },
            power: { isLowPower: false },
            aresFirestormActive: name === "Enemy",
        });

        runSquad(h);

        const attack = h.orders.find((order) => order.orderType === OrderType.Attack);
        expect(attack).toBeDefined();
        expect(attack.target).toBe(2);
    });

    test("an INACTIVE Firestorm wall is not treated as a hazard", () => {
        // The wall is FURTHER away than the enemy, so the ordinary target
        // weighting picks the enemy. An active wall would override that.
        const wall = unit(2, {
            owner: "Enemy",
            type: ObjectType.Building,
            tile: { rx: 26, ry: 20 },
            rules: {
                cost: 100,
                harvester: false,
                isBaseDefense: false,
                firestormWall: true,
            },
        });
        const enemy = unit(3, { owner: "Enemy", tile: { rx: 22, ry: 20 } });
        const h = host({ hostileUnits: [wall, enemy] });
        h.context.game.getPlayerData = (name: string) => ({
            name,
            isCombatant: true,
            isAi: name === "AI",
            startLocation: { x: 5, y: 5 },
            power: { isLowPower: false },
            aresFirestormActive: false,
        });

        runSquad(h);

        // The AI shoots at the real target, not at the inert wall.
        const attacks = h.orders.filter((order) => order.orderType === OrderType.Attack);
        expect(attacks.length).toBeGreaterThan(0);
        expect(attacks.some((order) => order.target === 3)).toBe(true);
    });

    test("a weakened own unit is pulled back to the rally point", () => {
        const weakened = unit(1, {
            aresAttachEffect: {
                weakened: true,
                armorMultiplier: 0.5,
                firepowerMultiplier: 1,
                rofMultiplier: 1,
            },
        });
        const enemy = unit(2, { owner: "Enemy", tile: { rx: 22, ry: 20 } });
        const h = host({ ownUnits: [weakened], hostileUnits: [enemy] });

        runSquad(h);

        // The unit is sent home instead of attacking.
        const move = h.orders.find((order) => order.orderType === OrderType.AttackMove);
        expect(move).toBeDefined();
        expect(move.x).toBe(2);
        expect(move.y).toBe(2);
    });

    test("an unweakened own unit attacks as usual", () => {
        const strong = unit(1, {
            aresAttachEffect: {
                weakened: false,
                armorMultiplier: 1,
                firepowerMultiplier: 1,
                rofMultiplier: 1,
            },
        });
        const enemy = unit(2, { owner: "Enemy", tile: { rx: 22, ry: 20 } });
        const h = host({ ownUnits: [strong], hostileUnits: [enemy] });

        runSquad(h);

        const attack = h.orders.find((order) => order.orderType === OrderType.Attack);
        expect(attack).toBeDefined();
        expect(attack.target).toBe(2);
    });

    test("a hazard reaction gives up after its deadline so the bot keeps fighting", () => {
        // A death bomb never expires on its own: it detonates with its
        // victim. The AI must not refuse to fight forever because of it.
        const bombCarrier = unit(2, {
            owner: "Enemy",
            tile: { rx: 21, ry: 20 },
            tntCharge: {
                hasCharge: true,
                ticksLeft: 0,
                deathBomb: true,
                canBeDisarmed: false,
                warhead: "IvanBomb",
            },
        });
        const h = host({ hostileUnits: [bombCarrier] });

        // First pass: the AI avoids the blast area.
        runSquad(h);
        expect(h.orders.find((order) => order.orderType === OrderType.AttackMove)).toBeDefined();

        // Later pass, past the deadline: the AI stops avoiding and fights.
        h.context.game.getCurrentTick = () => 1000 + 5000;
        h.orders.length = 0;
        runSquad(h);
        const attack = h.orders.find((order) => order.orderType === OrderType.Attack);
        expect(attack).toBeDefined();
        expect(attack.target).toBe(2);
    });
});
