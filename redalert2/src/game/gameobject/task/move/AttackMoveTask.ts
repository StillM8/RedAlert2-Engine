import { MoveTask } from "@/game/gameobject/task/move/MoveTask";
import { MoveState, CollisionState } from "@/game/gameobject/trait/MoveTrait";
import { MovementZone } from "@/game/type/MovementZone";
import {registerTaskStateFactory,type TaskStateContext,validateTaskCell} from "../TaskStateRegistry";
import {readObject,requireBool} from "../AttackTaskRefs";

export class AttackMoveTask extends MoveTask {
    private attackPerformed: boolean = false;
    private passedFirstWaypoint: boolean = false;
    constructor(game: any, targetTile: any, toBridge: boolean, options?: any,private actor?:any) {
        super(game, targetTile, toBridge, options);
        this.isAttackMove = true;
    }
    duplicate(): AttackMoveTask {
        return new AttackMoveTask(this.game, this.targetTile, this.toBridge, this.options,this.actor);
    }
    onStart(unit:any):void {
        this.actor=unit;
        super.onStart(unit);
    }

    getDeterministicState():Record<string,unknown> {
        const base=super.getDeterministicState(),binding=this.capturePathBinding(this.actor);
        if(this.constructor!==AttackMoveTask || !Number.isSafeInteger(this.actor?.id) ||
            this.actor.rules?.movementZone===MovementZone.Fly || binding.hasPreviewPlan)
            return {...base,type:"unclassified-attack-move"};
        return {...base,type:"attack-move",version:1,actor:this.actor.id,binding,attackPerformed:this.attackPerformed,
            passedFirstWaypoint:this.passedFirstWaypoint,useChildTargetLines:this.useChildTargetLines};
    }

    static fromState(p:any,ctx:TaskStateContext):AttackMoveTask {
        if(p?.version!==1 || p.isAttackMove!==true || typeof p.toBridge!=="boolean") throw Error("Invalid attack-move checkpoint");
        const actor=readObject(p.actor,ctx,"attack-move actor");
        if(!actor || actor!==ctx.gameObject || actor.rules?.movementZone===MovementZone.Fly) throw Error("Cannot restore attack-move actor");
        const cell=validateTaskCell(p.targetTile,"attack-move destination"),dest=ctx.resolveTile?.(cell.rx,cell.ry);
        if(!dest) throw Error("Cannot restore attack-move destination");
        const task=new AttackMoveTask(ctx.game,dest,p.toBridge,undefined,actor);
        task.restoreDeterministicState({...p,type:"move"},ctx);
        task.attackPerformed=requireBool(p.attackPerformed,"attack performed");
        task.passedFirstWaypoint=requireBool(p.passedFirstWaypoint,"attack-move first waypoint");
        task.useChildTargetLines=requireBool(p.useChildTargetLines,"attack-move target lines");
        task.restorePathBinding(p.binding,actor,ctx);
        return task;
    }

    onTick(unit: any): boolean {
        if (unit.moveTrait.moveState === MoveState.Moving) {
            this.passedFirstWaypoint = true;
        }
        if (unit.moveTrait.moveState === MoveState.ReachedNextWaypoint &&
            unit.attackTrait &&
            !unit.attackTrait.isDisabled() &&
            (unit.rules.movementZone !== MovementZone.Fly || !unit.rules.balloonHover) &&
            (!unit.ammoTrait || unit.ammoTrait.ammo || !unit.rules.manualReload) &&
            !this.isCancelling()) {
            const weapon = unit.attackTrait.selectDefaultWeapon(unit);
            if (weapon && (this.passedFirstWaypoint || !weapon.getCooldownTicks())) {
                const scanResult = unit.attackTrait.scanForTarget(unit, weapon, this.game);
                if (scanResult.target) {
                    const { target, weapon: targetWeapon } = scanResult;
                    if (!targetWeapon.getCooldownTicks()) {
                        const attackTask = unit.attackTrait.createAttackTask(this.game, target, target.tile, targetWeapon, { holdGround: true, passive: true });
                        this.children.push(attackTask);
                        this.useChildTargetLines = true;
                        this.attackPerformed = true;
                        unit.moveTrait.velocity.set(0, 0, 0);
                        unit.moveTrait.currentWaypoint = undefined;
                        unit.moveTrait.collisionState = CollisionState.Waiting;
                        return false;
                    }
                }
            }
            if (this.attackPerformed) {
                if (!unit.isSpawned) {
                    if (!this.forceCancel(unit)) {
                        throw new Error("Force cancel failed");
                    }
                    return true;
                }
                this.attackPerformed = false;
                this.passedFirstWaypoint = false;
                this.useChildTargetLines = false;
                unit.moveTrait.collisionState = CollisionState.Resolved;
                this.updateTarget(this.targetTile, this.toBridge);
            }
        }
        return super.onTick(unit);
    }
}

registerTaskStateFactory("attack-move",AttackMoveTask.fromState);
