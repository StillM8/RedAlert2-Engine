import { Order } from "./Order";
import { OrderType } from "./OrderType";
import { PointerType } from "@/engine/type/PointerType";
import { LocomotorType } from "../type/LocomotorType";
import { CallbackTask } from "../gameobject/task/system/CallbackTask";
import { ZoneType } from "../gameobject/unit/ZoneType";
export class StopOrder extends Order {
    private game: any;
    constructor(game: any) {
        super(OrderType.Stop);
        this.game = game;
    }
    getPointerType(): PointerType {
        return PointerType.NoAction;
    }
    isValid(): boolean {
        return this.sourceObject.isTechno();
    }
    isAllowed(): boolean {
        return true;
    }
    process() {
        return [
            new CallbackTask((unit) => {
                if (!unit.isUnit())
                    return;
                if (unit.rules.locomotor !== LocomotorType.Vehicle &&
                    unit.rules.locomotor !== LocomotorType.Ship)
                    return;
                unit.moveTrait.speedPenalty = 0;
            })
        ];
    }
    private isOrdinaryTractionEndpoint(obj: any): boolean {
        return !!obj?.isVehicle?.() && obj.isSpawned && !obj.isDestroyed && !obj.isDisposed &&
            !obj.isCrashing && obj.zone === ZoneType.Ground && !obj.onBridge &&
            !obj.rules?.naval && !obj.rules?.consideredAircraft && !obj.warpedOutTrait?.isActive() &&
            !obj.cloakableTrait?.isCloaked() && !obj.submergibleTrait?.isSubmerged();
    }
    /** #169 B74 is the human Stop of a passive-acquiring ordinary magnetic
     * source, not a generic release of locomotor effects on every order. */
    private releaseNpatchTraction(source: any): void {
        if (this.game.rules?.npatchEdition !== "extended-169" ||
            !this.isOrdinaryTractionEndpoint(source) || source.owner?.isAi !== false ||
            source.owner.isCombatant?.() !== true || source.rules?.canPassiveAquire !== true) return;
        const weapon = source.primaryWeapon, rules = weapon?.rules;
        if (rules?.isMagBeam !== true || weapon.warhead?.rules?.isLocomotor !== true ||
            source.secondaryWeapon || source.armedTrait?.deathWeapon ||
            source.rules?.secondary || source.rules?.elitePrimary || source.rules?.eliteSecondary ||
            source.rules?.isGattling || source.rules?.weaponCount || source.rules?.gunner ||
            rules.isSonic || rules.isLaser || rules.isRadBeam || rules.isElectricBolt ||
            rules.aresWeaponVisuals?.waveIsLaser || rules.aresWeaponVisuals?.waveIsBigLaser) return;
        const objects = this.game.getWorld().getAllObjects();
        // A traveling projectile or multiple holds has no qualified native
        // interruption ordering here. Preserve those existing lifecycles.
        if (objects.some((obj: any) => obj.isProjectile?.() && obj.fromObject === source)) return;
        const held = objects.filter((obj: any) => obj.magnetizedTrait?.getLifter() === source);
        if (held.length !== 1 || held[0] === source || !this.isOrdinaryTractionEndpoint(held[0])) return;
        held[0].magnetizedTrait.releaseFromNpatchStop(held[0], source, this.game);
    }
    onAdd(tasks: any[], isQueued: boolean): boolean {
        const source = this.sourceObject;
        if (!isQueued) this.releaseNpatchTraction(source);
        if (!isQueued && tasks.length > 0 && source.isUnit()) {
            if (source.rules.locomotor === LocomotorType.Vehicle ||
                source.rules.locomotor === LocomotorType.Ship) {
                source.moveTrait.speedPenalty = 0.5;
            }
        }
        if (source.isBuilding() && source.rallyTrait?.getRallyPoint()) {
            source.unitRepairTrait?.resetRallyPoint(source, this.game);
            source.factoryTrait?.resetRallyPoint(source, this.game);
        }
        return true;
    }
}
