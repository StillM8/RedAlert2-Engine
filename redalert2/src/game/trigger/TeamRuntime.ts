import {canStartStockTeamBattleBunker,detachStockTeamBattleBunker,holdDetachedStockTeamBattleBunker,isDetachedStockTeamBattleBunkerLive,type DetachedStockTeamBattleBunker,type DetachedStockTeamBattleBunkerState} from "./StockTeamBattleBunker";
import {canStartStockTeamSpyWaypoint,detachStockTeamSpyWaypoint,holdDetachedStockTeamSpyWaypoint,type DetachedStockTeamSpyWaypoint,type DetachedStockTeamSpyWaypointState} from "./StockTeamSpyWaypoint";
import { canStartStockTeamAttackWaypoint } from "./StockTeamAttackWaypoint";
import { StockCampaignPaidAiDemand, type CampaignPaidAiDemandState } from "./StockCampaignPaidAiDemand";
import { fnv32aStrings } from "@/util/math";
import { ObjectType } from "@/engine/type/ObjectType";

import { teamScriptSteps } from "./TeamReference";
import { validTeamProgram,isStockTeamWaypointAttackAction } from "./TeamScriptProgram";
import { stockTeamTransportPair, canStartStockTeamBoarding,stockTeamFullLoadBasis } from "./StockTeamTransport";
import { stockTeamDeployMember, canStartStockTeamDeploy } from "./StockTeamInfantryDeploy";
import { stockTeamLoopMember, stockTeamDepartureMember, canStartStockTeamLoopMove } from "./StockTeamWaypointLoop";
import { stockTeamTimedGuardMember } from "./StockTeamTimedGuard";
import { copyTeamScript, hasReplayBoundTeamStep, tickTeamScript, validateTeamScript, type TeamScriptState } from "./TeamScriptRunner";

export const TEAM_RUNTIME_STATE_VERSION = 1 as const;

export interface TeamRuntimeState {
    version: typeof TEAM_RUNTIME_STATE_VERSION;
    teams: { id: string; memberIds: number[] }[];
    /** Optional: old saves and games with no active ScriptType remain unchanged. */
    scripts?: TeamScriptState[];
    pendingPaidAiDemand?: CampaignPaidAiDemandState;
    detachedBattleBunker?:DetachedStockTeamBattleBunkerState[];
    detachedSpyWaypoint?:DetachedStockTeamSpyWaypointState[];
}

function normalized(value: unknown): string {
    return String(value ?? "").trim().toLocaleLowerCase("en-US");
}

function isSectionValue(value: unknown, expected: string): boolean {
    const normalizedExpected = normalized(expected);
    return !!normalizedExpected && normalized(value) === normalizedExpected;
}

function isTruthyAutocreate(values: readonly string[]): boolean {
    return values.some(value => ["1", "yes", "true"].includes(normalized(value)));
}

function initialTechnos(context: any): any[] {
    return context?.map?.getInitialMapObjects?.()?.technos ?? [];
}

function mapRecordFor(object: any, context: any): any | undefined {
    const tile = object?.position?.tile;
    return initialTechnos(context).find((entry: any) =>
        entry?.name === object?.name &&
        entry?.type === object?.type &&
        entry?.rx === tile?.rx &&
        entry?.ry === tile?.ry);
}

function rawValuesFor(object: any, context: any): string[] {
    const record = mapRecordFor(object, context);
    return Array.isArray(record?.rawValues) ? record.rawValues : [];
}

function sectionString(section: any, key: string): string {
    return String(section?.getString?.(key) ?? "").trim();
}

function sectionNumber(section: any, key: string, fallback: number): number {
    const value = section?.getNumber?.(key, Number.NaN);
    return Number.isFinite(value) ? value : fallback;
}

export class TeamRuntime {
    private readonly memberships = new Map<string, Set<number>>();

    private readonly scripts = new Map<number, TeamScriptState>();
    private readonly paidDemand = new StockCampaignPaidAiDemand();
    private readonly detachedBattleBunker=new Map<number,DetachedStockTeamBattleBunker>();
    private readonly detachedSpyWaypoint=new Map<number,DetachedStockTeamSpyWaypoint>();

    constructor(private readonly gameContext?: any) {}

