import {quoteYrOrdinaryPaidAircraftRepairPulse} from "@/game/rules/YrOrdinaryPaidAircraftRepairPolicy";
import {captureOrdinaryPaidDepotPulse,captureOrdinaryPaidDepotRepairIdentity,quoteStockYrGroundDepotRepairPulse} from "../task/OrdinaryPaidDepotRepairCheckpoint";
import type {OrdinaryPaidDepotPulse} from "../task/OrdinaryPaidDepotRepairType";
import {DockableTrait} from "./DockableTrait";
import { selectedGroundDockRepair, repairDockVehicle } from "@/extensions/phobos/GroundDockRepair";
import { fnv32aStrings } from "@/util/math";
import { UnitRepairFinishEvent } from '@/game/event/UnitRepairFinishEvent';
import { UnitRepairStartEvent } from '@/game/event/UnitRepairStartEvent';
import { GameSpeed } from '@/game/GameSpeed';
import { Vector2 } from '@/game/math/Vector2';
import { MoveTask } from '@/game/gameobject/task/move/MoveTask';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import { NotifySpawn } from './interface/NotifySpawn';
import { NotifyTick } from './interface/NotifyTick';
import { GameObject } from '@/game/gameobject/GameObject';
import { World } from '@/game/World';
import { getFoundationRallyCell } from '@/game/art/Foundation';
import { shouldHoldYrOrdinaryNavalRepairFunds, quoteYrOrdinaryNavalFundedRepairStep } from "@/game/rules/YrOrdinaryNavalRepairFundsPolicy";
import { shouldDeferYrOrdinaryAircraftRepairForRearm } from "@/game/rules/YrOrdinaryAircraftRearmPriorityPolicy";
export enum RepairStatus {
    Idle = 0,
    Repairing = 1
}
export class UnitRepairTrait {
    private status: RepairStatus = RepairStatus.Idle;
    private cooldownTicks: number = 0;
    private lastRepairTickSuccessful: boolean = false;
    private ordinaryPaidDepotPulse?:OrdinaryPaidDepotPulse;
    isFreshOrdinaryPaidDepotClock():boolean{return this.status===RepairStatus.Idle&&this.cooldownTicks===0&&!this.lastRepairTickSuccessful&&!this.ordinaryPaidDepotPulse;}
    captureOrdinaryPaidDepotRepairCheckpoint(host:any,game:any):Record<string,unknown>|undefined {
        const docked=host?.dockTrait?.getDockedUnits?.()??[];
        if(docked.length!==1)return;
        return captureOrdinaryPaidDepotRepairIdentity(game,docked[0],host,this.ordinaryPaidDepotPulse,this.status,this.cooldownTicks,this.lastRepairTickSuccessful);
    }
    hasMarkedOrdinaryPaidDepotDock(host:any):boolean {
        return (host?.dockTrait?.getDockedUnits?.()??[]).some((u:any)=>u.traits?.find?.(DockableTrait)?.getOrdinaryPaidDepotDock?.()?.host===host.id);
    }
    /** Invoked only by the prepared exact world checkpoint commit after its
     * preflight validates matching independently replayed receipts and state. */
    applyOrdinaryPaidDepotClock(state:{status:RepairStatus;cooldownTicks:number;lastRepairTickSuccessful:boolean}):void {
        this.status=state.status;this.cooldownTicks=state.cooldownTicks;this.lastRepairTickSuccessful=state.lastRepairTickSuccessful;
    }
    [NotifySpawn.onSpawn](gameObject: GameObject, world: World): void {
        this.resetRallyPoint(gameObject, world);
    }
    /**
     * The trait's contribution to the lockstep fingerprint.
     *
     * the repair status and its cooldown decide whether the unit repairs this tick, so two clients that disagree about them repair at different times.
     */
    getHash(): number {
        return fnv32aStrings([
            "UnitRepairTrait",
            this.status,
            this.cooldownTicks,
            this.lastRepairTickSuccessful ? 1 : 0,
        ]);
    }
    private resetRallyPoint(gameObject: GameObject, world: World): void {
        if (!gameObject.factoryTrait) {
            const rallyPoint = this.computeDefaultRallyPoint(gameObject, world.map);
            gameObject.rallyTrait.changeRallyPoint(rallyPoint, gameObject, world);
        }
    }
    [NotifyTick.onTick](gameObject: GameObject, world: World): void {
        if (!gameObject.dockTrait || (gameObject.rules.needsEngineer && gameObject.owner.isNeutral)) {
            return;
        }
        if (!gameObject.dockTrait.hasDockedUnits() ||
            gameObject.dockTrait.getDockedUnits().some(unit => unit.zone === ZoneType.Air) ||
            (gameObject.poweredTrait && !gameObject.poweredTrait.isPoweredOn())) {
            this.status = RepairStatus.Idle;
            return;
        }
        if (this.cooldownTicks <= 0) {
            const repairRules = world.rules.general.repair;
            const docked=gameObject.dockTrait.getDockedUnits();
            const selected=selectedGroundDockRepair(gameObject,world,docked);
            const repairRate = selected?.rate ?? (gameObject.rules.unitReload ? repairRules.reloadRate : repairRules.uRepairRate);
            this.cooldownTicks += GameSpeed.BASE_TICKS_PER_SECOND * repairRate * 60;
            let repairSuccessful = false;
            for (const unit of gameObject.dockTrait.getDockedUnits()) {
                if (unit.zone === ZoneType.Air)
                    continue;
                if (unit.healthTrait.health < 100 && world.areFriendly(unit, gameObject)) {
                    if (shouldDeferYrOrdinaryAircraftRepairForRearm(world,unit,gameObject)) continue;
                    const beforeHp=unit.healthTrait.getHitPoints(),beforeCredits=unit.owner.credits;
                    if (selected ? repairDockVehicle(unit, world, gameObject, selected) : this.tickRepair(unit, world, gameObject)) {
                        repairSuccessful = true;
                        if(unit.traits?.find?.(DockableTrait)?.getOrdinaryPaidDepotDock?.()){
                            this.ordinaryPaidDepotPulse=selected?undefined:captureOrdinaryPaidDepotPulse(world,unit,gameObject,this.ordinaryPaidDepotPulse,beforeHp,beforeCredits,this.cooldownTicks);
                        }
                    }
                    if (repairSuccessful &&
                        this.status === RepairStatus.Idle &&
                        !this.lastRepairTickSuccessful &&
                        !gameObject.helipadTrait) {
                        world.events.dispatch(new UnitRepairStartEvent(unit));
                    }
                }
                else {
                    const rallyNode = gameObject.rallyTrait.findRallyNodeForUnit(unit, world.map);
                    if (rallyNode) {
                        gameObject.dockTrait.undockUnit(unit);
                        unit.unitOrderTrait.addTask(new MoveTask(world as any, rallyNode.tile, !!rallyNode.onBridge, {
                            closeEnoughTiles: world.rules.general.closeEnough
                        }));
                    }
                    if (!gameObject.helipadTrait) {
                        world.events.dispatch(new UnitRepairFinishEvent(unit, gameObject));
                    }
                }
            }
            this.lastRepairTickSuccessful = repairSuccessful;
            this.status = repairSuccessful ? RepairStatus.Repairing : RepairStatus.Idle;
        }
        else {
            this.cooldownTicks--;
        }
    }
    private tickRepair(unit: GameObject, world: World, repairBuilding: GameObject): boolean {
        const repairRules = world.rules.general.repair;
        const repairStep = Math.floor(repairRules.repairStep);
        const repairPercent = repairRules.repairPercent;
        let repairAmount: number;
        let repairCost = 0;
        const groundNative = quoteStockYrGroundDepotRepairPulse(world,unit,repairBuilding);
        const aircraftNative = quoteYrOrdinaryPaidAircraftRepairPulse(world,unit,repairBuilding);
        if (groundNative) {
            // Native ground depot radio repair buys one whole independent
            // step only when the complete raw type fee is affordable.
            if (unit.owner.credits < groundNative.fee) return false;
            repairAmount = groundNative.step;
            repairCost = groundNative.fee;
        }
        else if (aircraftNative) {
            if (unit.owner.credits < aircraftNative.fee) return false;
            repairAmount=aircraftNative.step;
            repairCost=aircraftNative.fee;
        }
        else if (repairPercent) {
            const costPerHP = (repairPercent * unit.purchaseValue) / unit.healthTrait.maxHitPoints;
            if (shouldHoldYrOrdinaryNavalRepairFunds(world, unit, repairBuilding, repairStep, repairPercent, costPerHP)) return false;
            const maxCost = Math.min(unit.owner.credits, Math.max(1, Math.floor(costPerHP * repairStep)));
            repairAmount = costPerHP && maxCost ? Math.floor(maxCost / costPerHP) : repairStep;
            if (!maxCost)
                return false;
            repairCost = maxCost;
            repairAmount = quoteYrOrdinaryNavalFundedRepairStep(world,unit,repairBuilding,
                repairStep,repairPercent,costPerHP,repairCost,repairAmount) ?? repairAmount;
        }
        else {
            repairAmount = repairStep;
        }
        repairAmount = Math.min(repairAmount, unit.healthTrait.maxHitPoints - unit.healthTrait.getHitPoints());
        if (!repairAmount)
            return false;
        // A paid depot pulse that cannot afford one whole HP must not
        // consume the wallet without repairing anything. Keep the existing
        // successful-pulse fee and rounding.
        if (repairCost) unit.owner.credits -= repairCost;
        unit.healthTrait.healBy(repairAmount, repairBuilding, world);
        return true;
    }
    private computeDefaultRallyPoint(gameObject: GameObject, map: any): any {
        const foundation = gameObject.getFoundation();
        const rallyCell = getFoundationRallyCell(foundation);
        const rallyPos = new Vector2(gameObject.tile.rx + rallyCell.x, gameObject.tile.ry + rallyCell.y);
        return map.tiles.getByMapCoords(rallyPos.x, rallyPos.y) ?? gameObject.tile;
    }
}
