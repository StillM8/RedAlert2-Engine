import { fnv32aStrings } from "@/util/math";
import { ObjectType } from "@/engine/type/ObjectType";
import { LocomotorType } from "@/game/type/LocomotorType";
import { ObjectDisguiseChangeEvent } from "@/game/event/ObjectDisguiseChangeEvent";
import { SideType } from "@/game/SideType";
import { AttackTrait, AttackState } from "@/game/gameobject/trait/AttackTrait";
import { NotifyDamage } from "@/game/gameobject/trait/interface/NotifyDamage";
import { NotifySpawn } from "@/game/gameobject/trait/interface/NotifySpawn";
import { NotifyTick } from "@/game/gameobject/trait/interface/NotifyTick";
import { MoveTrait, MoveState } from "@/game/gameobject/trait/MoveTrait";
export class DisguiseTrait {
    readonly deterministicStateKey: string = "DisguiseTrait";
    private isActive: boolean;
    private cooldownTicks: number;
    private disguisedAs?: {
        rules: any;
        owner: any;
    };
    constructor(private readonly phobosDisguiseSpeedEnabled: boolean = false) {
        this.isActive = false;
        this.cooldownTicks = 0;
    }
    captureState(): Record<string, unknown> {
        return {
            version: 1,
            active: this.isActive,
            cooldownTicks: this.cooldownTicks,
            disguiseName: this.disguisedAs?.rules?.name ?? null,
            disguiseType: this.disguisedAs?.rules?.type ?? null,
            ownerIndex: this.disguisedAs?.owner?.playerListIndex ?? null,
        };
    }
    restoreState(state: any, context: { resolveRules?: (name: string, type: ObjectType) => any; resolvePlayerByIndex?: (index: number) => any; strict?: boolean } = {}): void {
        if (!state || state.version !== 1 || typeof state.active !== "boolean" ||
            !Number.isSafeInteger(state.cooldownTicks) || state.cooldownTicks < 0) {
            throw new Error("Invalid disguise state");
        }
        this.isActive = state.active;
        this.cooldownTicks = state.cooldownTicks;
        if (state.disguiseName === null) {
            this.disguisedAs = undefined;
            return;
        }
        const rules = context.resolveRules?.(state.disguiseName, state.disguiseType);
        const owner = state.ownerIndex === null ? undefined : context.resolvePlayerByIndex?.(state.ownerIndex);
        if ((!rules || (state.ownerIndex !== null && !owner)) && context.strict) {
            throw new Error("Cannot restore disguise: unresolved");
        }
        this.disguisedAs = rules ? { rules, owner } : undefined;
    }
    isDisguised(): boolean {
        return this.isActive;
    }
    /**
     * The trait's contribution to the lockstep fingerprint.
     *
     * A disguised unit shows another unit's type, so the enemy sees and
     * shoots at something else, and the cooldown decides when it may
     * disguise again.
     */
    getHash(): number {
        return fnv32aStrings([
            "DisguiseTrait",
            this.isActive ? 1 : 0,
            this.cooldownTicks,
            this.disguisedAs?.rules?.name ?? "-",
            this.disguisedAs?.rules?.type ?? -1,
            this.disguisedAs?.owner?.playerListIndex ?? -1,
        ]);
    }
    getDisguise(): {
        rules: any;
        owner: any;
    } | undefined {
        return this.isActive ? this.disguisedAs : undefined;
    }
    /** Phobos v0.4.0.2 TechnoClass_GetMaxSpeed uses the logical disguise,
     * not any observer's ability to see through it. For ordinary infantry
     * both rules already encode the same walking lepton-speed scale. Do not
     * substitute terrain or a different/exotic locomotor's converted speed. */
    getMovementSpeedOverride(sourceRules: any): number | undefined {
        if (!this.phobosDisguiseSpeedEnabled ||
            sourceRules?.phobosUseDisguiseMovementSpeed !== true ||
            sourceRules.type !== ObjectType.Infantry ||
            sourceRules.locomotor !== LocomotorType.Infantry) {
            return undefined;
        }
        const disguise = this.getDisguise()?.rules;
        return disguise?.type === ObjectType.Infantry &&
            disguise.locomotor === LocomotorType.Infantry &&
            Number.isFinite(disguise.speed) && disguise.speed >= 0
            ? disguise.speed : undefined;
    }
    hasTerrainDisguise(): boolean {
        return this.getDisguise()?.rules.type === ObjectType.Terrain;
    }
    disguiseAs(target: any, gameObject: any, context: any): void {
        this.disguisedAs = { rules: target.rules, owner: target.owner };
        this.isActive = true;
        context.events.dispatch(new ObjectDisguiseChangeEvent(gameObject));
    }
    revealDisguise(gameObject: any, context: any): void {
        this.cooldownTicks = context.rules.general.infantryBlinkDisguiseTime;
        this.isActive = false;
        context.events.dispatch(new ObjectDisguiseChangeEvent(gameObject));
    }
    /** Phobos RemoveDisguise: revealing a spy does not add a mirage cooldown.
     * A vehicle follows the engine's existing temporary-reveal lifecycle. */
    removeOnImpact(gameObject:any,context:any):void {
        if(!this.isActive)return;
        if(gameObject.isInfantry()){
            this.isActive=false;
            context.events.dispatch(new ObjectDisguiseChangeEvent(gameObject));
        }else if(gameObject.isVehicle()){
            this.revealDisguise(gameObject,context);
        }
    }
    [NotifySpawn.onSpawn](gameObject: any, context: any): void {
        if (!this.disguisedAs &&
            gameObject.rules.permaDisguise &&
            gameObject.isInfantry() &&
            gameObject.owner.country) {
            // Phobos v0.4.0.2 TechnoClass_Init_DefaultDisguise assigns a
            // resolved InfantryType and the actual owner before falling back
            // to the stock/Ares side defaults. Only the creation-time permanent
            // infantry disguise lifecycle is extended here.
            const authored = context.rules.phobosEdition === "0.4.0.2"
                ? gameObject.rules.phobosDefaultDisguise : undefined;
            if (authored) {
                const candidates = context.rules.infantryRules as ReadonlyMap<string, any>;
                const folded = authored.toLowerCase();
                const alternatives = [...candidates.keys()].filter(name => name.toLowerCase() === folded);
                const infantryRules = candidates.get(authored) ??
                    (alternatives.length === 1 ? candidates.get(alternatives[0]) : undefined);
                if (infantryRules) {
                    this.disguisedAs = { rules: infantryRules, owner: gameObject.owner };
                    this.isActive = true;
                    return;
                }
            }
            const defaultDisguise = gameObject.owner.country.sideDefinition?.defaultDisguise ??
                this.getDefaultInfantryDisguise(gameObject.owner.country.side, context.rules.general);
            if (defaultDisguise) {
                const infantryRules = context.rules.getObject(defaultDisguise, ObjectType.Infantry);
                this.disguisedAs = { rules: infantryRules, owner: gameObject.owner };
                this.isActive = true;
            }
        }
    }
    getDefaultInfantryDisguise(side: SideType, generalRules: any): string | undefined {
        switch (side) {
            case SideType.GDI:
                return generalRules.alliedDisguise;
            case SideType.Nod:
                return generalRules.sovietDisguise;
            case SideType.Yuri:
                // YR: [General]->ThirdDisguise (INIT); absent in RA2 rules.
                return generalRules.thirdDisguise || generalRules.sovietDisguise;
            default:
                return undefined;
        }
    }
    [NotifyTick.onTick](gameObject: any, context: any): void {
        if (!gameObject.rules.permaDisguise) {
            if (gameObject.attackTrait?.attackState === AttackState.JustFired ||
                gameObject.moveTrait.moveState !== MoveState.Idle) {
                this.revealDisguise(gameObject, context);
            }
            else if (this.cooldownTicks > 0) {
                this.cooldownTicks--;
            }
            else if (!this.isActive && gameObject.rules.disguiseWhenStill) {
                this.isActive = true;
                this.disguisedAs = {
                    rules: this.selectRandomMirageDisguise(context),
                    owner: undefined
                };
                context.events.dispatch(new ObjectDisguiseChangeEvent(gameObject));
            }
        }
    }
    [NotifyDamage.onDamage](gameObject: any, context: any): void {
        this.revealDisguise(gameObject, context);
    }
    selectRandomMirageDisguise(context: any): any {
        const disguises = context.rules.general.defaultMirageDisguises;
        if (!disguises.length) {
            throw new Error("No default mirage disguises are defined");
        }
        const randomDisguise = disguises[context.generateRandomInt(0, disguises.length - 1)];
        return context.rules.getObject(randomDisguise, ObjectType.Terrain);
    }
}
