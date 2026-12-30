import {ObjectType} from "@/engine/type/ObjectType";
import {FactoryType} from "@/game/rules/TechnoRules";
import {BuildStatus} from "@/game/gameobject/BuildStatus";
import {NotifyOwnerChange} from "@/game/gameobject/trait/interface/NotifyOwnerChange";
import {fnv32aStrings} from "@/util/math";
import {rollAresSurvivorPercent} from "./AresSurvivors";
import {resolveAresTunnelType} from "./AresTunnelTypes";

export type OrdinaryBuildingCrewRules=Readonly<{kind:"technician"|"engineer";chance:number}>;
export const ORDINARY_BUILDING_CREW_STATE_KEY="ares-ordinary-building-crew";
type CrewPhase="original"|"captured"|"held";
type CrewState={version:1;phase:CrewPhase};

/** Only independent explicit scalar chance for ordinary unarmed, unoccupied
 * constructed buildings. Leave stock/default, dual/default-combination and
 * all mixed/special identities on their established legacy route. */
export function readOrdinaryBuildingCrewRules(type:any,gameRules:any):OrdinaryBuildingCrewRules|undefined {
    if(gameRules?.npatchEdition!=="none"||gameRules.phobosEdition!=="none"||type?.type!==ObjectType.Building||
        type.crewed!==true||type.constructionYard||type.factory!==FactoryType.None||type.primary||type.secondary||
        type.canBeOccupied||type.bunker||type.wall||type.gate||type.laserFence||type.laserFencePost||type.leaveRubble||
        resolveAresTunnelType(type,gameRules)||type.undeploysInto||type.returnable||
        type.npatchReturnOnDefeat||type.bridgeRepairHut||type.secretLab||type.cloning||type.grinding||type.hospital||
        type.aresUrbanCombat?.rubbleDestroyed||type.aresUrbanCombat?.rubbleIntact)return undefined;
    const entries=type.ini?.entries;
    if(!(entries instanceof Map))return undefined;
    const keys=[...entries].filter(([k])=>/^(?:crew\.(?:technician|engineer)chance|survivor\.side\d+|infantryabsorb|unitabsorb)$/i.test(k.trim()));
    // Preserve existing explicit survivor identities and passenger-host paths.
    if(keys.length!==1)return undefined;
    const [name,value]=keys[0];
    if(!/^crew\.(?:technician|engineer)chance$/i.test(name.trim())||typeof value!=="string"||!/^\d{1,3}$/.test(value.trim()))return undefined;
    const chance=Number(value.trim());if(chance>100)return undefined;
    return {kind:/technician/i.test(name)?"technician":"engineer",chance};
}

/** Existing extensible trait-state seam. No native save schema or new action.
 * Unclassified ownership changes fail closed to legacy crew. */
export class AresOrdinaryBuildingCrewTrait implements NotifyOwnerChange {
    readonly deterministicStateKey=ORDINARY_BUILDING_CREW_STATE_KEY;
    private phase:CrewPhase="original";
    // Synchronous transition witness only. Never qualifies a later unrelated
    // owner change or a second capture/recapture; no pending state is saved.
    private transition?:{previous:CrewPhase;oldOwner:any;newOwner:any};
    constructor(private readonly config:OrdinaryBuildingCrewRules){}
    [NotifyOwnerChange.onChange](target:any,oldOwner:any):void {
        this.transition={previous:this.phase,oldOwner,newOwner:target.owner};
        this.phase="held";
    }
    confirmFirstEngineerCapture(target:any,oldOwner:any,newOwner:any):void {
        const observed=this.transition;this.transition=undefined;
        if(observed?.previous!=="original"||observed.oldOwner!==oldOwner||observed.newOwner!==newOwner||oldOwner===newOwner||
            target.owner!==newOwner||target.buildStatus!==BuildStatus.Ready||oldOwner?.isCombatant?.()!==true||newOwner?.isCombatant?.()!==true||
            target.garrisonTrait||target.transportTrait||target.tunnelTrait||target.laserFenceTrait||target.mindControllableTrait?.isActive?.())return;
        this.phase="captured";
    }
    getHash():number{return fnv32aStrings([ORDINARY_BUILDING_CREW_STATE_KEY,this.phase]);}
    captureState():CrewState{return {version:1,phase:this.phase};}
    validateState(state:unknown):void {
        const s=state as Partial<CrewState>|undefined;
        if(!s||typeof s!=="object"||Array.isArray(s)||Object.keys(s).sort().join(",")!=="phase,version"||s.version!==1||
            (s.phase!=="original"&&s.phase!=="captured"&&s.phase!=="held"))throw Error("Invalid Ares ordinary building crew provenance");
    }
    restoreState(state:unknown):void {this.validateState(state);this.phase=(state as CrewState).phase;this.transition=undefined;}
    private isOrdinaryReady(target:any):boolean {
        return this.phase!=="held"&&target.owner?.isCombatant?.()===true&&target.buildStatus===BuildStatus.Ready&&!target.garrisonTrait&&!target.transportTrait&&!target.tunnelTrait&&!target.laserFenceTrait;
    }
    divisor(target:any,ordinaryDivisor:number):number {
        return this.phase==="captured"&&this.isOrdinaryReady(target)?ordinaryDivisor*2:ordinaryDivisor;
    }
    resolveCrew(target:any,context:any,ordinaryType:string):string {
        if(!this.isOrdinaryReady(target)||this.config.chance===0)return ordinaryType;
        // Engineer substitution applies to original-owner buildings only;
        // capture/unknown transfer does not create engineer crew.
        if(this.config.kind==="engineer"&&this.phase!=="original")return ordinaryType;
        const side=target.owner.country.sideDefinition;
        const replacement=this.config.kind==="technician"?side?.technician:side?.engineer;
        if(!replacement||!context.rules.hasObject(replacement,ObjectType.Infantry))return ordinaryType;
        return rollAresSurvivorPercent(context,this.config.chance)?replacement:ordinaryType;
    }
}
