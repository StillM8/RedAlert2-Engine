import { Coords } from "@/game/Coords";
import { ParadropTask } from "@/game/gameobject/task/ParadropTask";

/** #169 F21. Child of the vehicle's world-position node, not of its turret.
 * Reads simulation state; render ticks must not affect fall speed or RNG. */
export class NpatchVehicleCanopyPlugin {
    private manager?: any;
    private animation?: any;
    private shownFor?: ParadropTask;
    constructor(private readonly unit: any, private readonly vehicle: {get3DObject(): any}, private readonly art: string) {}
    onCreate(manager: any): void { this.manager = manager; }
    update(time: number): void {
        const task = this.unit.unitOrderTrait?.getCurrentTask();
        if (!this.manager || this.unit.isDestroyed || !(task instanceof ParadropTask)) {
            this.clear();
            this.shownFor = undefined;
            return;
        }
        if (this.shownFor !== task) {
            const root = this.vehicle.get3DObject();
            if (!root) return;
            this.clear();
            const anim = this.manager.createAnim(this.art, undefined, true);
            anim.create3DObject();
            const node = anim.get3DObject();
            node.position.y = Coords.tileHeightToWorld(1);
            node.updateMatrix();
            root.add(node);
            this.animation = anim;
            this.shownFor = task;
        }
        this.animation?.update(time);
        if (this.animation?.isAnimFinished()) this.clear();
    }
    private clear(): void {
        if (!this.animation) return;
        this.animation.get3DObject()?.removeFromParent();
        this.animation.dispose();
        this.animation = undefined;
    }
    onRemove(): void { this.dispose(); }
    dispose(): void { this.clear(); this.shownFor = undefined; this.manager = undefined; }
}