    /** Multiple simultaneous formations may execute the same TeamType independently. */
    startScript(context: any, team: any, memberObjects: readonly any[]): boolean {
        const teamId = String(team?.id ?? "");
        if (!teamId || !memberObjects.length) return false;
        const steps = teamScriptSteps(context, team);
        if (!validTeamProgram(steps, context)) return false;
        if (steps[0].action===63&&!canStartStockTeamBattleBunker(context,team,memberObjects))return false;
        if (steps[0].action===15&&!canStartStockTeamSpyWaypoint(context,team,memberObjects,steps[0].argument))return false;
        if (isStockTeamWaypointAttackAction(steps[0].action) && !canStartStockTeamAttackWaypoint(context,team,memberObjects,steps[0].argument,steps[0].action))return false;
        if (steps[0].action === 14) {
            const pair = stockTeamTransportPair(context, memberObjects);
            if (!pair || !canStartStockTeamBoarding(context, pair) ||
                steps.some(step=>step.action===43)&&stockTeamFullLoadBasis(pair)===undefined) return false;
        }
        if (steps.some(step => step.action === 9)) {
            const unit = stockTeamDeployMember(context, team, memberObjects);
            if (!unit || !canStartStockTeamDeploy(unit)) return false;
        }
        if (steps.some(step => step.action === 5)) {
            const unit=stockTeamTimedGuardMember(context,team,memberObjects);
            if(!unit||!canStartStockTeamLoopMove(unit)||unit.tile===context.map.getTileAtWaypoint(steps[0].argument))return false;
        }
        if (steps.some(step => step.action === 6 || step.action === 37)) {
            const unit=steps.some(step=>step.action===37)?stockTeamDepartureMember(context,team,memberObjects):stockTeamLoopMember(context,team,memberObjects);
            if(!unit||!canStartStockTeamLoopMove(unit))return false;
        }
        const members = [...new Set<number>(memberObjects.map(unit => unit?.id))].sort((a,b) => a-b);
        if (members.some(id => !Number.isSafeInteger(id) || id < 0 || this.hasDetachedBattleBunkerActor(id) || [...this.scripts.values()].some(run => run.members.includes(id)) ||
            [...this.memberships].some(([other, set]) => other !== teamId && set.has(id)))) return false;
        const recruited = this.memberships.get(teamId);
        if (recruited) {
            for (const id of members) recruited.delete(id);
            if (!recruited.size) this.memberships.delete(teamId);
        }
        let instance = 0;
        while(this.scripts.has(instance)) instance++;
        this.scripts.set(instance, {instance, team:teamId, steps, pc:0, lastOrderTick:null, members});
        return true;
    }

    requestPaidAiDemand(context:any,team:any,owner:any):void {
        this.paidDemand.request(context,team,owner,this);
    }
    noteCompetingPaidAiDemand(owner:any):boolean {
        return this.paidDemand.compete(owner,this);
    }
    /** Native Can_Add excludes an entrant until its actual entering
     * structure order settles. This is only a reservation, never membership. */
    hasDetachedBattleBunkerActor(id:number):boolean{
        const detached=this.detachedBattleBunker.get(id);
        return !!detached&&isDetachedStockTeamBattleBunkerLive(detached);
    }
    isCurrentStockBattleBunkerRun(run:TeamScriptState):boolean{return this.scripts.get(run.instance)===run;}
    hasActiveBattleBunker():boolean{return this.detachedBattleBunker.size>0||[...this.scripts.values()].some(run=>run.steps.some(step=>step.action===63));}
    isCurrentStockSpyWaypointRun(run:TeamScriptState):boolean{return this.scripts.get(run.instance)===run;}
    hasActiveSpyWaypoint():boolean{return this.detachedSpyWaypoint.size>0||[...this.scripts.values()].some(run=>run.steps.some(step=>step.action===15));}
    private retireScript(id:number,run:TeamScriptState):void {
        if(run.steps[0]?.action===63){
            const detached=detachStockTeamBattleBunker(run);
            if(detached)this.detachedBattleBunker.set(detached.state.actor,detached);
        }
        if(run.steps[0]?.action===15){
            const detached=detachStockTeamSpyWaypoint(run);
            if(detached)this.detachedSpyWaypoint.set(detached.state.actor,detached);
        }
        this.scripts.delete(id);
    }
    hasActiveAttackWaypoint():boolean {return [...this.scripts.values()].some(run=>run.steps.some(step=>isStockTeamWaypointAttackAction(step.action)));}
    hasActivePaidAiDemand():boolean {return this.paidDemand.hasHold();}
    private matchesPaidDemandMembers(run:TeamScriptState,team:string,actor:number|readonly number[]):boolean {
        const expected=typeof actor==="number"?[actor]:[...actor].sort((a,b)=>a-b);
        return run.team===team&&run.members.length===expected.length&&run.members.every((id,i)=>id===expected[i]);
    }
    paidDemandScriptInstance(team:string,actor:number|readonly number[]):number|undefined {
        return [...this.scripts.values()].find(run=>this.matchesPaidDemandMembers(run,team,actor))?.instance;
    }
    cancelPaidDemandScript(instance:number,team:string,actor:number|readonly number[]):void {
        const run=this.scripts.get(instance);
        if(run&&this.matchesPaidDemandMembers(run,team,actor))this.retireScript(instance,run);
    }
    update(context: any): void {
        for(const [id,detached] of this.detachedBattleBunker)if(!holdDetachedStockTeamBattleBunker(detached))this.detachedBattleBunker.delete(id);
        for(const [id,detached] of this.detachedSpyWaypoint)if(!holdDetachedStockTeamSpyWaypoint(detached))this.detachedSpyWaypoint.delete(id);
        this.paidDemand.update(context,this);
        if (!this.scripts.size) {this.paidDemand.afterScripts(this);return;}
        for (const [id, run] of [...this.scripts].sort(([a],[b]) => a-b)) {
            if (this.scripts.get(id) === run && tickTeamScript(context,run) && this.scripts.get(id) === run) this.retireScript(id,run);
        }
        this.paidDemand.afterScripts(this);
    }

