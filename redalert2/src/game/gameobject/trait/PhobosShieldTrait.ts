import { clampShieldHit, type ShieldHitLimits, type ShieldDefinition } from "@/extensions/phobos/ShieldRules";
import { NotifyTick } from "./interface/NotifyTick";
import { fnv32aStrings } from "@/util/math";

/** HP and simulation-frame deadlines of one built-in ShieldType. */
export class PhobosShieldTrait {
    readonly deterministicStateKey = "PhobosShieldTrait";
    private hitPoints: number;
    private healAt: number | null = null;
    private respawnAt: number | null = null;
    constructor(readonly definition: ShieldDefinition) {
        this.hitPoints=definition.initialStrength;
    }
    getHitPoints(): number { return this.hitPoints; }
    isActive(): boolean { return this.hitPoints>0; }
    needsRepair(): boolean { return this.isActive() && this.hitPoints < this.definition.strength; }
    /** The detonation path computes each pool's post-armor damage independently.
     * Return the amount passed to body damage resolution. Overflow uses the
     * body/shield damage ratio, not a subtraction in the wrong armor units. */
    absorb(shieldDamage:number,bodyDamage:number, absorbPercent=this.definition.absorbPercent,
           passPercent=this.definition.passPercent, frame=0, limits?:ShieldHitLimits):number {
        if (!this.isActive()) return bodyDamage;
        const original = Math.trunc(shieldDamage * absorbPercent);
        const applied = clampShieldHit(original, this.definition, limits);
        if (applied < 0) {
            if (!this.needsRepair()) return Math.min(0, bodyDamage);
            this.hitPoints = Math.min(this.definition.strength, this.hitPoints - applied);
            // Even the final partly-used repair consumes the entire hit.
            return 0;
        }
        let remaining = Math.trunc(bodyDamage * passPercent);
        if (!applied) return remaining;

        const previous = this.hitPoints;
        this.hitPoints = Math.max(0, previous - applied);
        if (!this.hitPoints) {
            this.breakAt(frame);
            // Overflow uses the amount before the hit floor/ceiling. A raised
            // minimum can break the shield but must not manufacture hull damage.
            if (!this.definition.absorbOverDamage && original > previous && shieldDamage > 0) {
                remaining += Math.max(0, Math.trunc((original - previous) * bodyDamage / shieldDamage));
            }
        } else if (this.definition.healingAmount && this.definition.restartOnDamage) {
            this.healAt = frame + this.definition.combatDelay + this.definition.healingFrames;
        }
        return remaining;
    }
    /** Start the real respawn timer only on an intact → broken transition. */
    breakFromWarhead(frame:number): void {
        if (this.isActive()) this.breakAt(frame);
    }
    private breakAt(frame:number): void {
        this.hitPoints=0;
        this.healAt=null;
        this.respawnAt=this.definition.respawnAmount ? frame+this.definition.respawnFrames : null;
    }
    [NotifyTick.onTick](obj:{isSpawned:boolean;isDestroyed:boolean;isCrashing:boolean},
                        game:{currentTick:number}):void {
        if (!obj.isSpawned || obj.isDestroyed || obj.isCrashing) return;
        const frame=game.currentTick, rules=this.definition;
        if (this.respawnAt!==null && frame>=this.respawnAt) {
            this.respawnAt=null;
            this.hitPoints=rules.respawnAmount;
        }
        if (!this.hitPoints || !rules.healingAmount) return;
        if (this.healAt===null && (this.hitPoints<rules.strength || rules.healingAmount<0)) {
            this.healAt=frame + rules.healingFrames;
        }
        if (this.healAt!==null && frame>=this.healAt) {
            // At most one step per object update, including a zero-frame interval.
            const next=this.hitPoints + rules.healingAmount;
            if (next<=0) this.breakAt(frame);
            else {
                this.hitPoints=Math.min(next,rules.strength);
                this.healAt=next>rules.strength ? null : frame + rules.healingFrames;
            }
        }
    }
    captureState(){return {version:2,type:this.definition.id,hitPoints:this.hitPoints,
        healAt:this.healAt,respawnAt:this.respawnAt};}
    restoreState(state:unknown):void {
        const v=state as {version:number;type:string;hitPoints:number;healAt:number|null;respawnAt:number|null};
        if (!v || (v.version!==1 && v.version!==2) || v.type!==this.definition.id || !Number.isInteger(v.hitPoints) ||
            v.hitPoints<0 || v.hitPoints>this.definition.strength) throw new Error("Invalid Phobos shield state");
        const healAt=v.version===1?null:v.healAt, respawnAt=v.version===1?null:v.respawnAt;
        const deadline=(n:unknown)=>n===null || (typeof n==="number" && Number.isSafeInteger(n) && n>=0);
        if (!deadline(healAt) || !deadline(respawnAt) ||
            (healAt!==null && (!v.hitPoints || !this.definition.healingAmount)) ||
            (respawnAt!==null && (v.hitPoints!==0 || !this.definition.respawnAmount))) {
            throw new Error("Invalid Phobos shield deadline");
        }
        this.hitPoints=v.hitPoints; this.healAt=healAt; this.respawnAt=respawnAt;
    }
    getHash():number {
        const fields:(string|number)[]=[this.deterministicStateKey,this.definition.id,this.hitPoints];
        if (this.healAt!==null || this.respawnAt!==null) {
            fields.push("timers",this.healAt??-1,this.respawnAt??-1);
        }
        return fnv32aStrings(fields);
    }
}
