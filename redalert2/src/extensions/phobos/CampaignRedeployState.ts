import {fnv32aStrings} from "@/util/math";
import {int32} from "./MissionVariables";

export const PHOBOS_ACTION_TOGGLE_MCV_REDEPLOY=510;
export interface CampaignRedeploySnapshot {
    version:1;
    initial:boolean;
    enabled:boolean;
}

/** A single scenario-wide mutable permission, distinct from immutable
 * launch options. Authored map/rule precedence determines its initial bit. */
export class PhobosCampaignRedeployState {
    private current:boolean;
    constructor(private readonly initial:boolean){this.current=initial;}
    get enabled():boolean{return this.current;}
    applyOperand(raw:unknown):void {
        const value=int32(raw);
        if(value!==undefined)this.current=value!==0;
    }
    snapshot():CampaignRedeploySnapshot{return {version:1,initial:this.initial,enabled:this.current};}
    getHash():number{return fnv32aStrings(["phobos-campaign-redeploy-v1",Number(this.initial),Number(this.current)]);}
    restoreEnabled(enabled:boolean):void{this.current=enabled;}
}

export function parseCampaignRedeploySnapshot(value:unknown):CampaignRedeploySnapshot {
    const raw=value as CampaignRedeploySnapshot;
    if(!raw||typeof raw!=="object"||Array.isArray(raw)||Object.keys(raw).sort().join(",")!=="enabled,initial,version"||
        raw.version!==1||typeof raw.initial!=="boolean"||typeof raw.enabled!=="boolean")
        throw Error("Invalid Phobos campaign redeploy state");
    return raw;
}

/** Strict checkpoints must agree with the independently replayed actual
 * action result, not merely form a self-consistent forged snapshot. */
export function preflightCampaignRedeploy(state:PhobosCampaignRedeployState|undefined,value:unknown,strict:boolean):boolean|undefined {
    if(!state){
        if(value!==undefined)throw Error("Incompatible Phobos campaign redeploy profile");
        return;
    }
    if(value===undefined){
        if(strict)throw Error("Missing Phobos campaign redeploy state");
        return;
    }
    const saved=parseCampaignRedeploySnapshot(value),live=state.snapshot();
    if(live.initial!==saved.initial)throw Error("Phobos campaign redeploy initial permission mismatch");
    if(strict&&live.enabled!==saved.enabled)throw Error("Phobos campaign redeploy replayed permission mismatch");
    return saved.enabled;
}

/** Both separate checkpoint halves must independently witness the actual bit
 * before either restorer can mutate the world. Pure action-only replay has no
 * checkpoints and continues using independently executed trigger actions. */
export function preflightCampaignRedeployResume(game:any,world:unknown,extension:unknown):void {
    if(world===undefined&&extension===undefined)return;
    preflightCampaignRedeploy(game.phobosCampaignRedeploy,(world as any)?.phobosCampaignRedeploy,true);
    preflightCampaignRedeploy(game.phobosCampaignRedeploy,(extension as any)?.phobosCampaignRedeploy,true);
    if(game.phobosCampaignRedeploy)game.triggers?.validateCampaignRedeployTriggers?.((extension as any)?.triggerState);
}
