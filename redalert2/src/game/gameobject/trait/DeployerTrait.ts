import { weaponHasAmmo } from "@/extensions/ares/AresWeaponAmmo";
import { StanceType } from "../infantry/StanceType";
import { NotifyTick } from "./interface/NotifyTick";
enum DeployFireState {
    None = 0,
    PreparingToFire = 1,
    FiringUp = 2,
    Firing = 3
}
interface GameObject {
    isInfantry(): boolean;
    stance: StanceType;
    ammo: number;
    art: {
        fireUp: number;
    };
    isFiring: boolean;
    onBridge: boolean;
    tile: any;
    primaryWeapon?: Weapon;
    secondaryWeapon?: Weapon;
    armedTrait?: {
        getDeployFireWeapon(): Weapon | undefined;
    };
    rules: {
        undeployDelay?: number;
        isDesolator?: boolean;
        /**
         * Antares `IsDesolator.RadDependant`: the Desolator's radiation
         * follows the radiation level of the tile it stands on.
         */
        isDesolatorRadDependant?: boolean;
        immuneToRadiation?: boolean;
    };
}
interface Weapon {
    rules: {
        areaFire?: boolean;
        fireOnce?: boolean;
        radLevel?: number;
    };
    fire(target: any, context: any): void;
    getCooldownTicks(): number;
    resetCooldown(): void;
}
interface GameContext {
    map: {
        tileOccupation: {
            getBridgeOnTile(tile: any): any;
        };
    };
    mapRadiationTrait: {
        getRadSiteLevel(tile: any): number;
    };
    rules: {
        radiation: {
            radDurationMultiple: number;
            radLevelDelay: number;
        };
    };
    createTarget(bridge: any, tile: any): any;
}
export class DeployerTrait implements NotifyTick {
    readonly deterministicStateKey: string = "DeployerTrait";
    private gameObject: GameObject;
    private deployed: boolean = false;
    private deployFireDelay: number = 0;
    private deployFireState: DeployFireState = DeployFireState.None;
    private fireUpDelay: number = 0;
    private deployFireCount: number = 0;
    private deployWeapon?: Weapon;
    private undeployDelay?: number;
    constructor(gameObject: GameObject) {
        this.gameObject = gameObject;
    }
    isDeployed(): boolean {
        return this.deployed;
    }
    setDeployed(deployed: boolean, useAresSimpleDirectionGate = false): void {
        const wasDeployed = this.deployed;
        if ((this.deployed = deployed) !== wasDeployed) {
            const gameObject = this.gameObject;
            if (gameObject.isInfantry()) {
                gameObject.stance = deployed ? StanceType.Deployed : StanceType.None;
            }
            if (deployed) {
                this.deployFireState = DeployFireState.PreparingToFire;
                this.turnToDeployDir(useAresSimpleDirectionGate);
                const deployWeapon = gameObject.armedTrait?.getDeployFireWeapon();
                this.deployWeapon = deployWeapon?.rules.areaFire &&
                    (!gameObject.rules.isDesolator || gameObject.rules.immuneToRadiation)
                    ? deployWeapon
                    : undefined;
                const otherWeapon = deployWeapon === gameObject.primaryWeapon
                    ? gameObject.secondaryWeapon
                    : gameObject.primaryWeapon;
                this.deployFireDelay = 15 + (otherWeapon?.getCooldownTicks() ?? 0);
                this.deployFireCount = 0;
                this.undeployDelay = gameObject.rules.undeployDelay || undefined;
            }
            else {
                if (this.deployFireState === DeployFireState.FiringUp) {
                    gameObject.isFiring = false;
                }
                this.deployFireState = DeployFireState.None;
                this.deployWeapon = undefined;
            }
        }
    }
    toggleDeployed(useAresSimpleDirectionGate = false): void {
        this.setDeployed(!this.isDeployed(), useAresSimpleDirectionGate);
    }
    /**
     * Face the direction the type declares for deploying.
     *
     * Ares' `DeployDir` gives the direction a unit faces when it deploys:
     * 0 is north and 7 is north-west. The engine stores a facing in
     * degrees, so the eight-way value is scaled by 45. Without the key the
     * unit keeps the facing it already had, which is the behaviour vanilla
     * ships.
     */
    private turnToDeployDir(useAresSimpleDirectionGate: boolean): void {
        const gameObject = this.gameObject as any;
        // The ordinary simple-vehicle deploy does not need a turn when the
        // effective type declares no deployment animation or landing request.
        // Keep infantry and alternate extension profiles on their prior path.
        if (useAresSimpleDirectionGate && !gameObject.isInfantry() &&
            gameObject.rules?.aresAntaresType?.skipUnanimatedSimpleDeployDir === true) {
            return;
        }
        const deployDir = gameObject.rules?.aresAntaresType?.deployDir;
        if (typeof deployDir !== "number" || !Number.isFinite(deployDir)) {
            return;
        }
        gameObject.direction = (deployDir * 45) % 360;
        if (gameObject.spinVelocity !== undefined) {
            gameObject.spinVelocity = 0;
        }
    }
    /**
     * Turn into the type this one deploys into.
     *
     * Ares' `Convert.Deploy` names the type a simple-deployer becomes once
     * its deploy completed. Without the key the unit keeps its own type,
     * which is the behaviour vanilla ships.
     */
    private convertOnDeploy(context: GameContext): void {
        const gameObject = this.gameObject as any;
        const target = gameObject.rules?.aresAntaresType?.convert?.deploy;
        if (typeof target !== "string" || !target || target === gameObject.name) {
            return;
        }
        gameObject.aresConvertTrait?.convertOnDeploy?.(target, context);
    }
    [NotifyTick.onTick](gameObject: GameObject, context: GameContext): void {
        if (this.undeployDelay !== undefined) {
            if (this.undeployDelay > 0) {
                this.undeployDelay--;
            }
            if (this.undeployDelay <= 0 &&
                [DeployFireState.None, DeployFireState.PreparingToFire].includes(this.deployFireState)) {
                this.undeployDelay = undefined;
                this.setDeployed(false);
                return;
            }
        }
        if (this.deployWeapon && this.deployFireState !== DeployFireState.None) {
            if (this.deployFireState === DeployFireState.PreparingToFire) {
                if (this.deployFireDelay > 0) {
                    this.deployFireDelay--;
                    return;
                }
                if (!weaponHasAmmo(gameObject, this.deployWeapon)) {
                    return;
                }
                if (this.computeDeployFireCooldown(this.deployWeapon, context) > 0) {
                    return;
                }
                this.fireUpDelay = Math.max(1, gameObject.art.fireUp);
                this.deployFireState = DeployFireState.FiringUp;
            }
            if (this.deployFireState === DeployFireState.FiringUp) {
                gameObject.isFiring = true;
                if (this.fireUpDelay > 0) {
                    this.fireUpDelay--;
                    return;
                }
                this.deployFireState = DeployFireState.Firing;
                // Antares Convert.Deploy: the type the unit turns into once
                // its deploy completed.
                this.convertOnDeploy(context);
            }
            if (this.deployFireState === DeployFireState.Firing) {
                gameObject.isFiring = false;
                if (!weaponHasAmmo(gameObject, this.deployWeapon)) {
                    this.deployFireState = DeployFireState.PreparingToFire;
                    return;
                }
                const bridge = gameObject.onBridge
                    ? context.map.tileOccupation.getBridgeOnTile(gameObject.tile)
                    : undefined;
                this.deployWeapon.fire(context.createTarget(bridge, gameObject.tile), context);
                this.deployFireCount++;
                const otherWeapon = this.deployWeapon === gameObject.primaryWeapon
                    ? gameObject.secondaryWeapon
                    : gameObject.primaryWeapon;
                otherWeapon?.resetCooldown();
                if (this.deployWeapon.rules.fireOnce) {
                    this.deployFireState = DeployFireState.None;
                    this.deployWeapon = undefined;
                }
                else {
                    this.deployFireState = DeployFireState.PreparingToFire;
                }
            }
        }
    }
    private computeDeployFireCooldown(weapon: Weapon, context: GameContext): number {
        // Antares `IsDesolator.RadDependant`: a Desolator whose radiation
        // depends on another setting (the tile's radiation level) fires on
        // that radiation timer instead of the weapon's own cooldown. An
        // explicit `IsDesolator.RadDependant=no` drops the dependency and the
        // Desolator uses the ordinary weapon cooldown.
        //
        // The flag defaults to the type's own `IsDesolator` value, exactly
        // like Antares, so an un-authored Desolator keeps the vanilla
        // radiation-timer behaviour.
        if (this.gameObject.rules.isDesolator &&
            this.gameObject.rules.isDesolatorRadDependant !== false &&
            this.gameObject.rules.immuneToRadiation &&
            weapon.rules.radLevel &&
            weapon.rules.areaFire) {
            const tile = this.gameObject.tile;
            const radLevel = context.mapRadiationTrait.getRadSiteLevel(tile);
            if (!radLevel) {
                return 0;
            }
            const radiation = context.rules.radiation;
            let cooldown = Math.max(0, radLevel * radiation.radDurationMultiple - radiation.radLevelDelay);
            if (this.deployFireCount === 1) {
                const radDuration = radiation.radDurationMultiple * weapon.rules.radLevel!;
                cooldown = Math.max(0, cooldown - Math.floor(0.25 * radDuration));
            }
            return cooldown;
        }
        return weapon.getCooldownTicks();
    }
    captureState(): Record<string, unknown> {
        return {
            version: 1,
            deployed: this.deployed,
            deployFireDelay: this.deployFireDelay,
            deployFireState: this.deployFireState,
            fireUpDelay: this.fireUpDelay,
            deployFireCount: this.deployFireCount,
            undeployDelay: this.undeployDelay ?? null,
        };
    }
    restoreState(state: unknown): void {
        if (!state || typeof state !== "object" || (state as any).version !== 1 ||
            typeof (state as any).deployed !== "boolean" ||
            !Number.isSafeInteger((state as any).deployFireDelay) || (state as any).deployFireDelay < 0 ||
            !Number.isSafeInteger((state as any).deployFireState) ||
            !Number.isSafeInteger((state as any).fireUpDelay) || (state as any).fireUpDelay < 0 ||
            !Number.isSafeInteger((state as any).deployFireCount) || (state as any).deployFireCount < 0) {
            throw new Error("Invalid deployer state");
        }
        this.deployed = (state as any).deployed;
        this.deployFireDelay = (state as any).deployFireDelay;
        this.deployFireState = (state as any).deployFireState;
        this.fireUpDelay = (state as any).fireUpDelay;
        this.deployFireCount = (state as any).deployFireCount;
        this.undeployDelay = (state as any).undeployDelay === null ? undefined : (state as any).undeployDelay;
    }
    getHash(): number {
        return this.deployed ? 1 : 0;
    }
    debugGetState(): {
        deployed: boolean;
    } {
        return { deployed: this.deployed };
    }
    dispose(): void {
        this.gameObject = undefined as any;
    }
}
