import {tickStockTeamBattleBunker,type StockTeamBattleBunkerState} from "./StockTeamBattleBunker";
import {tickStockTeamSpyWaypoint,type StockTeamSpyWaypointState} from "./StockTeamSpyWaypoint";
import { tickStockTeamAttackWaypoint,type StockTeamAttackWaypointState,type StockTeamAttackWaypointSkipState } from "./StockTeamAttackWaypoint";
import { MoveTask } from "@/game/gameobject/task/move/MoveTask";
import { EvacuateTransportTask } from "@/game/gameobject/task/EvacuateTransportTask";
import { EnterTransportTask } from "@/game/gameobject/task/EnterTransportTask";
import { StanceType } from "@/game/gameobject/infantry/StanceType";
import { stockTeamDeployMember, issueStockTeamDeploy, consumeStockTeamDeployReceipt } from "./StockTeamInfantryDeploy";
import { tickStockTeamWaypointLoop } from "./StockTeamWaypointLoop";
import { tickStockTeamTimedGuard } from "./StockTeamTimedGuard";
import { stockTeamTransportPair, stockTeamRiderLoaded, canStartStockTeamBoarding,stockTeamFullLoadState } from "./StockTeamTransport";
import { resolveHousePlayer } from "./HouseReference";
import { resolveTeamType, teamScriptSteps } from "./TeamReference";

import { isStockTeamObjectiveAction, isStockTeamWaypointAttackAction, stockTeamCellTile, validTeamProgram, type TeamScriptStep } from "./TeamScriptProgram";

export interface TeamScriptState {
    instance: number;
    team: string;
    steps: TeamScriptStep[];
    pc: number;
    lastOrderTick: number | null;
    members: number[];
    battleBunker?:StockTeamBattleBunkerState;
    spyWaypoint?:StockTeamSpyWaypointState;
    attackWaypoint?:StockTeamAttackWaypointState;
    attackWaypointSkip?:StockTeamAttackWaypointSkipState;
}

export function copyTeamScript(run: TeamScriptState): TeamScriptState {
    return {...run, steps: run.steps.map(({action,argument}) => ({action,argument})), members: [...run.members],...(run.battleBunker?{battleBunker:{...run.battleBunker}}:{}),...(run.spyWaypoint?{spyWaypoint:{...run.spyWaypoint}}:{}),...(run.attackWaypoint?{attackWaypoint:{...run.attackWaypoint}}:{}),...(run.attackWaypointSkip?{attackWaypointSkip:{...run.attackWaypointSkip,actorCell:[...run.attackWaypointSkip.actorCell],cell:[...run.attackWaypointSkip.cell],occupant:run.attackWaypointSkip.occupant?{...run.attackWaypointSkip.occupant}:null}}:{})};
}

export const hasReplayBoundTeamStep = (run: unknown): run is TeamScriptState =>
    !!run && Array.isArray((run as TeamScriptState).steps) &&
    (run as TeamScriptState).steps.some(step => isStockTeamWaypointAttackAction(step?.action) || step?.action===15 || step?.action===63 || step?.action === 4 || step?.action === 5 || step?.action === 6 || step?.action === 37 || step?.action === 9 || step?.action === 14 || isStockTeamObjectiveAction(step?.action));

export function validateTeamScript(run: TeamScriptState, used: Set<number>, instances: Set<number>, context?: any): void {
    if(Array.isArray(run?.steps)&&run.steps.some(step=>step?.action===63)||Object.prototype.hasOwnProperty.call(run??{},"battleBunker"))
        throw Error("Unsupported active stock team battle bunker snapshot");
    if(Array.isArray(run?.steps)&&run.steps.some(step=>step?.action===15)||Object.prototype.hasOwnProperty.call(run??{},"spyWaypoint"))
        throw Error("Unsupported active stock team spy waypoint snapshot");
    if(Array.isArray(run?.steps)&&run.steps.some(step=>isStockTeamWaypointAttackAction(step?.action))||Object.prototype.hasOwnProperty.call(run??{},"attackWaypoint")||Object.prototype.hasOwnProperty.call(run??{},"attackWaypointSkip"))
        throw Error("Unsupported active stock team waypoint attack snapshot");
    if (!run || !Number.isSafeInteger(run.instance) || run.instance < 0 || instances.has(run.instance) ||
        typeof run.team !== "string" || !run.team || !validTeamProgram(run.steps, context) ||
        !Number.isSafeInteger(run.pc) || run.pc < 0 || run.pc >= run.steps.length ||
        !(run.lastOrderTick === null || Number.isSafeInteger(run.lastOrderTick) && run.lastOrderTick >= 0 &&
            [3, 4, 5, 8, 9, 14].includes(run.steps[run.pc].action)) ||
        !Array.isArray(run.members) || !run.members.length ||
        run.steps.some(step => step.action === 5 || step.action === 6 || step.action === 37 || step.action === 9) && run.members.length !== 1) throw new Error("Invalid campaign team script state");
    if (hasReplayBoundTeamStep(run)) {
        const authored = resolveTeamType(context, run.team);
        const steps = authored && teamScriptSteps(context, authored);
        if (Object.keys(run).sort().join(",") !== "instance,lastOrderTick,members,pc,steps,team" ||
            run.steps.some(step => Object.keys(step).sort().join(",") !== "action,argument") ||
            !steps || steps.length !== run.steps.length ||
            steps.some((step, index) => step.action !== run.steps[index].action || step.argument !== run.steps[index].argument) ||
            run.lastOrderTick !== null && (!Number.isSafeInteger(context?.currentTick) || run.lastOrderTick > context.currentTick)) {
            throw new Error("Invalid authored stock team cell script state");
        }
    }
    let previous = -1;
    for (const id of run.members) {
        if (!Number.isSafeInteger(id) || id <= previous || used.has(id)) throw new Error("Invalid campaign team script member");
        previous = id;
        used.add(id);
    }
    instances.add(run.instance);
}