    getMembers(teamId: string): number[] {
        const memberIds = [...(this.memberships.get(teamId) ?? []),...this.paidDemand.recruitedMembers(teamId)];
        for (const run of this.scripts.values()) if (run.team === teamId) memberIds.push(...run.members);
        return memberIds.sort((a,b) => a-b);
    }

    getTeamForObject(objectId: number): string | undefined {
        for (const [teamId, members] of this.memberships) if (members.has(objectId)) return teamId;
        for (const run of this.scripts.values()) if (run.members.includes(objectId)) return run.team;
        return this.paidDemand.reservedTeam(objectId);
    }

    recruit(context: any, teamType: any, owner: any): number {
        const teamId = String(teamType?.id ?? "");
        if (!teamId || !owner) return 0;
        const section = teamType.section;
        const mission = sectionString(section, "Mission");
        const group = sectionString(section, "Group");
        const max = Math.max(0, Math.floor(sectionNumber(section, "Max", 0)));
        const min = Math.max(0, Math.floor(sectionNumber(section, "Min", 0)));
        const members = this.memberships.get(teamId) ?? new Set<number>();
        this.memberships.set(teamId, members);
        const candidates = (context?.world?.getAllObjects?.() ?? [])
            .filter((object: any) => object && !object.isDestroyed && !object.isDisposed &&
                object.owner === owner && !members.has(object.id) && !this.hasDetachedBattleBunkerActor(object.id) && this.getTeamForObject(object.id) === undefined)
            .filter((object: any) => {
                const record = mapRecordFor(object, context);
                const values = rawValuesFor(object, context);
                if (mission && (isSectionValue(record?.mission, mission) || values.some(value => isSectionValue(value, mission)))) return true;
                if (group && (isSectionValue(record?.group, group) || values.some(value => isSectionValue(value, group)))) return true;
                return !mission && !group && (isTruthyAutocreate([record?.autocreate, ...values]));
            })
            .sort((a: any, b: any) => a.id - b.id);
        const selected = max > 0 ? candidates.slice(0, max) : candidates;
        if (selected.length < min) {
            return 0;
        }
        for (const object of selected) {
            members.add(object.id);
        }
        return selected.length;
    }

    destroy(teamId: string): number {
        const count = this.getMembers(teamId).length;
        this.paidDemand.cancelForTeam(teamId,this);
        this.memberships.delete(teamId);
        for (const [id, run] of this.scripts) if (run.team === teamId) this.retireScript(id,run);
        return count;
    }

