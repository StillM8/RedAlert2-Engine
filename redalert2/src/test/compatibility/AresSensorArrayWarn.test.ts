import { describe, expect, test } from "bun:test";
import { SharedDetectCloakTrait } from "@/game/trait/SharedDetectCloakTrait";
import { RadarEventType } from "@/game/rules/general/RadarRules";
import { EventType } from "@/game/event/EventType";

/**
 * The Antares `SensorArray.Warn` key.
 *
 * Ares lets a sensor array announce the units it detects. The announcement
 * is on unless the content turns it off.
 */

/** What the world recorded. */
interface Recorded {
    voices: string[];
    radarEvents: Array<{ type: RadarEventType; owner: any }>;
}

/**
 * A world with one sensor array and one hidden unit.
 *
 * The world is a stub, because the trait only needs the tile distance, the
 * alliances, the radar trait and the event bus.
 */
function worldWithSensor(sensorArrayWarn: boolean | undefined): {
    game: any;
    recorded: Recorded;
    sensor: any;
    target: any;
} {
    const recorded: Recorded = { voices: [], radarEvents: [] };
    // The engine also puts a reveal event on the radar when a cloaked unit
    // is uncovered, so the events are recorded by type.
    const player = { name: "Owner", playerListIndex: 0 };
    const enemy = { name: "Enemy", playerListIndex: 1 };

    const sensor = {
        owner: player,
        tile: { rx: 5, ry: 5 },
        rules: {
            sensorsSight: 8,
            sensorArray: true,
            ...(sensorArrayWarn === undefined ? {} : { sensorArrayWarn }),
        },
        isBuilding: () => true,
        isTechno: () => true,
        poweredTrait: { isPoweredOn: () => true },
    };
    const target = {
        owner: enemy,
        tile: { rx: 6, ry: 5 },
        position: { worldPosition: { x: 0, y: 0, z: 0 } },
        isTechno: () => true,
        isBuilding: () => false,
        isUnit: () => true,
        cloakableTrait: {
            isCloaked: () => true,
            uncloak: () => { },
        },
    };

    const game: any = {
        map: {
            // The range helper resolves the tiles of an object through the
            // tile occupation, so the stub answers with the object's own
            // tile.
            tileOccupation: {
                // The range helper resolves the tiles of an object through
                // the tile occupation, so the stub answers with the
                // object's own tile.
                calculateTilesForGameObject: (obj: any) => [obj.tile ?? obj],
            },
        },
        alliances: { getAllies: () => [] },
        traits: {
            get: () => ({
                addEventForPlayer: (type: RadarEventType, owner: any) => {
                    recorded.radarEvents.push({ type, owner });
                },
            }),
        },
        events: {
            dispatch: (event: any) => {
                if (event?.type === EventType.TriggerSoundFx) {
                    recorded.voices.push(event.soundId);
                }
            },
        },
        areFriendly: (left: any, right: any) => left.owner === right.owner,
    };

    return { game, recorded, sensor, target };
}

/** The trait's private detector set, which the test drives directly. */
function detectorsOf(trait: SharedDetectCloakTrait): Set<any> {
    return (trait as unknown as { detectors: Set<any> }).detectors;
}

describe("SensorArray.Warn", () => {
    test("the sensor array announces what it detects", () => {
        const { game, recorded, sensor, target } = worldWithSensor(undefined);
        const trait = new SharedDetectCloakTrait();

        detectorsOf(trait).add(sensor);
        (trait as unknown as { detect(o: any, g: any): void }).detect(target, game);

        expect(recorded.voices.length).toBe(1);
        expect(recorded.voices[0]).toBe("EVA_CloakedUnitDetected");
        // The announcement puts the detection on the radar. The engine also
        // puts its own reveal event there, because the unit was uncovered.
        const announced = recorded.radarEvents.filter((event) =>
            event.type === RadarEventType.EnemyObjectSensed);
        expect(announced.length).toBe(1);
        expect(announced[0].owner).toBeDefined();
    });

    test("a sensor array that warns nothing stays quiet", () => {
        const { game, recorded, sensor, target } = worldWithSensor(false);
        const trait = new SharedDetectCloakTrait();

        detectorsOf(trait).add(sensor);
        (trait as unknown as { detect(o: any, g: any): void }).detect(target, game);

        // No voice, and no announcement on the radar. The engine's own
        // reveal event is a different thing and still happens, because the
        // unit was uncovered.
        expect(recorded.voices.length).toBe(0);
        expect(recorded.radarEvents.filter((event) =>
            event.type === RadarEventType.EnemyObjectSensed).length).toBe(0);
    });
});
