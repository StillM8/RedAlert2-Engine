import { GameObjectData } from './GameObjectData';

export interface UnitData extends GameObjectData {
    owner: string;
    sight: number;
    veteranLevel: number;
    guardMode: boolean;
    purchaseValue: number;
    primaryWeapon?: any;
    secondaryWeapon?: any;
    deathWeapon?: any;
    attackState?: string;
    direction: number;
    onBridge?: boolean;
    zone?: any;
    buildStatus?: string;
    factory?: {
        deliveringUnit?: string;
        status: string;
    };
    rallyPoint?: any;
    isPoweredOn?: boolean;
    hasWrenchRepair?: boolean;
    turretFacing?: number;
    turretNo?: number;
    garrisonUnitCount?: number;
    garrisonUnitsMax?: number;
    passengerSlotCount?: number;
    passengerSlotMax?: number;
    isIdle: boolean;
    canMove?: boolean;
    velocity?: any;
    stance?: string;
    harvestedOre?: number;
    harvestedGems?: number;
    ammo?: number;
    isWarpedOut: boolean;
    isCloaked?: boolean;
    mindControlledBy?: string;
    tntTimer?: number;
    /**
     * Ares Ivan bomb charge state. Absent when the object cannot carry a
     * charge at all (no TntChargeTrait), so vanilla rulesets never see it.
     */
    tntCharge?: {
        /** True while a bomb charge is attached. */
        hasCharge: boolean;
        /** Ticks left on the charge; a death bomb has no finite timer. */
        ticksLeft: number;
        /** True when the charge detonates together with its victim. */
        deathBomb: boolean;
        /** True when a bomb-disarm weapon can remove the charge. */
        canBeDisarmed: boolean;
        /** The authored `IvanBomb.Warhead` name the charge will detonate with. */
        warhead?: string;
    };
    /**
     * Ares PoweredBy state. Absent when the TechnoType authors no
     * `PoweredBy` list, so vanilla rulesets never see it.
     */
    aresPoweredBy?: {
        /** True while at least one authored provider is online. */
        powered: boolean;
        /** True while the unit is shut down for lack of power. */
        offline: boolean;
        /** The authored provider building type names. */
        providers: string[];
    };
    /**
     * Ares AttachEffect state. Absent when the TechnoType authors no
     * AttachEffect fields, so vanilla rulesets never see it.
     */
    aresAttachEffect?: {
        /** True when an active effect weakens the unit. */
        weakened: boolean;
        /** The aggregate armour multiplier of the active effects. */
        armorMultiplier: number;
        /** The aggregate firepower multiplier of the active effects. */
        firepowerMultiplier: number;
        /** The aggregate rate-of-fire multiplier of the active effects. */
        rofMultiplier: number;
    };
}
