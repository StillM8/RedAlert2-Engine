import { NotifyOwnerChange } from "./interface/NotifyOwnerChange";
import { fnv32aStrings } from "@/util/math";
import { ARES_SECRET_LAB_PLAN_TYPES, canCountryReceiveSecretLabPlan, resolveSecretLabPlan, sameSecretLabPlan, secretLabPlanCandidates, type AresSecretLabPlan } from "@/extensions/ares/AresSecretLabProduction";

interface State {version:1; plans:AresSecretLabPlan[];}
/** The selected production option belongs to the building, not the house's
 * permanent unlock inventory. This existing object-trait checkpoint path
 * carries it without replaying its RNG roll or introducing a world codec. */
export class AresSecretLabPlanTrait implements NotifyOwnerChange {
    readonly deterministicStateKey="ares-secret-lab-plan";
    private plans:AresSecretLabPlan[]=[];
    constructor(private readonly lab:any,private readonly rules:any){}
    private candidates():any[] {
        return secretLabPlanCandidates(this.lab.rules.secretLabProduction,this.rules.general.secretLabPlanDefaults??[])
            .map(name=>resolveSecretLabPlan(this.rules,name)).filter(Boolean);
    }
    getPlans(): readonly AresSecretLabPlan[] {return this.plans.map(p=>({...p}));}
    provides(rule:any):boolean {
        return !!rule&&this.plans.some(plan=>sameSecretLabPlan(plan,rule));
    }
    private hasActiveOwner():boolean {
        const owner=this.lab.owner;
        return !!(owner?.production&&!owner.isObserver&&!owner.country?.isMultiplayerPassive&&this.lab.isSpawned&&!this.lab.isDestroyed&&!this.lab.isDisposed);
    }
    assign(world:any):void {
        const owner=this.lab.owner;
        if(!this.hasActiveOwner())return;
        const config=this.lab.rules.secretLabProduction;
        if(config.fixed.length){
            if(!this.plans.length){
                this.plans=this.candidates().map(rule=>({name:rule.name,type:rule.type})).filter((plan,i,all)=>all.findIndex(other=>sameSecretLabPlan(other,plan))===i);
            }
            return;
        }
        if(this.plans.length&&!config.generateOnCapture)return;
        const eligible=this.candidates().filter(rule=>canCountryReceiveSecretLabPlan(rule.secretLabProduction,owner.country)&&owner.production.isSecretLabPlanCandidate(rule));
        // Native selection leaves a previously picked boon intact if a new
        // owner has no applicable options. With no previous roll, a future
        // nonpassive assignment can try again.
        if(eligible.length){
            const rule=eligible[world.generateRandomInt(0,eligible.length-1)];
            this.plans=[{name:rule.name,type:rule.type}];
        }
    }
    [NotifyOwnerChange.onChange](_lab:any,_old:any,world:any):void {this.assign(world);}
    captureState():State {return {version:1,plans:this.plans.map(p=>({...p}))};}
    restoreState(state:unknown):void {
        const value=state as State;
        const candidates=this.candidates();
        const fixed=this.lab.rules.secretLabProduction.fixed.length>0;
        if(value?.version!==1||!Array.isArray(value.plans)||value.plans.length>(fixed?candidates.length:1))throw Error("Invalid Ares Secret Lab plan state");
        const prepared:AresSecretLabPlan[]=[];
        for(const entry of value.plans){
            if(!entry||typeof entry.name!=="string"||!entry.name.trim()||!(ARES_SECRET_LAB_PLAN_TYPES as readonly number[]).includes(entry.type)||prepared.some(p=>sameSecretLabPlan(p,entry)))throw Error("Invalid Ares Secret Lab plan identity");
            const rule=candidates.find(candidate=>sameSecretLabPlan(candidate,entry));
            if(!rule)throw Error("Unresolved Ares Secret Lab plan: "+entry.name);
            prepared.push({name:rule.name,type:rule.type});
        }
        if(fixed){
            const expected=candidates.map(rule=>({name:rule.name,type:rule.type}))
                .filter((plan,i,all)=>all.findIndex(other=>sameSecretLabPlan(other,plan))===i);
            // A neutral/unspawned lab can legitimately have no plans. Active
            // fixed labs always acquire every valid fixed plan at assignment.
            // A held fixed plan cannot silently disappear or be reordered.
            if((prepared.length||this.hasActiveOwner())&&
                (prepared.length!==expected.length||prepared.some((plan,i)=>!sameSecretLabPlan(plan,expected[i])))){
                throw Error("Incomplete or reordered fixed Secret Lab plans");
            }
        }
        this.plans=prepared;
    }
    getHash():number {
        return this.plans.length?fnv32aStrings([this.deterministicStateKey,...this.plans.flatMap(p=>[p.type,p.name])]):0;
    }
}