    captureState(): TeamRuntimeState {
        return {
            version: TEAM_RUNTIME_STATE_VERSION,
            teams: [...this.memberships.entries()]
                .map(([id, members]) => ({ id, memberIds: [...members].sort((a, b) => a - b) }))
                .sort((a, b) => a.id.localeCompare(b.id)),
            ...(this.paidDemand.hasHold()?{pendingPaidAiDemand:this.paidDemand.capture()}:{}),
            ...(this.detachedBattleBunker.size?{detachedBattleBunker:[...this.detachedBattleBunker.values()].sort((a,b)=>a.state.actor-b.state.actor).map(v=>({...v.state}))}:{}),
            ...(this.detachedSpyWaypoint.size?{detachedSpyWaypoint:[...this.detachedSpyWaypoint.values()].sort((a,b)=>a.state.actor-b.state.actor).map(v=>({...v.state}))}:{}),
            ...(this.scripts.size ? {scripts: [...this.scripts.values()].sort((a,b) => a.instance-b.instance).map(copyTeamScript)} : {}),
        };
    }

    validateState(state: unknown): TeamRuntimeState {
        if (!state || typeof state !== "object") {
            throw new Error("Invalid team runtime state");
        }
        const candidate = state as TeamRuntimeState;
        if(Object.prototype.hasOwnProperty.call(candidate,"detachedBattleBunker")||this.hasActiveBattleBunker())throw Error("Unsupported active stock team battle bunker snapshot");
        if(Object.prototype.hasOwnProperty.call(candidate,"detachedSpyWaypoint")||this.hasActiveSpyWaypoint())throw Error("Unsupported active stock team spy waypoint snapshot");
        if(Object.prototype.hasOwnProperty.call(candidate,"pendingPaidAiDemand")||this.paidDemand.hasHold())throw Error("Unsupported active stock campaign paid AI team demand snapshot");
        if (candidate.version !== TEAM_RUNTIME_STATE_VERSION || !Array.isArray(candidate.teams)) {
            throw new Error("Invalid team runtime state");
        }
        const seenTeams = new Set<string>();
        const seenObjects = new Set<number>();
        for (const team of candidate.teams) {
            if (!team || typeof team.id !== "string" || !team.id || !Array.isArray(team.memberIds)) {
                throw new Error("Invalid team membership entry");
            }
            if (seenTeams.has(team.id)) {
                throw new Error(`Duplicate team membership ${team.id}`);
            }
            seenTeams.add(team.id);
            for (const id of team.memberIds) {
                if (!Number.isSafeInteger(id) || id < 0 || seenObjects.has(id)) {
                    throw new Error("Invalid team member id");
                }
                seenObjects.add(id);
            }
        }
        if (candidate.scripts !== undefined) {
            if (!Array.isArray(candidate.scripts)) throw new Error("Invalid campaign team scripts");
            const instances = new Set<number>();
            for (const run of candidate.scripts) validateTeamScript(run, seenObjects, instances, this.gameContext);
        }
        return candidate;
    }

