import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import { ProductionTrait } from "@/game/trait/ProductionTrait";
import { ProductionQueue, QueueStatus, QueueType } from "@/game/player/production/ProductionQueue";
import { parseAresTypeEditingRules } from "@/extensions/ares/AresAntaresTypeRules";

/**
 * The parsed Antares payload for one type.
 */
function aresType(values: Record<string, string>): any {
    const section = new IniSection("TANK");
    for (const [key, value] of Object.entries(values)) {
        section.set(key, value);
    }
    return parseAresTypeEditingRules(section);
}

/**
 * A production trait wired to a general rules object, plus a queue that
 * builds one item.
 */
function makeProduction(aresAntaresType: any, cost: number = 1000) {
    const rules = { name: "TANK", cost, buildTimeMultiplier: 1, wall: false, aresAntaresType };
    const queue = new ProductionQueue(QueueType.Vehicle, 10, 10);
    queue.push(rules, 1, cost);
    const player: any = {
        credits: 100000,
        production: {
            getFactoryTypeForQueueType: () => 0,
            hasOperationalFactory: () => true,
            getFactoryCount: () => 1,
            buildSpeedModifier: 1,
            getQueue: () => queue,
        },
    };
    const trait: any = Object.create(ProductionTrait.prototype);
    // The retail [General] BuildSpeed of .7 minutes for 1000 credits, which
    // is the scale the engine's own build speed is derived from.
    trait.baseBuildSpeed = 1000 / (60 * 0.7 * 15);
    trait.speedCheat = { value: false };
    trait.rules = {
        general: { multipleFactory: 1, wallBuildSpeedCoefficient: 1, buildSpeed: 0.7 },
    };
    const gameState: any = { events: { dispatch: () => { } }, rules: trait.rules };
    return { trait, queue, player, gameState };
}

/**
 * How many ticks the queue takes to finish the item.
 */
function ticksToBuild(trait: any, queue: any, player: any, gameState: any): number {
    let ticks = 0;
    while (queue.status !== QueueStatus.Ready && ticks < 100000) {
        trait.tickQueue(queue, player, gameState);
        ticks++;
    }
    return ticks;
}

describe("the Ares per-type build time", () => {
    test("a type without BuildTime keys builds at the global speed", () => {
        const { trait, queue, player, gameState } = makeProduction(undefined);
        // The retail BuildSpeed of .7 minutes for 1000 credits is over 590
        // ticks at the base tick rate.
        expect(ticksToBuild(trait, queue, player, gameState)).toBeGreaterThan(590);
    });

    test("BuildTime.Speed replaces the global build speed for that type", () => {
        // The global speed builds 1000 credits in under 600 ticks, so a type
        // that takes three times as long to build needs three times them.
        const fast = makeProduction(undefined);
        const fastTicks = ticksToBuild(fast.trait, fast.queue, fast.player, fast.gameState);
        const slow = makeProduction(aresType({ "BuildTime.Speed": "2.1" }));
        const slowTicks = ticksToBuild(slow.trait, slow.queue, slow.player, slow.gameState);
        expect(slowTicks).toBeGreaterThan(fastTicks * 2);
    });

    test("BuildTime.Cost makes the build time as if the item cost that much", () => {
        // The item costs 1000 but is built as if it cost 2000, so it takes
        // twice as long.
        const plain = makeProduction(undefined);
        const plainTicks = ticksToBuild(plain.trait, plain.queue, plain.player, plain.gameState);
        const doubled = makeProduction(aresType({ "BuildTime.Cost": "2000" }));
        const doubledTicks = ticksToBuild(doubled.trait, doubled.queue, doubled.player, doubled.gameState);
        expect(doubledTicks).toBeGreaterThan(plainTicks);
    });

    test("BuildTime.MultipleFactory changes the per-extra-factory penalty", () => {
        const general = {
            multipleFactory: 1,
            wallBuildSpeedCoefficient: 1,
        };
        const makeTwoFactories = (aresAntaresType: any) => {
            const { trait, queue, player, gameState } = makeProduction(aresAntaresType);
            trait.rules = { general };
            player.production.getFactoryCount = () => 2;
            return { trait, queue, player, gameState };
        };
        // The global MultipleFactory of 1 means no penalty for a second
        // factory; an authored 2 makes the second factory halve the build
        // speed, so the build takes twice as long.
        const plain = makeTwoFactories(undefined);
        const plainTicks = ticksToBuild(plain.trait, plain.queue, plain.player, plain.gameState);
        const penalised = makeTwoFactories(aresType({ "BuildTime.MultipleFactory": "2" }));
        const penalisedTicks = ticksToBuild(penalised.trait, penalised.queue, penalised.player, penalised.gameState);
        expect(penalisedTicks).toBeGreaterThan(plainTicks);
    });
});
