import { describe, expect, spyOn, test } from 'bun:test';
import { AresFirestormWallStateChangeEvent } from '@/game/event/AresFirestormWallStateChangeEvent';
import { EventType } from '@/game/event/EventType';
import { FirestormWallFxHandler } from '@/engine/renderable/fx/handler/FirestormWallFxHandler';
import { TriggerActionFxHandler } from '@/engine/renderable/fx/handler/TriggerActionFxHandler';
import { PaletteType } from '@/engine/type/PaletteType';
import { TriggerAnimEvent } from '@/game/event/TriggerAnimEvent';
import { Building } from '@/engine/renderable/entity/Building';
import { DamageType } from '@/engine/renderable/entity/building/DamageType';

function createGame() {
    const events: Array<{ type: EventType; handler: (event: any) => void }> = [];
    return {
        rules: {
            audioVisual: {
                firestormActiveAnim: "GAFSDF_A",
                firestormIdleAnim: "FSIDLE",
            },
        },
        events: {
            subscribe: (type: EventType, handler: (event: any) => void) => {
                events.push({ type, handler });
                return { dispose: () => undefined };
            },
        },
        _events: events,
    };
}

function createRenderableManager() {
    const anims: any[] = [];
    return {
        anims,
        createTransientAnim: (name: string, callback: (anim: any) => void) => {
            const anim = {
                name,
                removed: false,
                disposed: false,
                setPosition: (position: any) => { anim.position = position; },
                remove: () => { anim.removed = true; },
                dispose: () => { anim.disposed = true; },
            };
            anims.push(anim);
            if (callback) callback(anim);
            return anim;
        },
    };
}

describe('FirestormWallFxHandler', () => {
    test('tracks wall activation state from state-change events', () => {
        const game = createGame();
        const renderableManager = createRenderableManager();
        const handler = new FirestormWallFxHandler(game as any, renderableManager as any);
        handler.init();
        const subscriber = game._events.find((e) => e.type === EventType.AresFirestormWallStateChange);
        expect(subscriber).toBeDefined();

        const building = { tile: { rx: 3, ry: 4, z: 0 } };
        subscriber!.handler(new AresFirestormWallStateChangeEvent(building, true));
        expect((handler as any).wallState.size).toBe(1);
        expect((handler as any).wallState.get(building)).toBe(true);
        handler.dispose();
    });

    test('removes walls from the registry when they are destroyed', () => {
        const game = createGame();
        const renderableManager = createRenderableManager();
        const handler = new FirestormWallFxHandler(game as any, renderableManager as any);
        handler.init();
        const subscriber = game._events.find((e) => e.type === EventType.AresFirestormWallStateChange)!;

        const building = { tile: { rx: 1, ry: 1, z: 0 }, isDestroyed: false };
        subscriber.handler(new AresFirestormWallStateChangeEvent(building, true));
        building.isDestroyed = true;
        subscriber.handler(new AresFirestormWallStateChangeEvent(building, false));

        expect((handler as any).wallState.size).toBe(0);
        handler.dispose();
    });

    test('keeps the registry updated across repeated state changes', () => {
        const game = createGame();
        const renderableManager = createRenderableManager();
        const handler = new FirestormWallFxHandler(game as any, renderableManager as any);
        handler.init();
        const subscriber = game._events.find((e) => e.type === EventType.AresFirestormWallStateChange)!;

        const building = { tile: { rx: 0, ry: 0, z: 0 } };
        subscriber.handler(new AresFirestormWallStateChangeEvent(building, true));
        subscriber.handler(new AresFirestormWallStateChangeEvent(building, false));
        expect((handler as any).wallState.get(building)).toBe(false);
        subscriber.handler(new AresFirestormWallStateChangeEvent(building, true));
        expect((handler as any).wallState.get(building)).toBe(true);
        handler.dispose();
    });

    test('does not create optional animation-slot effects directly', () => {
        const game = createGame();
        const renderableManager = createRenderableManager();
        const handler = new FirestormWallFxHandler(game as any, renderableManager as any);
        handler.init();
        const subscriber = game._events.find((e) => e.type === EventType.AresFirestormWallStateChange)!;

        subscriber.handler(new AresFirestormWallStateChangeEvent({ tile: { rx: 5, ry: 5, z: 0 } }, true));
        expect(renderableManager.anims).toHaveLength(0);
        handler.dispose();
    });

    test('clears the registry on dispose', () => {
        const game = createGame();
        const renderableManager = createRenderableManager();
        const handler = new FirestormWallFxHandler(game as any, renderableManager as any);
        handler.init();
        const subscriber = game._events.find((e) => e.type === EventType.AresFirestormWallStateChange)!;

        subscriber.handler(new AresFirestormWallStateChangeEvent({ tile: { rx: 0, ry: 0, z: 0 } }, true));
        subscriber.handler(new AresFirestormWallStateChangeEvent({ tile: { rx: 9, ry: 9, z: 0 } }, true));
        handler.dispose();
        expect((handler as any).wallState.size).toBe(0);
    });
});