    /** No new snapshot envelope: runs using the stock absolute-cell or
     * newly admitted objective instructions must match their independently
     * replayed authored program, membership, cursor and current order tick.
     * Programs with only the legacy supported instructions remain unchanged. */
    preflightStockCellScripts(state: unknown, strict: boolean): number[] {
        if (!strict) return [];
        const actual = [...this.scripts.values()].filter(hasReplayBoundTeamStep).sort((a,b) => a.instance-b.instance);
        const source = state as TeamRuntimeState | undefined;
        const offered = Array.isArray(source?.scripts) ? source.scripts.filter(hasReplayBoundTeamStep) : [];
        if(this.hasActiveBattleBunker()||Object.prototype.hasOwnProperty.call(source??{},"detachedBattleBunker")||
            [...actual,...offered].some(run=>run.steps.some(step=>step?.action===63))||
            Array.isArray(source?.scripts)&&source.scripts.some(run=>Object.prototype.hasOwnProperty.call(run??{},"battleBunker")))
            throw Error("Unsupported active stock team battle bunker snapshot");
        if(this.hasActiveSpyWaypoint()||Object.prototype.hasOwnProperty.call(source??{},"detachedSpyWaypoint")||
            [...actual,...offered].some(run=>run.steps.some(step=>step?.action===15))||
            Array.isArray(source?.scripts)&&source.scripts.some(run=>Object.prototype.hasOwnProperty.call(run??{},"spyWaypoint")))
            throw Error("Unsupported active stock team spy waypoint snapshot");
        if([...actual,...offered].some(run=>run.steps.some(step=>isStockTeamWaypointAttackAction(step?.action)))||
            (Array.isArray(source?.scripts)&&source.scripts.some(run=>Object.prototype.hasOwnProperty.call(run??{},"attackWaypoint")||Object.prototype.hasOwnProperty.call(run??{},"attackWaypointSkip"))))
            throw Error("Unsupported active stock team waypoint attack snapshot");
        if (!actual.length && !offered.length) return [];
        const parsed = this.validateState(state);
        const expected = (parsed.scripts ?? []).filter(hasReplayBoundTeamStep).sort((a,b) => a.instance-b.instance);
        const witness = (run: TeamScriptState) => [run.instance, run.team,
            run.steps.map(step => [step.action, step.argument]), run.pc, run.lastOrderTick, run.members];
        if (JSON.stringify(actual.map(witness)) !== JSON.stringify(expected.map(witness))) {
            throw new Error("Invalid stock team cell script replay state");
        }
        // The active scripted boarding task still has no restorable codec.
        // Refuse even a correctly replayed in-flight entry before mutating any
        // world/trait state; omission is already rejected by the witness.
        if (actual.some(run => run.steps[run.pc]?.action === 14 && run.lastOrderTick !== null))
            throw new Error("Unsupported unclassified-task: active stock team boarding");
        if (actual.some(run => run.steps[run.pc]?.action === 9 && run.lastOrderTick !== null))
            throw new Error("Unsupported unclassified-task: active stock team infantry deployment");
        if (actual.some(run => run.steps.some(step=>step.action===5) && run.lastOrderTick !== null))
            throw new Error("Unsupported active stock team timed guard");
        if (actual.some(run => run.steps.some(step=>step.action===6) && run.lastOrderTick !== null))
            throw new Error("Unsupported active stock team waypoint loop");
        if (actual.some(run => run.steps.some(step=>step.action===37) && run.lastOrderTick !== null))
            throw new Error("Unsupported active stock team departure");
        return actual.flatMap(run => run.members);
    }

    restoreState(state: unknown, options: { resolveObjectById?: (id: number) => any; strict?: boolean } = {}): void {
        this.preflightStockCellScripts(state, options.strict === true);
        const parsed = this.validateState(state);
        const memberships = new Map<string, Set<number>>();
        for (const team of parsed.teams) {
            const members = new Set<number>();
            for (const id of team.memberIds) {
                const object = options.resolveObjectById?.(id);
                if (!object && options.strict) {
                    throw new Error(`Cannot restore team member ${id}: unresolved`);
                }
                if (object) members.add(id);
            }
            memberships.set(team.id, members);
        }
        const scripts = new Map<number, TeamScriptState>();
        for (const source of parsed.scripts ?? []) {
            const run = copyTeamScript(source);
            run.members = run.members.filter(id => {
                const obj = options.resolveObjectById?.(id);
                if (!obj && options.strict) throw new Error(`Cannot restore scripted team member ${id}: unresolved`);
                return Boolean(obj);
            });
            if (run.members.length) scripts.set(run.instance, run);
        }
        this.scripts.clear();
        for (const [id, run] of scripts) this.scripts.set(id, run);
        this.memberships.clear();
        for (const [id, members] of memberships) this.memberships.set(id, members);
    }

    getHash(): number {
        const state = this.captureState();
        return fnv32aStrings([
            "TeamRuntime",
            ...state.teams.flatMap(team => [team.id, team.memberIds.length, ...team.memberIds]),
            ...(state.scripts ? ["CampaignTeamScripts", JSON.stringify(state.scripts)] : []),
            ...(state.pendingPaidAiDemand?["StockCampaignPaidAiDemand",JSON.stringify(state.pendingPaidAiDemand)]:[]),
            ...(state.detachedBattleBunker?["StockTeamBattleBunkerDetached",JSON.stringify(state.detachedBattleBunker)]:[]),
            ...(state.detachedSpyWaypoint?["StockTeamSpyWaypointDetached",JSON.stringify(state.detachedSpyWaypoint)]:[]),
        ]);
    }
}

export function isTeamRuntimeObjectType(type: unknown): boolean {
    return type === ObjectType.Infantry || type === ObjectType.Vehicle || type === ObjectType.Aircraft;
}
