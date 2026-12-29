import { EventType } from '@/game/event/EventType';
import { CompositeDisposable } from '@/util/disposable/CompositeDisposable';
import { getRandomInt } from '@/util/math';
import { LightningStormFx } from '@/engine/gfx/lighting/LightningStormFx';
import { AresSuperWeaponLightingFx } from '@/engine/gfx/lighting/AresSuperWeaponLightingFx';
import { resolvePsychicDominatorFireDelay } from '@/game/superweapon/PsychicDominatorEffect';
import { GameSpeed } from '@/game/GameSpeed';
import { SuperWeaponType } from '@/game/type/SuperWeaponType';
import { Coords } from '@/game/Coords';
import {
    isAresSuperWeaponAnimationVisible,
    resolveAresSuperWeaponViewerRelation,
} from '@/extensions/ares/AresSuperWeaponPresentation';
interface Game {
    events: {
        subscribe: (event: EventType, handler: (event: any) => void) => {
            dispose: () => void;
        };
    };
    rules: {
        audioVisual: {
            weatherConClouds: string[];
            ironCurtainInvokeAnim: string;
            chronoBlast: string;
            chronoBlastDest: string;
            chronoPlacement: string;
        };
        general: {
            lightningStorm: {
                duration: number;
            };
        };
    };
    map: {
        tileOccupation: {
            getBridgeOnTile: (tile: Tile) => Bridge | undefined;
        };
        getIonLighting: () => any;
    };
    localPlayer?: any;
    alliances?: {
        areAllied?: (player1: any, player2: any) => boolean;
    };
}
interface Tile {
    rx: number;
    ry: number;
    z: number;
}
interface Bridge {
    tileElevation: number;
}
interface RenderableManager {
    createTransientAnim: (name: string, callback: (anim: any) => void) => any;
    createAnim: (name: string, callback: (anim: any) => void) => any;
    getRenderableContainer: () => {
        remove: (anim: any) => void;
    } | undefined;
}
interface LightingDirector {
    addEffect: (effect: any) => void;
}
interface LightningStormEvent {
    position: any;
}
interface SuperWeaponActivateEvent {
    target: SuperWeaponType | string;
    owner: any;
    atTile: Tile;
    atTile2?: Tile;
    rules?: any;
}
function normalizeDeferment(value: number | undefined): number {
    return Number.isFinite(value) ? Math.max(0, Math.floor(value!)) : 0;
}
export class SuperWeaponFxHandler {
    private game: Game;
    private renderableManager: RenderableManager;
    private lightingDirector: LightingDirector;
    private disposables: CompositeDisposable;
    private lightingFx?: LightningStormFx;
    private chronoSphereAnim?: any;
    constructor(game: Game, renderableManager: RenderableManager, lightingDirector: LightingDirector) {
        this.game = game;
        this.renderableManager = renderableManager;
        this.lightingDirector = lightingDirector;
        this.disposables = new CompositeDisposable();
    }
    init(): void {
        this.disposables.add(this.game.events.subscribe(EventType.LightningStormCloud, (event: LightningStormEvent) => {
            const clouds = this.game.rules.audioVisual.weatherConClouds;
            const cloudAnim = clouds[getRandomInt(0, clouds.length - 1)];
            const anim = this.renderableManager.createTransientAnim(cloudAnim, (anim) => {
                anim.setPosition(event.position);
            });
            this.lightingFx?.waitForCloudAnim(anim);
        }), this.game.events.subscribe(EventType.LightningStormManifest, () => {
            const fx = new LightningStormFx(this.game.rules.general.lightningStorm.duration / GameSpeed.BASE_TICKS_PER_SECOND, this.game.map.getIonLighting());
            this.lightingFx = fx;
            this.lightingDirector.addEffect(fx);
        }), this.game.events.subscribe(EventType.SuperWeaponActivate, (event: SuperWeaponActivateEvent) => {
            const weaponType = event.target;
            if (weaponType === SuperWeaponType.IronCurtain) {
                this.renderableManager.createTransientAnim(this.game.rules.audioVisual.ironCurtainInvokeAnim, (anim) => {
                    const pos = Coords.tile3dToWorld(event.atTile.rx + 0.5, event.atTile.ry + 0.5, event.atTile.z);
                    anim.setPosition(pos);
                });
            }
            else if (weaponType === SuperWeaponType.ChronoSphere) {
                this.disposeChronoSphereAnim();
                const sourceElevation = this.game.map.tileOccupation.getBridgeOnTile(event.atTile)?.tileElevation ?? 0;
                const sourcePos = Coords.tile3dToWorld(event.atTile.rx + 0.5, event.atTile.ry + 0.5, event.atTile.z + sourceElevation);
                const destTile = event.atTile2;
                const destElevation = this.game.map.tileOccupation.getBridgeOnTile(destTile)?.tileElevation ?? 0;
                const destPos = Coords.tile3dToWorld(destTile.rx + 0.5, destTile.ry + 0.5, destTile.z + destElevation);
                this.renderableManager.createTransientAnim(this.game.rules.audioVisual.chronoBlast, (anim) => {
                    anim.setPosition(sourcePos);
                });
                this.renderableManager.createTransientAnim(this.game.rules.audioVisual.chronoBlastDest, (anim) => {
                    anim.setPosition(destPos);
                });
            }
        }), this.game.events.subscribe(EventType.AresSuperWeaponEffect, (event: any) => {
            this.handleAresSuperWeaponEffect(event);
        }));
    }
    private handleAresSuperWeaponEffect(event: {
        rules?: any;
        owner: any;
        atTile?: Tile;
    }): void {
        const ares = event.rules?.ares;
        if (ares?.lightEnabled === true) {
            this.lightingDirector.addEffect(new AresSuperWeaponLightingFx(
                ares,
                this.resolveAresLightingDuration(event),
            ));
        }
        const animation = ares?.swAnimation;
        const tile = event.atTile;
        if (!animation || !tile) return;

        const viewerRelation = resolveAresSuperWeaponViewerRelation(
            this.game.localPlayer,
            event.owner,
            this.game.alliances,
        );
        if (!isAresSuperWeaponAnimationVisible(ares, viewerRelation)) return;

        const bridge = this.game.map.tileOccupation.getBridgeOnTile(tile);
        const bridgeHeight = bridge?.tileElevation ?? 0;
        const animationHeight = Number.isFinite(ares.swAnimationHeight)
            ? ares.swAnimationHeight
            : 0;
        const position = Coords.tile3dToWorld(
            tile.rx + 0.5,
            tile.ry + 0.5,
            (tile.z ?? 0) + bridgeHeight + animationHeight,
        );
        this.renderableManager.createTransientAnim(animation, (anim) => {
            anim.setPosition(position);
        });
    }
    private resolveAresLightingDuration(event: { rules?: any }): number {
        const type = event.rules?.type;
        if (type === SuperWeaponType.LightningStorm) {
            const ticks = this.game.rules.general.lightningStorm.duration;
            return Number.isFinite(ticks) ? Math.max(0, ticks / GameSpeed.BASE_TICKS_PER_SECOND) : 0;
        }
        if (type === SuperWeaponType.PsychicDominator) {
            const deferment = normalizeDeferment(event.rules?.ares?.swDeferment);
            const fireDelay = resolvePsychicDominatorFireDelay(
                this.game as any,
                event.rules?.ares,
            );
            return (deferment + fireDelay) / GameSpeed.BASE_TICKS_PER_SECOND;
        }
        // Ares `NukeFlash.Duration`: the warhead names how long the nuclear
        // flash lasts. The retail flash is thirty frames, which is half a
        // second at the base speed.
        const nukeFlash = event.rules?.nukeFlashDuration ?? event.rules?.ares?.nukeFlashDuration;
        if (typeof nukeFlash === "number" && Number.isFinite(nukeFlash) && nukeFlash > 0) {
            return nukeFlash / GameSpeed.BASE_TICKS_PER_SECOND;
        }
        // Retail nuclear lighting uses a short flash envelope. Custom Ares
        // primary handlers use the same conservative envelope unless their
        // effect supplies a more specific lifetime above.
        return 3.8;
    }
    createChronoSphereAnim(tile: Tile): void {
        this.chronoSphereAnim = this.renderableManager.createAnim(this.game.rules.audioVisual.chronoPlacement, (anim) => {
            const elevation = this.game.map.tileOccupation.getBridgeOnTile(tile)?.tileElevation ?? 0;
            const pos = Coords.tile3dToWorld(tile.rx + 0.5, tile.ry + 0.5, tile.z + elevation);
            anim.setPosition(pos);
        });
    }
    disposeChronoSphereAnim(): void {
        const anim = this.chronoSphereAnim;
        // Targeting can be abandoned before a later launch or host teardown.
        // Retire the preview reference before releasing its scene resources.
        this.chronoSphereAnim = undefined;
        if (anim) {
            this.renderableManager.getRenderableContainer()?.remove(anim);
            anim.dispose();
        }
    }
    dispose(): void {
        this.lightingFx = undefined;
        this.disposeChronoSphereAnim();
        this.disposables.dispose();
    }
}