describe('Firestorm wall animation delivery', () => {
    test('renders source-defined topology and active frame indices from current wall state', () => {
        const frameCalls: number[] = [];
        const renderable: any = Object.create(Building.prototype);
        const mainShpFile = {};
        renderable.objectRules = { firestormWall: true };
        renderable.objectArt = { imageName: 'MOFIREWALL' };
        renderable.gameObject = {
            firestormConnectionMask: 0b0110,
            owner: { aresFirestormActive: true },
            name: 'MOFIREWALL',
        };
        renderable.mainShpFile = mainShpFile;
        renderable.mainObj = { setFrame: (frame: number) => frameCalls.push(frame) };
        renderable.shpFrameInfos = new Map([[mainShpFile, { frameCount: 48 }]]);
        renderable.animObjects = new Map();
        renderable.fireObjects = [];

        renderable.updateImage(DamageType.NORMAL);
        expect(frameCalls).toEqual([38]);

        // Rendering reads the authoritative owner state each time, so a
        // state transition selects the inactive topology frame immediately.
        renderable.gameObject.owner.aresFirestormActive = false;
        renderable.updateImage(DamageType.NORMAL);
        expect(frameCalls).toEqual([38, 6]);
    });

    test('falls back to the inactive topology frame when active SHP frames are missing', () => {
        const frameCalls: number[] = [];
        const renderable: any = Object.create(Building.prototype);
        const mainShpFile = {};
        renderable.objectRules = { firestormWall: true };
        renderable.objectArt = { imageName: 'MOFIREWALL_MISSING_ACTIVE' };
        renderable.gameObject = {
            firestormConnectionMask: 0b0110,
            owner: { aresFirestormActive: true },
            name: 'MOFIREWALL_MISSING_ACTIVE',
        };
        renderable.mainShpFile = mainShpFile;
        renderable.mainObj = { setFrame: (frame: number) => frameCalls.push(frame) };
        renderable.shpFrameInfos = new Map([[mainShpFile, { frameCount: 16 }]]);
        renderable.animObjects = new Map();
        renderable.fireObjects = [];

        const warn = spyOn(console, 'warn').mockImplementation(() => undefined);
        renderable.updateImage(DamageType.NORMAL);
        expect(frameCalls).toEqual([6]);
        expect(warn).toHaveBeenCalledTimes(1);
        warn.mockRestore();
    });

    test('passes an explicit palette override through TriggerAnim to the transient renderable', () => {
        const subscribers = new Map<EventType, Array<(event: any) => void>>();
        const rendered: any[] = [];
        const animationPalette = { name: 'animation' };
        const wallPalette = { name: 'wall' };
        const game: any = {
            events: {
                subscribe: (type: EventType, handler: (event: any) => void) => {
                    const handlers = subscribers.get(type) ?? [];
                    handlers.push(handler);
                    subscribers.set(type, handlers);
                    return () => subscribers.set(type, (subscribers.get(type) ?? []).filter((item) => item !== handler));
                },
                dispatch: (event: any) => {
                    for (const handler of subscribers.get(event.type) ?? []) handler(event);
                },
            },
        };
        const renderableManager: any = {
            createTransientAnim: (name: string, callback: (anim: any) => void) => {
                const anim: any = {
                    name,
                    palette: animationPalette,
                    theater: {
                        getPalette: (type: PaletteType, customPaletteName?: string) => {
                            expect(type).toBe(PaletteType.Custom);
                            expect(customPaletteName).toBe('FIREWALL.PAL');
                            return wallPalette;
                        },
                    },
                    setPosition: (position: any) => { anim.position = position; },
                };
                callback(anim);
                rendered.push(anim);
                return anim;
            },
        };
        const triggerFx = new TriggerActionFxHandler(game, renderableManager);
        triggerFx.init();
        game.events.dispatch(new TriggerAnimEvent('FSIDLE', { rx: 3, ry: 4, z: 0 }));
        const wallAnim = new TriggerAnimEvent('FSIDLE', { rx: 3, ry: 4, z: 0 });
        wallAnim.paletteType = PaletteType.Custom;
        wallAnim.customPaletteName = 'FIREWALL.PAL';
        game.events.dispatch(wallAnim);
        game.events.dispatch(new TriggerAnimEvent('FSGRND', { rx: 3, ry: 4, z: 0 }));

        expect(rendered).toHaveLength(3);
        expect(rendered[0].name).toBe('FSIDLE');
        expect(rendered[0].palette).toBe(animationPalette);
        expect(rendered[1].name).toBe('FSIDLE');
        expect(rendered[1].palette).toBe(wallPalette);
        expect(rendered[2].name).toBe('FSGRND');
        expect(rendered[2].palette).toBe(animationPalette);
        triggerFx.dispose();
    });
});
