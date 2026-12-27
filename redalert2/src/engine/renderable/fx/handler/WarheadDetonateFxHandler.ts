import { NpatchCameraShakeHandler, type CameraFrameHost } from "./NpatchCameraShakeHandler";
import { NpatchImpactRippleFx } from "../NpatchImpactRippleFx";
import { EventType } from '@/game/event/EventType';
import { CompositeDisposable } from '@/util/disposable/CompositeDisposable';
import { Coords } from '@/game/Coords';
import { getRandomInt } from '@/util/math';
import * as THREE from 'three';
interface Game {
    events: {
        subscribe: (event: EventType, handler: (event: any) => void) => {
            dispose: () => void;
        };
    };
    rules: {
        audioVisual: {
            weatherConBolts: string[];
        };
    };
}
interface RenderableManager {
    addEffect?: (fx: NpatchImpactRippleFx) => void;
    createTransientAnim: (name: string, callback: (anim: any) => void) => any;
}
interface WarheadDetonateEvent {
    explodeAnim?: string;
    position: THREE.Vector3;
    target: {
        rules: {
            bullets?: boolean;
        };
    };
    isLightningStrike?: boolean;
    rippleRadius?: number;
    npatchImpactRipple?: boolean;
}
export class WarheadDetonateFxHandler {
    private game: Game;
    private cameraShake?: NpatchCameraShakeHandler;
    private renderableManager: RenderableManager;
    private disposables: CompositeDisposable;
    private readonly activeNpatchRipples = new Set<NpatchImpactRippleFx>();
    private handleWarheadDetonation: (event: WarheadDetonateEvent) => void;
    constructor(game: Game, renderableManager: RenderableManager, cameraFrame?: CameraFrameHost, clock?: {now?:()=>number;random?:()=>number;reduceMotion?:()=>boolean}) {
        if(cameraFrame && (game.rules as any).npatchEdition === "extended-169")
            this.cameraShake=new NpatchCameraShakeHandler(game,cameraFrame,clock?.now,clock?.random,clock?.reduceMotion);
        this.game = game;
        this.renderableManager = renderableManager;
        this.disposables = new CompositeDisposable();
        this.handleWarheadDetonation = (event: WarheadDetonateEvent) => {
            let explodeAnim = event.explodeAnim;
            if (explodeAnim) {
                this.renderableManager.createTransientAnim(explodeAnim, (anim) => {
                    let position = event.position.clone();
                    if (event.target.rules.bullets) {
                        const offset = Coords.getWorldTileSize() / 8;
                        position = new THREE.Vector3(getRandomInt(-offset, offset), 0, getRandomInt(-offset, offset)).add(position);
                    }
                    anim.setPosition(position);
                });
            }
            if (typeof event.rippleRadius === 'number' && event.rippleRadius !== 0) {
                this.renderableManager.createTransientAnim('IONRING', (anim) => {
                    anim.rippleRadius = event.rippleRadius;
                    anim.setPosition(event.position.clone());
                });
            }
            else if (event.npatchImpactRipple && this.renderableManager.addEffect && this.activeNpatchRipples.size < 32) {
                const ripple = new NpatchImpactRippleFx(event.position.clone(), () => this.activeNpatchRipples.delete(ripple));
                this.activeNpatchRipples.add(ripple);
                this.renderableManager.addEffect(ripple);
            }
            if (event.isLightningStrike) {
                const bolts = this.game.rules.audioVisual.weatherConBolts;
                explodeAnim = bolts[getRandomInt(0, bolts.length - 1)];
                this.renderableManager.createTransientAnim(explodeAnim, (anim) => {
                    anim.setPosition(event.position);
                });
            }
        };
    }
    init(): void {
        this.cameraShake?.init();
        this.disposables.add(this.game.events.subscribe(EventType.WarheadDetonate, this.handleWarheadDetonation));
    }
    dispose(): void {
        this.cameraShake?.dispose();
        this.disposables.dispose();
        for (const ripple of this.activeNpatchRipples) ripple.dispose();
    }
}
