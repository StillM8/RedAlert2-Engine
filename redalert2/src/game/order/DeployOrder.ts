import { Order } from "./Order";
import { applyPhobosDeployAmmoDelta, rejectsPhobosDeployAmmoUnlock } from "@/extensions/phobos/DeployAmmoUnlock";
import { DeployNotAllowedEvent } from "@/game/event/DeployNotAllowedEvent";
import { OrderType } from "./OrderType";
import { ObjectType } from "@/engine/type/ObjectType";
import { PointerType } from "@/engine/type/PointerType";
import { resolveAresCursorPointerTypeOr } from "@/extensions/ares/AresCursors";
import { DeployIntoTask } from "@/game/gameobject/task/morph/DeployIntoTask";
import { NpatchTrueConversionTask } from "@/game/gameobject/task/morph/NpatchTrueConversionTask";
import { wantsNpatchTrueConversion, unresolvedNpatchConversionTarget, resolveNpatchGroundConversion } from "@/extensions/npatch/TrueConversion";
import { StanceType } from "@/game/gameobject/infantry/StanceType";
import { CallbackTask } from "@/game/gameobject/task/system/CallbackTask";
import { UnitDeployUndeployEvent } from "@/game/event/UnitDeployUndeployEvent";
import { PrimaryFactoryChangeEvent } from "@/game/event/PrimaryFactoryChangeEvent";
import { EvacuateTransportTask } from "@/game/gameobject/task/EvacuateTransportTask";
import { SpeedType } from "@/game/type/SpeedType";
import { LocomotorType } from "@/game/type/LocomotorType";
import { MovementZone } from "@/game/type/MovementZone";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { Task } from "@/game/gameobject/task/system/Task";
export class DeployOrder extends Order {
    private game: any;
    private targeted: boolean;
    constructor(game: any, targeted: boolean) {
        super(targeted ? OrderType.Deploy : OrderType.DeploySelected);
        this.game = game;
        this.targeted = targeted;
        this.minimapAllowed = false;
        this.targetOptional = !targeted;
        this.singleSelectionRequired = targeted;
    }
    captureState(): Record<string, unknown> {
        return { targeted: this.targeted };
    }
    restoreState(state: unknown): void {
        if (!state || typeof state !== "object" || typeof (state as any).targeted !== "boolean") {
            throw new Error("Invalid deploy order state");
        }
        this.targeted = (state as any).targeted;
        this.targetOptional = !this.targeted;
        this.singleSelectionRequired = this.targeted;
    }
    getPointerType = (): PointerType => {
        // Ares' Cursor.Deploy / Cursor.NoDeploy let a type show its own
        // cursor for the deploy action. Without them the vanilla deploy
        // cursors are used.
        const cursor = this.sourceObject?.rules?.aresAntaresType?.cursor;
        const deployType = resolveAresCursorPointerTypeOr(cursor?.deploy, PointerType.Deploy);
        const noDeployType = resolveAresCursorPointerTypeOr(cursor?.noDeploy, PointerType.NoDeploy);
        return this.isAllowed() ? deployType : noDeployType;
    };
    isValid(): boolean {
        if (this.targeted &&
            (!this.target.obj || this.target.obj !== this.sourceObject)) {
            return false;
        }
        const sourceObject = this.sourceObject;
        return !!((sourceObject.isBuilding()&&sourceObject.tunnelTrait) || (sourceObject.isInfantry() &&
            sourceObject.deployerTrait &&
            ![StanceType.Cheer].includes(sourceObject.stance)) ||
            (sourceObject.isVehicle() && sourceObject.deployerTrait) ||
            (sourceObject.isVehicle() && sourceObject.rules.deploysInto) ||
            (sourceObject.isVehicle() && sourceObject.transportTrait && sourceObject.transportTrait.allowsManualUnload?.() !== false) ||
            (sourceObject.isBuilding() &&
                sourceObject.rules.factory &&
                !sourceObject.owner.production?.isPrimaryFactory(sourceObject)) ||
            (sourceObject.isBuilding() && sourceObject.garrisonTrait?.units.length) ||
            (sourceObject.isBuilding() && sourceObject.tankBunkerTrait?.isOccupied()));
    }
    /** A transport unload is not a morph. Never resolve a missing building
     * merely because an INI section or a different-type object shares its name. */
    isNpatchTrueConversion(): boolean {
        return wantsNpatchTrueConversion(this.game, this.sourceObject);
    }
    unresolvedMorphTarget(): string | undefined {
        const source = this.sourceObject;
        if (this.isNpatchTrueConversion()) return unresolvedNpatchConversionTarget(this.game, source);
        const target = source?.rules?.deploysInto;
        if (!target || !source.isVehicle() || source.transportTrait) return undefined;
        return this.game.rules.hasObject(target, ObjectType.Building) ? undefined : target;
    }
    rejectsPhobosAmmoUnlock(): boolean {
        return rejectsPhobosDeployAmmoUnlock(this.sourceObject, this.game);
    }
    isAllowed(): boolean {
        const sourceObject = this.sourceObject;
        if(sourceObject.isBuilding()&&sourceObject.tunnelTrait)return sourceObject.tunnelTrait.canEject();
        if (this.unresolvedMorphTarget() !== undefined) return false;
        if (this.isNpatchTrueConversion()) return !!resolveNpatchGroundConversion(this.game, sourceObject);
        if (sourceObject.isVehicle() && sourceObject.transportTrait) {
            return !!(sourceObject.transportTrait.allowsManualUnload?.() !== false &&
                sourceObject.transportTrait.units.length &&
                0 <
                    this.game.map.terrain.getPassableSpeed(sourceObject.tile, SpeedType.Foot, false, sourceObject.onBridge));
        }
        if ((sourceObject.isInfantry() || sourceObject.isVehicle()) && sourceObject.deployerTrait) {
            return !this.rejectsPhobosAmmoUnlock();
        }
        if (sourceObject.isVehicle() && sourceObject.rules.deploysInto) {
            if (sourceObject.parasiteableTrait?.isInfested() &&
                !sourceObject.parasiteableTrait.beingBoarded) {
                return false;
            }
            const constructionWorker = this.game.getConstructionWorker(sourceObject.owner);
            if (sourceObject.moveTrait.currentWaypoint?.onBridge) {
                return false;
            }
            const tile = sourceObject.moveTrait.currentWaypoint?.tile ?? sourceObject.tile;
            return constructionWorker.canPlaceAt(sourceObject.rules.deploysInto, tile, {
                ignoreObjects: [sourceObject],
                ignoreAdjacent: true,
            });
        }
        if (sourceObject.isBuilding() && sourceObject.rules.factory) {
            return true;
        }
        if (sourceObject.isBuilding() && sourceObject.garrisonTrait?.units.length) {
            return true;
        }
        if (sourceObject.isBuilding() && sourceObject.tankBunkerTrait?.isOccupied()) {
            return true;
        }
        throw new Error("Shouldn't reach this point. Missed a case.");
    }
    process(): Task[] | undefined {
        const sourceObject = this.sourceObject;
        if(sourceObject.isBuilding()&&sourceObject.tunnelTrait)return [new CallbackTask(()=>sourceObject.tunnelTrait.ejectAll(this.game))];
        if (this.isNpatchTrueConversion()) {
            return this.isAllowed() ? [new NpatchTrueConversionTask(this.game)] : undefined;
        }
        if (sourceObject.isVehicle() && sourceObject.transportTrait) {
            return sourceObject.transportTrait.allowsManualUnload?.() === false
                ? undefined
                : [new EvacuateTransportTask(this.game, true)];
        }
        if (sourceObject.isBuilding() && sourceObject.rules.factory) {
            return undefined;
        }
        if (sourceObject.isVehicle() && sourceObject.rules.deploysInto) {
            return this.unresolvedMorphTarget() === undefined ? [new DeployIntoTask(this.game)] : undefined;
        }
        if ((sourceObject.isInfantry() || sourceObject.isVehicle()) && sourceObject.deployerTrait) {
            if (this.rejectsPhobosAmmoUnlock()) return undefined;
            return [
                new CallbackTask(() => {
                    // A queued order may have passed isAllowed before the
                    // standard wait. Re-read the real magazine at contact
                    // with the toggle, not just when issuing the order.
                    if (this.rejectsPhobosAmmoUnlock()) {
                        this.game.events.dispatch(new DeployNotAllowedEvent(sourceObject));
                        return;
                    }
                    // Ares 3.0's unanimated simple-vehicle direction gate
                    // is limited to the ordinary legacy extension route.
                    // Preserve the previously supported selected Phobos and
                    // NPatch deployment behavior.
                    const ordinaryGroundSimpleVehicle =
                        sourceObject.isVehicle() && sourceObject.zone === ZoneType.Ground && !sourceObject.onBridge &&
                        sourceObject.rules.locomotor === LocomotorType.Vehicle &&
                        sourceObject.rules.movementZone === MovementZone.Normal &&
                        sourceObject.rules.speedType === SpeedType.Track &&
                        !sourceObject.rules.naval && !sourceObject.rules.consideredAircraft && !sourceObject.rules.balloonHover &&
                        !sourceObject.rules.aresAntaresType?.convert?.deploy &&
                        sourceObject.owner && !sourceObject.owner.isAi &&
                        !sourceObject.owner.isNeutral && !sourceObject.owner.isObserver;
                    sourceObject.deployerTrait.toggleDeployed(
                        !!ordinaryGroundSimpleVehicle &&
                        this.game.rules.phobosEdition === "none" && this.game.rules.npatchEdition === "none"
                    );
                    applyPhobosDeployAmmoDelta(sourceObject, this.game);
                    this.game.events.dispatch(new UnitDeployUndeployEvent(sourceObject, sourceObject.deployerTrait.isDeployed() ? "deploy" : "undeploy"));
                }),
            ];
        }
        if (sourceObject.isBuilding() && sourceObject.garrisonTrait?.units.length) {
            return [
                new CallbackTask(() => {
                    sourceObject.garrisonTrait.evacuate(this.game, true);
                }),
            ];
        }
        if (sourceObject.isBuilding() && sourceObject.tankBunkerTrait?.isOccupied()) {
            return [
                new CallbackTask(() => {
                    sourceObject.tankBunkerTrait.release(this.game);
                }),
            ];
        }
        return undefined;
    }
    onAdd(tasks: Task[], isQueued: boolean): boolean {
        const sourceObject = this.sourceObject;
        if (sourceObject.isBuilding() && sourceObject.rules.factory) {
            sourceObject.owner.production.setPrimaryFactory(sourceObject);
            this.game.events.dispatch(new PrimaryFactoryChangeEvent(sourceObject));
            return false;
        }
        if (sourceObject.isVehicle() &&
            sourceObject.transportTrait &&
            sourceObject.transportTrait.allowsManualUnload?.() !== false &&
            !isQueued &&
            this.isValid() &&
            this.isAllowed()) {
            const existingEvacTask = tasks.find((task: any) => task.constructor === EvacuateTransportTask &&
                !task.isCancelling()) as any;
            if (existingEvacTask) {
                existingEvacTask.forceEvac();
                return false;
            }
        }
        return true;
    }
}