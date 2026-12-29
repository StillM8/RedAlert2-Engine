import { isOrdinaryGarrisonWeaponHost } from "./GarrisonOccupyWeapon";
import { Weapon } from "@/game/Weapon";
import { fnv32aStrings } from "@/util/math";
import { WeaponType } from "@/game/WeaponType";
import { NotifyTick } from "@/game/gameobject/trait/interface/NotifyTick";
import { NotifyDestroy } from "@/game/gameobject/trait/interface/NotifyDestroy";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import { isNotNullOrUndefined } from "@/util/typeGuard";
import { shouldSuppressAresDeathWeapon } from "@/extensions/ares/AresWarheadExtensions";
import type { NpatchEdition } from "@/extensions/npatch/Edition";
import { npatchImmediateAirborneDeath } from "@/extensions/npatch/AircraftDeath";
import type { ZoneType } from "@/game/gameobject/unit/ZoneType";
interface GameObject {
    veteranLevel: VeteranLevel;
    rules: GameObjectRules;
    art: GameObjectArt;
    name: string;
    explodes: boolean;
    crashableTrait?: any;
    garrisonTrait?:{getOccupantWeaponSource():{id:number;name:string}|undefined};
    isCrashing?: boolean;
    zone?: ZoneType;
    tile: any;
    transportTrait?: {
        units: GameObject[];
    };
    isVehicle(): boolean;
    isInfantry(): boolean;
    isAircraft?(): boolean;
}
interface GameObjectRules {
    explodes?: boolean;
    weaponCount?: number;
    isGattling: boolean;
    weaponStages: number;
    elitePrimary?: string;
    primary?: string;
    eliteSecondary?: string;
    secondary?: string;
    deathWeapon?: string;
    combatDamage: {
        deathWeapon?: string;
    };
    guardRange: number;
    deployFire?: boolean;
    deployFireWeapon?: WeaponType;
    isDesolator?: boolean;
    getEliteWeaponAtIndex(index: number): string | undefined;
    getWeaponAtIndex(index: number): string | undefined;
}
interface GameObjectArt {
    elitePrimaryFireFlh?: any;
    primaryFireFlh?: any;
    eliteSecondaryFireFlh?: any;
    secondaryFireFlh?: any;
    getSpecialWeaponFlh(index: number): any;
}
interface DestroyContext {
    weapon?: {
        warhead: {
            rules: {
                temporal: boolean;
                aresExtension?: {
                    deathWeaponSuppression?: {
                        vehicles: boolean;
                        infantry: boolean;
                        types: string[];
                    };
                };
            };
        };
        rules: {
            suicide: boolean;
        };
    };
    obj?: GameObject;
}
interface Target {
    readonly rules?: { npatchEdition?: NpatchEdition };
    createTarget(obj: GameObject, tile: any): any;
}
export interface PreparedOccupiedGarrisonWeapon {
    readonly trait:ArmedTrait;
    readonly source:{id:number;name:string};
    readonly weapon:Weapon;
}
export class ArmedTrait implements NotifyTick, NotifyDestroy {
    readonly deterministicStateKey: string = "ArmedTrait";
    private gameObject: GameObject;
    private rules: GameObjectRules;
    private specialWeaponIndex: number = 0;
    private guardWeaponRangeOverride?: number;
    public primaryWeapon?: Weapon;
    public secondaryWeapon?: Weapon;
    public deathWeapon?: Weapon;
    constructor(gameObject: GameObject, rules: GameObjectRules) {
        this.gameObject = gameObject;
        this.rules = rules;
        this.specialWeaponIndex = 0;
        const isElite = gameObject.veteranLevel === VeteranLevel.Elite;
        if (gameObject.rules.weaponCount) {
            if (gameObject.rules.isGattling) {
                this.selectGattlingStage(0, isElite);
            }
            else {
                this.selectSpecialWeapon(0, isElite);
            }
            this.guardWeaponRangeOverride = this.primaryWeapon?.range;
        }
        else {
            this.selectStandardWeapons(isElite);
        }
    }
    private selectStandardWeapons(isElite: boolean = false): void {
        const gameObject = this.gameObject;
        const primaryWeaponName = (isElite && gameObject.rules.elitePrimary) || gameObject.rules.primary;
        if (primaryWeaponName) {
            const fireFlh = isElite ? gameObject.art.elitePrimaryFireFlh : gameObject.art.primaryFireFlh;
            this.primaryWeapon = Weapon.factory(primaryWeaponName, WeaponType.Primary, gameObject as any, this.rules as any, fireFlh);
        }
        else {
            this.primaryWeapon = undefined;
        }
        const secondaryWeaponName = (isElite && gameObject.rules.eliteSecondary) || gameObject.rules.secondary;
        if (secondaryWeaponName) {
            const fireFlh = isElite ? gameObject.art.eliteSecondaryFireFlh : gameObject.art.secondaryFireFlh;
            this.secondaryWeapon = Weapon.factory(secondaryWeaponName, WeaponType.Secondary, gameObject as any, this.rules as any, fireFlh);
        }
        else {
            this.secondaryWeapon = undefined;
        }
        if (gameObject.explodes || gameObject.crashableTrait) {
            const deathWeaponName = gameObject.rules.deathWeapon ||
                (gameObject.crashableTrait && this.secondaryWeapon?.rules.name) ||
                this.primaryWeapon?.rules.name ||
                this.rules.combatDamage.deathWeapon;
            this.deathWeapon = Weapon.factory(deathWeaponName, WeaponType.DeathWeapon, gameObject as any, this.rules as any);
        }
    }
    private selectSpecialWeapon(index: number, isElite: boolean = false): void {
        const gameObject = this.gameObject;
        const weaponCount = gameObject.rules.weaponCount;
        if (!weaponCount || weaponCount < 1) {
            throw new Error(`Object "${gameObject.name}" doesn't support special weapons`);
        }
        if (weaponCount - 1 < index) {
            throw new RangeError(`Weapon index ${index} out of bounds (max ${weaponCount}) for object ${gameObject.name}`);
        }
        const weaponName = (isElite && gameObject.rules.getEliteWeaponAtIndex(index)) ||
            gameObject.rules.getWeaponAtIndex(index);
        if (!weaponName) {
            throw new Error(`Missing weapon at index ${index} for object "${gameObject.name}"`);
        }
        const fireFlh = gameObject.art.getSpecialWeaponFlh(index);
        this.primaryWeapon = Weapon.factory(weaponName, WeaponType.Primary, gameObject as any, this.rules as any, fireFlh);
        this.secondaryWeapon = undefined;
        this.specialWeaponIndex = index;
        this.deathWeapon = (this.primaryWeapon.rules as any).suicide
            ? Weapon.factory(gameObject.rules.deathWeapon || this.primaryWeapon.name, WeaponType.DeathWeapon, gameObject as any, this.rules as any)
            : undefined;
    }
    /**
     * Gattling stage n (0-based) arms the pair Weapon(2n+1)/Weapon(2n+2):
     * anti-ground as primary, anti-air as secondary — so the regular
     * air/ground weapon selection keeps working per stage.
     */
    public selectGattlingStage(stage: number, isElite: boolean = false): void {
        const gameObject = this.gameObject;
        const stages = Math.max(1, gameObject.rules.weaponStages);
        const clampedStage = Math.max(0, Math.min(stages - 1, stage));
        const groundIndex = 2 * clampedStage;
        const airIndex = 2 * clampedStage + 1;
        const groundName = (isElite && gameObject.rules.getEliteWeaponAtIndex(groundIndex)) ||
            gameObject.rules.getWeaponAtIndex(groundIndex);
        const airName = (isElite && gameObject.rules.getEliteWeaponAtIndex(airIndex)) ||
            gameObject.rules.getWeaponAtIndex(airIndex);
        this.primaryWeapon = groundName
            ? Weapon.factory(groundName, WeaponType.Primary, gameObject as any, this.rules as any, gameObject.art.getSpecialWeaponFlh(groundIndex))
            : undefined;
        this.secondaryWeapon = airName
            ? Weapon.factory(airName, WeaponType.Secondary, gameObject as any, this.rules as any, gameObject.art.getSpecialWeaponFlh(airIndex))
            : undefined;
        this.specialWeaponIndex = clampedStage;
    }
    public toggleEliteWeapons(isElite: boolean): void {
        if (this.gameObject.rules.weaponCount) {
            if (this.gameObject.rules.isGattling) {
                this.selectGattlingStage(this.specialWeaponIndex, isElite);
            }
            else {
                this.selectSpecialWeapon(this.specialWeaponIndex, isElite);
            }
        }
        else {
            this.selectStandardWeapons(isElite);
        }
    }
    public getSpecialWeaponIndex(): number {
        return this.specialWeaponIndex;
    }
    /**
     * Canonical firing state: the selected weapon/stage decides what fires,
     * and each weapon's cooldown/burst position decides when. Elite rank is
     * already visible through VeteranTrait; weapon selection re-derives from
     * it, so only runtime-mutable state is fingerprinted here.
     */
    captureState(): Record<string, unknown> {
        return {
            version: 1,
            specialWeaponIndex: this.specialWeaponIndex,
            guardWeaponRangeOverride: this.guardWeaponRangeOverride ?? null,
            weapons: [this.primaryWeapon, this.secondaryWeapon, this.deathWeapon]
                .map(weapon => weapon ? { name: weapon.rules.name, type: weapon.type, state: weapon.captureState?.() } : null),
        };
    }
    /** Prepare the actual ordinary GarrisonTrait-created primary, without
     * changing live armed state. The source comes from validated saved
     * membership and loaded infantry rules, never the saved weapon name. */
    prepareOccupiedGarrisonWeapon(state:unknown,source:{id:number;name:string}):PreparedOccupiedGarrisonWeapon {
        const value=state as any;
        if(!isOrdinaryGarrisonWeaponHost(this.gameObject)||value?.version!==1||
            value.specialWeaponIndex!==0||value.guardWeaponRangeOverride!==null||
            !Array.isArray(value.weapons)||value.weapons.length!==3||value.weapons[1]!==null||value.weapons[2]!==null)
            throw Error("Invalid occupied garrison primary checkpoint");
        const primary=value.weapons[0],weapon=Weapon.factory(source.name,WeaponType.Primary,this.gameObject as any,this.rules as any);
        if(!primary||primary.name!==weapon.rules.name||primary.type!==WeaponType.Primary||
            primary.state?.burstsLeft!==0||primary.state?.burstIndex!==0)
            throw Error("Invalid occupied garrison primary identity or unsettled burst");
        // Existing Weapon v1 validation restores only into this detached,
        // prepared instance. A malformed cooldown cannot clear the real host.
        weapon.restoreState(primary.state);
        return {trait:this,source,weapon};
    }
    restoreState(state: unknown,context:{occupiedGarrisonWeapon?:PreparedOccupiedGarrisonWeapon}={}): void {
        const prepared=context.occupiedGarrisonWeapon;
        if(prepared){
            const source=this.gameObject.garrisonTrait?.getOccupantWeaponSource();
            if(prepared.trait!==this||source?.id!==prepared.source.id||source.name!==prepared.source.name||
                !isOrdinaryGarrisonWeaponHost(this.gameObject))
                throw Error("Cannot restore occupied garrison primary: source mismatch");
            this.specialWeaponIndex=0;
            this.guardWeaponRangeOverride=undefined;
            this.primaryWeapon=prepared.weapon;
            this.secondaryWeapon=undefined;
            this.deathWeapon=undefined;
            return;
        }
        if (!state || typeof state !== "object" || (state as any).version !== 1 ||
            !Number.isSafeInteger((state as any).specialWeaponIndex) || (state as any).specialWeaponIndex < 0 ||
            !Array.isArray((state as any).weapons) || (state as any).weapons.length !== 3) {
            throw new Error("Invalid armed state");
        }
        const isElite = this.gameObject.veteranLevel === VeteranLevel.Elite;
        if (this.gameObject.rules.weaponCount) {
            if (this.gameObject.rules.isGattling) this.selectGattlingStage((state as any).specialWeaponIndex, isElite);
            else this.selectSpecialWeapon((state as any).specialWeaponIndex, isElite);
        }
        else {
            this.selectStandardWeapons(isElite);
        }
        this.guardWeaponRangeOverride = (state as any).guardWeaponRangeOverride === null ? undefined : (state as any).guardWeaponRangeOverride;
        const entries = (state as any).weapons as any[];
        for (const entry of entries) {
            if (!entry) continue;
            const weapon = [this.primaryWeapon, this.secondaryWeapon, this.deathWeapon]
                .find(candidate => candidate?.rules?.name === entry.name && candidate.type === entry.type);
            if (!weapon || !entry.state) throw new Error("Cannot restore armed weapon state");
            weapon.restoreState?.(entry.state);
        }
    }
    getHash(): number {
        return fnv32aStrings([
            "ArmedTrait",
            this.specialWeaponIndex,
            this.guardWeaponRangeOverride ?? -1,
            this.primaryWeapon?.getHash() ?? 0,
            this.secondaryWeapon?.getHash() ?? 0,
            this.deathWeapon?.getHash() ?? 0,
        ]);
    }
    public computeGuardScanRange(weapon?: Weapon): number {
        const maxWeaponRange = this.guardWeaponRangeOverride ??
            [this.primaryWeapon, this.secondaryWeapon]
                .filter(w => w && (w === weapon || (w.rules as any).neverUse))
                .reduce((max, w) => Math.max(max, w!.range), 0);
        const guardRange = Math.max(maxWeaponRange, this.gameObject.rules.guardRange);
        return Math.min(15, 2 * guardRange - 1);
    }
    public getDeployFireWeapon(): Weapon | undefined {
        if (this.gameObject.rules.isDesolator) {
            return this.secondaryWeapon;
        }
        if (this.gameObject.rules.deployFire) {
            return this.gameObject.rules.deployFireWeapon === WeaponType.Primary
                ? this.primaryWeapon
                : this.secondaryWeapon;
        }
        return undefined;
    }
    public isEquippedWithWeapon(weapon: Weapon): boolean {
        return [this.primaryWeapon, this.secondaryWeapon].includes(weapon);
    }
    public getWeapons(): Weapon[] {
        return [this.primaryWeapon, this.secondaryWeapon].filter(isNotNullOrUndefined);
    }
    [NotifyTick.onTick](): void {
        this.primaryWeapon?.tick();
        this.secondaryWeapon?.tick();
    }
    [NotifyDestroy.onDestroy](gameObject: GameObject, target: Target, context?: DestroyContext): void {
        const killingWeapon = context?.weapon as any;
        let deathWeapon = this.deathWeapon;
        // Extended #169 bug 44: a declared DeathWeapon must also take effect
        // when the actual selected, self-consuming weapon is non-primary.
        // Do not arm the object for unrelated enemy destruction (or synthesize
        // an unnamed effect): only this actor's actual self-trigger qualifies.
        const namedSelfEffect = !deathWeapon && target.rules?.npatchEdition === "extended-169" &&
            context?.obj === gameObject && killingWeapon?.rules?.suicide === true &&
            (killingWeapon === this.primaryWeapon || killingWeapon === this.secondaryWeapon)
                ? gameObject.rules.deathWeapon
                : undefined;
        if (!deathWeapon && !namedSelfEffect)
            return;
        const killingWarhead = killingWeapon?.warhead ?? killingWeapon;
        if (killingWarhead?.rules?.temporal)
            return;
        if (target.rules?.npatchEdition === "extended-169" &&
            killingWarhead?.rules?.suppressesInfantryDeathWeapon && gameObject.isInfantry())
            return;
        if (gameObject.crashableTrait && !gameObject.isCrashing &&
            !npatchImmediateAirborneDeath(target.rules?.npatchEdition, gameObject))
            return;
        if (context?.obj?.isVehicle() &&
            context.weapon?.rules.suicide &&
            context.obj.transportTrait?.units.find(unit => unit === gameObject))
            return;
        // Antares `DeathWeapon.Suppress*`: the killing warhead may stop the
        // victim from firing its own death weapon. The killing weapon is
        // carried either as the weapon object or as the weapon rules,
        // depending on the call path.
        const suppression = killingWarhead?.rules?.aresExtension?.deathWeaponSuppression;
        if (shouldSuppressAresDeathWeapon(suppression, gameObject as any)) {
            return;
        }
        if (!deathWeapon && namedSelfEffect) {
            // An invalid named declaration is not a reason to interrupt the
            // object's already underway destruction or invent another effect.
            try {
                deathWeapon = Weapon.factory(namedSelfEffect, WeaponType.DeathWeapon, gameObject as any, this.rules as any);
            }
            catch {
                console.warn(`[NPatch] Unresolved DeathWeapon "${namedSelfEffect}" for ${gameObject.name}`);
                return;
            }
        }
        deathWeapon?.fire(target.createTarget(gameObject, gameObject.tile), target as any);
    }
    public dispose(): void {
        this.gameObject = undefined!;
        this.primaryWeapon = undefined;
        this.secondaryWeapon = undefined;
        this.deathWeapon = undefined;
    }
}
