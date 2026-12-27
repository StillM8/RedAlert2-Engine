import { fnv32aStrings } from "@/util/math";
import { NotifyDestroy } from "./interface/NotifyDestroy";
import { NotifyTick } from "./interface/NotifyTick";
import { SpeedType } from "@/game/type/SpeedType";
import { ZoneType } from "../unit/ZoneType";
import { EnterTransportEvent } from "@/game/event/EnterTransportEvent";
import { LeaveTransportEvent } from "@/game/event/LeaveTransportEvent";
import { EnterObjectEvent } from "@/game/event/EnterObjectEvent";

/** Separate one-vehicle carryall hold. This is NOT an infantry transport or
 * Passengers.BySize capacity. Ground and naval pickups use the same holder; releases target dry land. */
export class AresCarryallTrait {
    readonly deterministicStateKey = "ares-carryall-hold";
    cargo?: any;
    constructor(private readonly aircraft: any) {}

    canLift(target: any): boolean {
        const carrier = this.aircraft;
        if (!carrier.isSpawned || carrier.isDestroyed || carrier.isCrashing || carrier.moveTrait?.isDisabled() ||
            this.cargo || !target?.isVehicle?.() || !target.isSpawned || target.isDestroyed || target.isCrashing ||
            target.owner !== carrier.owner || target.onBridge ||
            (target.zone !== ZoneType.Ground && !(target.rules.naval && target.zone === ZoneType.Water)) ||
            target.parasiteableTrait?.isInfested?.() ||
            target.warpedOutTrait?.isActive?.() || !target.moveTrait?.isIdle?.() ||
            target.unitOrderTrait?.hasTasks?.()) return false;
        // Ares 0.2: an explicit cargo-side allowed flag overrides the organic /
        // nonvehicle defaults, but does not override parasites or the carrier cap.
        const allowed = target.rules.aresUnit?.carryall?.allowed ?? (!target.rules.organic && !target.rules.nonVehicle);
        const cap = carrier.rules.aresUnit?.carryall?.sizeLimit ?? -1;
        return allowed && (cap === -1 || target.rules.size <= cap);
    }

    lift(target: any, game: any): boolean {
        if (!this.canLift(target) || this.aircraft.tile !== target.tile || this.aircraft.zone !== ZoneType.Air) return false;
        const controlGroup = game.getUnitSelection().getOrCreateSelectionModel(target).getControlGroupNumber();
        game.limboObject(target, {selected:false,controlGroup,inTransport:true});
        this.cargo = target;
        game.events.dispatch(new EnterTransportEvent(this.aircraft));
        game.events.dispatch(new EnterObjectEvent(this.aircraft, target));
        return true;
    }

    canRelease(tile: any, game: any): boolean {
        const cargo=this.cargo;
        if (!cargo || cargo.isDestroyed || cargo.isDisposed || !cargo.limboData ||
            !tile || tile.onBridgeLandType !== undefined || !game.map.isWithinBounds(tile) ||
            game.map.getTileZone(tile) !== ZoneType.Ground || this.aircraft.isDestroyed || this.aircraft.isCrashing ||
            this.aircraft.moveTrait?.isDisabled()) return false;
        if (tile === this.aircraft.tile && this.aircraft.zone !== ZoneType.Air) return false;
        // The original unload mission can set a ship down on clear dry
        // terrain. Its inability to occupy that terrain is resolved on arrival,
        // not a successful water release or a cursor-time destruction.
        const traversable = game.map.terrain.getPassableSpeed(tile,cargo.rules.speedType,false,false) > 0;
        const clearLanding = cargo.rules.naval && game.map.terrain.getPassableSpeed(tile,SpeedType.Amphibious,false,false) > 0;
        return (traversable || clearLanding) && game.map.terrain.findObstacles({tile},cargo).length === 0;
    }

    release(tile: any, game: any): boolean {
        if (this.aircraft.tile !== tile || this.aircraft.zone !== ZoneType.Air || !this.canRelease(tile,game)) return false;
        const cargo=this.cargo;
        if (cargo.rules.naval && game.map.terrain.getPassableSpeed(tile,cargo.rules.speedType,false,false) <= 0) {
            // The holder's destruction callback clears and destroys the limbo
            // cargo; use the normal world lifecycle once for both objects.
            game.destroyObject(this.aircraft);
            return true;
        }
        cargo.onBridge=false;
        cargo.zone=ZoneType.Ground;
        cargo.position.tileElevation=0;
        game.unlimboObject(cargo,tile);
        this.cargo=undefined;
        cargo.resetGuardModeToIdle();
        game.events.dispatch(new LeaveTransportEvent(this.aircraft));
        return true;
    }

    [NotifyTick.onTick](): void {
        if (this.cargo?.isDestroyed || this.cargo?.isDisposed) this.cargo=undefined;
    }

    [NotifyDestroy.onDestroy](carrier: any, game: any, killer: any): void {
        // Keep no orphaned limbo vehicle if the holder is destroyed. Full
        // Ares airborne cargo/survivor handling remains a separate gate.
        const cargo=this.cargo;
        this.cargo=undefined;
        if (cargo && !cargo.isDestroyed && !cargo.isDisposed) {
            cargo.position.tile=carrier.tile;
            cargo.position.tileElevation=carrier.tileElevation;
            game.destroyObject(cargo,killer,true);
        }
    }

    captureState() { return {version:1,cargoId:this.cargo?.id ?? null}; }
    getHash(): number {return fnv32aStrings([this.deterministicStateKey,this.cargo?.id ?? -1]);}
    restoreState(state: unknown, context: {resolveObjectById?(id:number):any}={}): void {
        const value=state as ReturnType<AresCarryallTrait["captureState"]>;
        if (value?.version!==1 || (value.cargoId!==null && (!Number.isSafeInteger(value.cargoId)||value.cargoId<0)))
            throw Error("Invalid carryall hold state");
        const cargo=value.cargoId===null ? undefined : context.resolveObjectById?.(value.cargoId);
        if (value.cargoId!==null && (!cargo || cargo===this.aircraft || !cargo.isVehicle?.() || cargo.isSpawned || !cargo.limboData?.inTransport))
            throw Error("Invalid carryall cargo reference");
        this.cargo=cargo;
    }
}
