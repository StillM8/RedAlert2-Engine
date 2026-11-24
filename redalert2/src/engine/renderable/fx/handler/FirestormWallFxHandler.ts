import { EventType } from '@/game/event/EventType';
import { CompositeDisposable } from '@/util/disposable/CompositeDisposable';
import { Coords } from '@/game/Coords';

interface Game {
    events: {
        subscribe: (event: EventType, handler: (event: any) => void) => {
            dispose: () => void;
        };
    };
    rules: {
        audioVisual: {
            firestormActiveAnim: string;
            firestormIdleAnim: string;
        };
    };
}
interface RenderableManager {
    createTransientAnim: (name: string, callback: (anim: any) => void) => any;
}
interface WallStateChangeEvent {
    type: EventType;
    building: {
        tile: {
            rx: number;
            ry: number;
            z: number;
        };
        isDestroyed?: boolean;
    };
    active: boolean;
}

/**
 * Tracks Firestorm wall activation transitions for presentation consumers.
 * Static wall topology/active frames are rendered by Building. The optional
 * FirestormActiveAnim and FirestormIdleAnim animation slots are not scheduled
 * here because their source lifetime and RNG behavior are not modeled yet.
 */
export class FirestormWallFxHandler {
    private game: Game;
    private renderableManager: RenderableManager;
    private disposables: CompositeDisposable;
    private wallState = new Map<any, boolean>();
    private handleStateChange: (event: WallStateChangeEvent) => void;
    constructor(game: Game, renderableManager: RenderableManager) {
        this.game = game;
        this.renderableManager = renderableManager;
        this.disposables = new CompositeDisposable();
        this.handleStateChange = (event: WallStateChangeEvent) => {
            if (event.building.isDestroyed) {
                this.wallState.delete(event.building);
                return;
            }
            this.wallState.set(event.building, event.active);
        };
    }
    init(): void {
        this.disposables.add(this.game.events.subscribe(EventType.AresFirestormWallStateChange, this.handleStateChange));
    }
    dispose(): void {
        this.wallState.clear();
        this.disposables.dispose();
    }
}
