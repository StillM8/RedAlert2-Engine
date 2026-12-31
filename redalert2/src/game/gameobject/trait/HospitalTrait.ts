import { ObjectType } from '@/engine/type/ObjectType';
import { UnitRepairFinishEvent } from '@/game/event/UnitRepairFinishEvent';
import { GameSpeed } from '@/game/GameSpeed';
import { RadialTileFinder } from '@/game/map/tileFinder/RadialTileFinder';
import { ScatterTask } from '@/game/gameobject/task/ScatterTask';
import type {Task} from '@/game/gameobject/task/system/Task';
import { NotifyDestroy } from '@/game/gameobject/trait/interface/NotifyDestroy';
import { NotifyTick } from '@/game/gameobject/trait/interface/NotifyTick';
import { GameObject } from '@/game/gameobject/GameObject';
import { World } from '@/game/World';
import { getFoundationRallyCell } from '@/game/art/Foundation';
import { enteredOrdinaryHospitalTreatment,prospectiveOrdinaryHospitalTreatment } from '@/game/rules/YrOrdinaryHospitalTreatmentPolicy';
import type {OrdinaryHospitalClock} from '@/game/state/YrOrdinaryHospitalTreatmentRuntime';
export class HospitalTrait {
    private healQueue: GameObject[] = [];
    private unit?: GameObject;
    private healTicks?: number;
    private incremental?:OrdinaryHospitalClock;
    addToHealQueue(unit: GameObject,hospital?:GameObject,world?:World,task?:Task): number {
        this.healQueue.push(unit);
        const runtime=world?.ordinaryHospitalTreatments;
        if(this.healQueue.length===1&&!this.unit&&runtime&&hospital&&task&&!runtime.hasForHost(hospital.id)&&
            prospectiveOrdinaryHospitalTreatment(world,hospital,unit))runtime.beginPending(hospital,unit,task);
        return this.healQueue.length - 1;
    }
    unitIsFirstInHealQueue(unit: GameObject): boolean {
        return this.healQueue[0] === unit;
    }
    removeFromHealQueue(unit: GameObject): void {
        const index = this.healQueue.indexOf(unit);
        if (index !== -1) {
            this.healQueue.splice(index, 1);
        }
    }
    getQueueIds():number[]{return this.healQueue.map(unit=>unit.id);}
    startHealing(unit: GameObject,hospital?:GameObject,world?:World,task?:Task): void {
        if (this.unit) {
            throw new Error(`Already busy healing unit ${ObjectType[this.unit.type]}#${this.unit.id}`);
        }
        this.unit = unit;
        const runtime=world?.ordinaryHospitalTreatments,pending=!!(world&&hospital&&task&&runtime?.isExactPending(hospital,unit,task));
        const entered=pending&&this.healQueue.length===1&&this.healQueue[0]===unit
            ?enteredOrdinaryHospitalTreatment(world,hospital,unit):undefined;
        if(entered&&world&&hospital&&task){
            // Project cadence relative to actual entry; the game-owned held
            // witness and real hospital share this exact clock object.
            const clock={...entered,nextPulseTick:world.currentTick+entered.frames};
            if(runtime.bindHeld(hospital,unit,task,clock)){
                this.incremental=clock;this.healTicks=undefined;return;
            }
        }
        if(pending&&world&&hospital&&task){
            // Do not infer arbitrary orphan rows. Only if the very same
            // previously selected actual task now made a real container
            // entry during host loss, retain that unrepresentable witness.
            const live=hospital.isSpawned&&!hospital.isDisposed&&world.getWorld().hasObjectId(hospital.id)&&
                world.getWorld().getObjectById(hospital.id)===hospital;
            if(!live&&unit.limboData?.containerEntry===true)runtime.bindHeld(hospital,unit,task,undefined);
            else runtime.dropPending(hospital,unit,task);
        }
        this.healTicks = 5 * GameSpeed.BASE_TICKS_PER_SECOND;
    }
    [NotifyTick.onTick](hospital: GameObject, world: World): void {
        this.healQueue = this.healQueue.filter((unit) => !unit.isDestroyed && !unit.isCrashing);
        if(this.incremental&&this.unit){
            const unit=this.unit;
            if(unit.isDestroyed||unit.isDisposed||unit.isCrashing){
                this.removeFromHealQueue(unit);this.unit=undefined;this.incremental=undefined;return;
            }
            if(world.currentTick<this.incremental.nextPulseTick)return;
            this.incremental.nextPulseTick+=this.incremental.frames;
            unit.healthTrait.healBy(this.incremental.step,hospital,world);
            if(unit.healthTrait.getHitPoints()===unit.healthTrait.getMaxHitPoints()){
                this.removeFromHealQueue(unit);
                const exit=this.evacuate(unit,hospital,world);
                world.ordinaryHospitalTreatments?.completeHeld(hospital,unit,exit);
                this.unit=undefined;this.incremental=undefined;
                world.events.dispatch(new UnitRepairFinishEvent(unit,hospital));
            }
            return;
        }
        if (this.unit && this.healTicks !== undefined) {
            if (this.healTicks > 0) {
                this.healTicks--;
            }
            if (this.healTicks <= 0) {
                this.healTicks = undefined;
                this.removeFromHealQueue(this.unit);
                this.unit.healthTrait.healToFull(hospital, world);
                if (hospital.ammoTrait) {
                    hospital.ammoTrait.ammo--;
                }
                const exit=this.evacuate(this.unit, hospital, world);
                world.ordinaryHospitalTreatments?.completeHeld(hospital,this.unit,exit);
                const healedUnit = this.unit;
                this.unit = undefined;
                world.events.dispatch(new UnitRepairFinishEvent(healedUnit, hospital));
            }
        }
    }
    [NotifyDestroy.onDestroy](hospital: GameObject, world: World, source: any): void {
        if (this.unit) {
            world.destroyObject(this.unit, source, true);
            this.unit = undefined;
            this.incremental=undefined;
        }
    }
    private evacuate(unit: GameObject, hospital: GameObject, world: World): ScatterTask|undefined {
        let targetTile;
        const rallyCell = getFoundationRallyCell(hospital.art.foundation);
        const exitPoint = {
            x: hospital.tile.rx + rallyCell.x,
            y: hospital.tile.ry + rallyCell.y,
        };
        let tile = world.map.tiles.getByMapCoords(exitPoint.x, exitPoint.y);
        if (tile &&
            world.map.isWithinBounds(tile) &&
            this.canEvacuateTo(tile, unit, hospital, world)) {
            targetTile = tile;
        }
        if (!targetTile) {
            targetTile = new RadialTileFinder(world.map.tiles, world.map.mapBounds, hospital.tile, hospital.art.foundation, 1, 1, (tile) => this.canEvacuateTo(tile, unit, hospital, world)).getNextTile();
        }
        if (targetTile) {
            world.unlimboObject(unit, targetTile);
            const task=new ScatterTask(world);
            unit.unitOrderTrait.addTask(task);
            return task;
        }
        else {
            world.destroyObject(unit, { player: unit.owner });
        }
    }
    private canEvacuateTo(tile: any, unit: GameObject, hospital: GameObject, world: World): boolean {
        return (world.map.terrain.getPassableSpeed(tile, unit.rules.speedType, unit.isInfantry(), false) > 0 &&
            Math.abs(tile.z - hospital.tile.z) < 2 &&
            !world.map.terrain.findObstacles({ tile, onBridge: undefined }, unit).length);
    }
}