function resolve(context: any, id: number): any {
    const world = context.world;
    if (world?.hasObjectId?.(id)) return world.getObjectById(id);
    // A boarded object leaves World but remains in the owning house's index.
    for (const p of context.getAllPlayers?.() ?? []) {
        const owned = p.getOwnedObjectById?.(id);
        if (owned) return owned;
    }
    return undefined;
}

/** Runs at most one authored instruction per simulation tick, independent of FPS. */
export function tickTeamScript(context: any, run: TeamScriptState): boolean {
    const live = run.members.map(id => resolve(context, id)).filter(u => u && !u.isDestroyed && !u.isDisposed);
    run.members = live.map(u => u.id);
    if(run.steps.some(step=>step.action===63))return tickStockTeamBattleBunker(context,run,live);
    if(run.steps.some(step=>step.action===15))return tickStockTeamSpyWaypoint(context,run,live);
    if(run.steps.some(step=>isStockTeamWaypointAttackAction(step.action)))return tickStockTeamAttackWaypoint(context,run,live);
    if(run.steps.some(step=>step.action===5))return tickStockTeamTimedGuard(context,run,live);
    if(run.steps.some(step=>step.action===6||step.action===37))return tickStockTeamWaypointLoop(context,run,live);
    if (!live.length) return true;
    const spawned = live.filter(u => u.isSpawned);
    if (!spawned.length) return run.steps.some(step => step.action === 9);
    const step = run.steps[run.pc];
    // After explicit boarding, require the same real surviving pair through
    // the first unload. A loss or unexpected disembarkation does not run the
    // rest of a delivery script as if its cargo arrived.
    if (run.steps[0].action === 14 && run.pc > 0) {
        const unloadIndex = run.steps.findIndex(s => s.action === 8);
        if (unloadIndex < 0 || run.pc <= unloadIndex) {
            const pair = stockTeamTransportPair(context, live);
            if (!pair || (!stockTeamRiderLoaded(context, pair) &&
                !(step.action === 8 && run.lastOrderTick !== null && pair.rider.isSpawned))) return true;
        }
    }
    const deployIndex = run.steps.findIndex(s => s.action === 9);
    const deployTeam = deployIndex >= 0 ? resolveTeamType(context, run.team) : undefined;
    const deployUnit = deployTeam ? stockTeamDeployMember(context, deployTeam, live) : undefined;
    if (deployIndex >= 0) {
        if (!deployUnit) return true;
        // A movement instruction may advance its cursor before the real task
        // has settled. Require the authored last destination throughout the
        // deploy/flag phase, not an unrelated destination after interruption.
        if (run.pc >= deployIndex && deployIndex > 0) {
            const previous = run.steps[deployIndex - 1];
            const tile = previous.action === 3 ? context.map?.getTileAtWaypoint?.(previous.argument) : stockTeamCellTile(context, previous.argument);
            if (!tile || deployUnit.tile !== tile) return true;
        }
        if (run.pc < deployIndex && (deployUnit.deployerTrait.isDeployed() || deployUnit.stance !== StanceType.None)) return true;
        if (run.pc > deployIndex && (!deployUnit.deployerTrait.isDeployed() || deployUnit.stance !== StanceType.Deployed)) return true;
    }
    switch (step.action) {
        case 9: {
            if (run.lastOrderTick !== null) {
                // Normal processing runs before this script update. No retry
                // or second toggle if the order was replaced/interrupted.
                if (!consumeStockTeamDeployReceipt(run) || !deployUnit.deployerTrait.isDeployed() ||
                    deployUnit.stance !== StanceType.Deployed) return true;
                break;
            }
            if (deployUnit.deployerTrait.isDeployed() || deployUnit.stance !== StanceType.None) return true;
            if (!deployUnit.unitOrderTrait.isIdle()) {
                // Only the already-arrived preceding movement may settle.
                const tasks = deployUnit.unitOrderTrait.getTasks();
                if (deployIndex > 0 && tasks.length === 1 && tasks[0] instanceof MoveTask &&
                    !tasks[0].isCancelling()) return false;
                return true;
            }
            if (!issueStockTeamDeploy(context, deployTeam!, deployUnit, run)) return true;
            run.lastOrderTick = context.currentTick;
            return false;
        }
        case 14: {
            const pair = stockTeamTransportPair(context, live);
            if (!pair) return true;
            if (stockTeamRiderLoaded(context, pair)) {
                if (run.lastOrderTick === null) return true;
                break;
            }
            const {host,rider}=pair;
            if (run.lastOrderTick === null) {
                if (!canStartStockTeamBoarding(context, pair)) return true;
                // Deliberately not forPlayerOrder: this is an autonomous
                // script task, whose active strict snapshot remains held.
                rider.unitOrderTrait.addTask(new EnterTransportTask(context, host));
                run.lastOrderTick = context.currentTick;
            } else if (!rider.unitOrderTrait.getTasks().some((task: any) =>
                task instanceof EnterTransportTask && task.target === host)) {
                return true; // entry was interrupted or failed, no false goal
            }
            return false;
        }
        case 43: {
            // Genuine current live held rider only; do not reissue a
            // board/move action or manufacture completion for partial cargo.
            const pair=stockTeamTransportPair(context,live);
            const state=pair&&stockTeamFullLoadState(context,pair);
            if(state===undefined)return true;
            if(state==="waiting")return false;
            break;
        }
        case 3:
        case 4: { // Move to authored waypoint or stock absolute cell. Cargo travels with its carrier.
            const tile = step.action === 3 ? context.map?.getTileAtWaypoint?.(step.argument) :
                stockTeamCellTile(context, step.argument);
            if (!tile) return false;
            const atDestination = (u: any) => {
                const distance = Math.max(Math.abs(u.tile.rx - tile.rx), Math.abs(u.tile.ry - tile.ry));
                // A formation cannot always occupy exactly the same cell.
                return distance === 0 || (spawned.length > 1 && distance === 1 && u.unitOrderTrait?.isIdle());
            };
            const away = spawned.filter(u => !atDestination(u));
            if (!away.length) break;
            if (run.lastOrderTick === null || context.currentTick - run.lastOrderTick >= 30) {
                for (const u of away) {
                    if (u.unitOrderTrait && (run.lastOrderTick === null || u.unitOrderTrait.isIdle())) {
                        u.unitOrderTrait.addTask(new MoveTask(context, tile, false));
                    }
                }
                run.lastOrderTick = context.currentTick;
            }
            return false;
        }
        case 8: { // Unload; the argument specifies which members stay assigned.
            const carriers = spawned.filter(u => u.transportTrait);
            const loaded = carriers.filter(u => u.transportTrait.units.length > 0);
            if (loaded.length) {
                if (run.lastOrderTick === null || context.currentTick - run.lastOrderTick >= 30) {
                    for (const carrier of loaded) {
                        if (!carrier.unitOrderTrait?.isIdle()) continue;
                        const task = new EvacuateTransportTask(context, true);
                        task.forceEvac(); // also unload a last gunner
                        carrier.unitOrderTrait.addTask(task);
                    }
                    run.lastOrderTick = context.currentTick;
                }
                return false; // do not signal delivery until the hold is really empty
            }
            const transports = new Set(carriers.map(u => u.id));
            run.members = run.members.filter(id => step.argument === 0 ||
                (step.argument === 1 && transports.has(id)) || (step.argument === 2 && !transports.has(id)));
            if (!run.members.length) return true;
            break;
        }
        case 20: { // Change only the members still in the team.
            const owner = resolveHousePlayer(context, step.argument);
            if (!owner) return false;
            for (const u of live) if (u.owner !== owner) context.changeObjectOwner(u, owner);
            break;
        }
        case 12: // Set global flag.
            context.triggers.toggleGlobalVariable(step.argument, true);
            break;
        case 38: // Clear global flag.
            context.triggers.toggleGlobalVariable(step.argument, false);
            break;
        case 40: // Clear local flag.
            context.triggers.toggleLocalVariable(step.argument, false);
            break;
        case 39:
            context.triggers.toggleLocalVariable(step.argument, true);
            break;
        case 50:
            for (const u of spawned) u.flashTrait?.flash(step.argument);
            break;
        default:
            return true; // defensive; start/restore reject unsupported scripts
    }
    run.lastOrderTick = null;
    return ++run.pc >= run.steps.length;
}
