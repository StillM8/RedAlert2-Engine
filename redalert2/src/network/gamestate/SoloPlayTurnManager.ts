import {preflightOrdinaryPaidAircraftRepairResume} from "@/game/state/OrdinaryPaidAircraftRepairPreflight";
import {preflightOrdinarySuppressionResume} from "@/game/state/OrdinarySuppressionStancePreflight";
import {assertNoActiveStockCampaignTeamSnapshot} from "@/game/state/StockCampaignPaidAiDemandPreflight";
import {preflightOrdinaryHospitalSnapshotResume} from "@/game/state/YrOrdinaryHospitalPreflight";
import {guardExclusiveOrdinaryPersistenceOffer,preflightExclusiveOrdinaryPersistenceResume} from "@/game/state/ExclusiveOrdinaryPersistencePreflight";
import {guardOfferedNeutralGarrisonResume,preflightPlayerNeutralGarrisonResume,validatePlayerNeutralGarrisonHistory} from "@/game/state/PlayerNeutralGroundGarrisonPreflight";
import {offersOrdinaryNormalAiBuildup, preflightOrdinaryPaidBuildingBuildupResume,
    validateOrdinaryNormalAiBuildupHistory} from "@/game/state/OrdinaryPaidBuildingBuildupPreflight";
import {preflightOrdinaryPaidDepotRepairProduction} from "@/game/state/OrdinaryPaidDepotRepairPreflight";
import {guardOfferedOrdinaryPaidOreGatherResume,preflightOrdinaryPaidOreGatherResume} from "@/game/state/OrdinaryPaidOreGatherPreflight";
import {offersEasyNeutralGarrison,preflightEasyNeutralGarrisonResume,validateEasyNeutralGarrisonHistory} from "@/game/state/OrdinaryEasyNeutralGarrisonPreflight";
import {preflightOrdinaryPaidOreUnloadProduction} from "@/game/state/OrdinaryPaidOreUnloadPreflight";
import {preflightCampaignRedeployResume} from "@/extensions/phobos/CampaignRedeployState";
import {preflightPaidVehicleExitProduction} from "@/game/state/PaidVehicleExitPreflight";
import {preflightPaidInfantryExitProduction,preflightAdjacentInfantryTailResume} from "@/game/state/PaidInfantryExitPreflight";
import {preflightOrdinaryApproachMovement} from "@/game/state/OrdinaryApproachMovementPreflight";
import { ActionType } from "@/game/action/ActionType";
import { SelectUnitsAction } from "@/game/action/SelectUnitsAction";
import { OrderUnitsAction } from "@/game/action/OrderUnitsAction";
import { OrderType } from "@/game/order/OrderType";
import type { Action } from "@/game/action/Action";
import { parsePendingSoloCampaignSelections, validatePendingSoloCampaignSelections, type PendingSoloCampaignSelections } from "@/game/state/PendingSoloCampaignSelections";
import { CampaignSelectionAction } from "@/game/action/CampaignSelectionAction";
import { NoAction } from '@/game/action/NoAction';
import { GameStatus } from '@/game/Game';
import { GameSpeed } from '@/game/GameSpeed';
import { EventDispatcher } from '@/util/event';
import type { ActionRecord, HashCheckpoint } from './Replay';
import { captureExtensionState, validateExtensionState } from "@/game/state/ExtensionStateSnapshot";
import { captureWorldState, restoreWorldState, validateWorldState } from '@/game/state/WorldStateSnapshot';

export interface SoloResumeData {
    records: ActionRecord[];
    hashCheckpoints?: readonly HashCheckpoint[];
    untilTick: number;
    actionFactory: any;
    extensionState?: unknown;
    worldState?: unknown;
    restoreExtensionState?(state: unknown): void;
    restoreWorldState?(state: unknown): void;
}

export class SoloPlayTurnManager {
    private gameTurnMillis = 1000 / GameSpeed.BASE_TICKS_PER_SECOND;
    private errorState = false;
    private disposed = false;
    private turnCommitCallbacks?: (() => void)[];
    private gameSpeedChanged = false;
    private resumeActionsByTick?: Map<number, ActionRecord[]>;
    private resumeUntilTick = 0;
    private resumeCampaignHashes?: Map<number, number>;
    private resumeActionFactory?: any;
    private resumeExtensionState?: unknown;
    private resumeStateRestorer?: (state: unknown) => void;
    private resumeWorldState?: unknown;
    private resumeWorldStateRestorer?: (state: unknown) => void;
    private zeroTickCampaignSnapshot = false;
    private pendingResumeSelections?: PendingSoloCampaignSelections;
    public readonly onActionsSent = new EventDispatcher<this, void>();

    private readonly onGameSpeedChanged = () => {
        this.gameSpeedChanged = true;
    };

    constructor(
        private readonly game: any,
        private readonly currentPlayer: any,
        private readonly inputActions: { dequeueAll(): any[]; push?(...actions: Action[]): void; peekAll?(): readonly unknown[] },
        private readonly actionLogger?: { debug(message: string): void },
        private readonly replayRecorder?: { recordActions?(tick: number, actions: any[]): void; recordPreTurn?(tick: number): void },
        resume?: SoloResumeData
    ) {
        if (resume) {
            assertNoActiveStockCampaignTeamSnapshot(undefined,resume.worldState);
            guardExclusiveOrdinaryPersistenceOffer(resume);
            const offeredNeutral=guardOfferedNeutralGarrisonResume(resume,"records","untilTick");
            if(offeredNeutral)
                validatePlayerNeutralGarrisonHistory(game,offeredNeutral.frontier,[offeredNeutral.records]);
            guardOfferedOrdinaryPaidOreGatherResume(game,resume,"untilTick","records");
            const offeredEasy=guardOfferedNeutralGarrisonResume(resume,"records","untilTick",offersEasyNeutralGarrison);
            if(offeredEasy)
                validateEasyNeutralGarrisonHistory([offeredEasy.records]);
            if (offersOrdinaryNormalAiBuildup(game, resume.worldState))
                validateOrdinaryNormalAiBuildupHistory(game, resume.untilTick, [resume.records]);
            this.resumeUntilTick = resume.untilTick;
            if (game.campaignMode === true && game.soloCampaignSelection === true && resume.hashCheckpoints?.length) {
                const hashes = this.resumeCampaignHashes = new Map<number, number>();
                for (const {tick, hash} of resume.hashCheckpoints) {
                    if (!Number.isSafeInteger(tick) || tick < 0 || tick > resume.untilTick ||
                        !Number.isSafeInteger(hash) || hash < 0 || hash > 0xffffffff ||
                        (hashes.has(tick) && hashes.get(tick) !== hash))
                        throw Error("Invalid solo campaign replay hash checkpoint at tick " + tick);
                    hashes.set(tick, hash);
                }
            }
            this.pendingResumeSelections=parsePendingSoloCampaignSelections((resume.extensionState as any)?.pendingSoloCampaignSelections);
            if (this.pendingResumeSelections &&
                (game.campaignMode !== true || game.soloCampaignSelection !== true ||
                    this.pendingResumeSelections.tick!==resume.untilTick || resume.worldState===undefined ||
                    game.getSoloCampaignHuman?.()!==currentPlayer || game.localPlayer!==currentPlayer ||
                    currentPlayer?.playerListIndex!==this.pendingResumeSelections.playerId ||
                    !inputActions.peekAll || !inputActions.push ||
                    resume.records.some(record=>record.tick>=resume.untilTick)))
                throw Error("Invalid pending solo campaign selection resume boundary");
            // Ordinary snapshot-backed zero-tick campaigns still have a
            // restore frontier, even when the live input queue is empty.
            this.zeroTickCampaignSnapshot = resume.untilTick===0 &&
                game.campaignMode===true && game.soloCampaignSelection===true &&
                !!currentPlayer && game.getSoloCampaignHuman?.()===currentPlayer && game.localPlayer===currentPlayer &&
                (resume.worldState!==undefined || resume.extensionState!==undefined);
            if (this.zeroTickCampaignSnapshot && resume.records.length)
                throw Error("Invalid tick-zero campaign snapshot action history");
            this.resumeActionFactory = resume.actionFactory;
            this.resumeExtensionState = resume.extensionState;
            this.resumeStateRestorer = resume.restoreExtensionState;
            this.resumeWorldState = resume.worldState;
            this.resumeWorldStateRestorer = resume.restoreWorldState ?? (state => restoreWorldState(this.game, state, {
                strict: true,
                createObject: (type, name) => this.game.createObject?.(type, name),
                spawnObject: (object, tile) => this.game.restoreSpawnedObject?.(object, tile),
                unspawnObject: object => this.game.restoreUnspawnedObject?.(object),
            }));
            this.resumeActionsByTick = new Map();
            for (const record of resume.records) {
                let list = this.resumeActionsByTick.get(record.tick);
                if (!list) {
                    this.resumeActionsByTick.set(record.tick, list = []);
                }
                list.push(record);
            }
        }
    }

    isResuming(): boolean {
        if (!this.resumeActionsByTick) return false;
        if (this.game.currentTick < this.resumeUntilTick) return true;
        return this.game.currentTick === this.resumeUntilTick &&
            (this.pendingResumeSelections !== undefined || this.zeroTickCampaignSnapshot ||
             (this.resumeUntilTick === 0 && this.resumeCampaignHashes?.has(0) === true));
    }

    init(): void {
        if (this.game.campaignMode === true && this.game.soloCampaignSelection === true && this.inputActions.push) {
            this.game.setCampaignSelectionSink?.((unitId: number) => {
                if (this.isResuming() || this.game.status === GameStatus.Ended) return;
                const action = new CampaignSelectionAction(this.game);
                action.unitId = unitId;
                this.inputActions.push!(action);
            });
        }
        this.game.desiredSpeed.onChange.subscribe(this.onGameSpeedChanged);
        this.computeGameTurn(this.game.speed.value);
    }

    capturePendingSoloCampaignSelections(): PendingSoloCampaignSelections | undefined {
        const pending=this.inputActions.peekAll?.()??[];
        if (!pending.length) return undefined;
        if (this.game.campaignMode !== true || this.game.soloCampaignSelection !== true) {
            if (pending.some(action=>action instanceof CampaignSelectionAction))
                throw Error("Pending solo campaign selections are not supported in this session");
            return undefined;
        }
        if (!this.isResuming() && !this.errorState && pending.length===2) {
            const [select,move]=pending;
            if (select instanceof SelectUnitsAction && move instanceof OrderUnitsAction &&
                select.player===this.currentPlayer && move.player===this.currentPlayer &&
                select.unitIds.length===1 && move.orderType===OrderType.Move && move.queue===false &&
                move.target && !move.target.obj && !move.target.getBridge() && !move.target.hasExplicitBridgeMode()) {
                const {rx,ry}=move.target.tile;
                const tile=this.game.map.tiles.getByMapCoords(rx,ry);
                if (!tile || move.target.tile!==tile || !move.target.equals(this.game.createTarget(undefined,tile)))
                    throw Error("Cannot save a displaced solo campaign move destination");
                const state=parsePendingSoloCampaignSelections({version:2,tick:this.game.currentTick,
                    playerId:this.currentPlayer.playerListIndex,unitIds:select.unitIds,rx,ry})!;
                validatePendingSoloCampaignSelections(this.game,this.currentPlayer,state);
                return state;
            }
        }
        if (this.isResuming() || this.errorState || pending.some(action=>!(action instanceof CampaignSelectionAction)))
            throw Error("Cannot save mixed or resuming campaign input; allow the next turn to finish first");
        const state=parsePendingSoloCampaignSelections({version:1,tick:this.game.currentTick,
            playerId:this.currentPlayer.playerListIndex,unitIds:pending.map(action=>(action as CampaignSelectionAction).unitId)})!;
        validatePendingSoloCampaignSelections(this.game,this.currentPlayer,state);
        return state;
    }

    private computeGameTurn(speed: number): void {
        this.gameTurnMillis = 1000 / (speed * GameSpeed.BASE_TICKS_PER_SECOND);
    }

    setErrorState(): void {
        this.errorState = true;
    }

    getErrorState(): boolean {
        return this.errorState;
    }

    getTurnMillis(): number {
        return this.gameTurnMillis;
    }

    /** A terminal observer may be notified in the middle of a live action
     * or simulation update. Use the actual committed turn frontier, never
     * estimate an extra tick. Outside a turn the current frontier is final. */
    afterCurrentTurnCommit(callback: () => void): void {
        if (this.disposed) return;
        if (this.turnCommitCallbacks) this.turnCommitCallbacks.push(callback);
        else callback();
    }

    doGameTurn(_timestamp: number): boolean {
        if (this.errorState || this.disposed) return false;
        if (this.turnCommitCallbacks) throw Error("Reentrant solo turn");
        const callbacks: (() => void)[] = this.turnCommitCallbacks = [];
        try {
            const processed = this.runGameTurn();
            // The current synchronous turn (including strict catch-up if
            // applicable) completed. A disposed or failed turn must not
            // publish the intermediate state as a terminal replay.
            if (this.turnCommitCallbacks === callbacks) {
                this.turnCommitCallbacks = undefined;
                for (const callback of callbacks) {
                    if (this.disposed) break;
                    callback();
                }
            }
            return processed;
        } finally {
            this.turnCommitCallbacks = undefined;
        }
    }

    private runGameTurn(): boolean {
        // Save-game catch-up: replay the recorded actions for this tick and
        // ignore live input until the saved tick is reached.
        if (this.isResuming()) {
            if (this.pendingResumeSelections && this.inputActions.peekAll?.().length) {
                this.errorState=true;
                throw Error("Cannot restore pending campaign input over a nonempty action queue");
            }
            if (this.game.currentTick === this.resumeUntilTick) {
                this.finishResume();
                return true; // tick-zero restore only, no simulation advance
            }
            // Same pre-action, pre-update boundary as ReplayRecorder and ReplayTurnManager.
            this.verifyCampaignResumeHash();
            this.inputActions.dequeueAll();
            const records = this.resumeActionsByTick!.get(this.game.currentTick);
            if (records) {
                for (const record of records) {
                    try {
                        const action = this.resumeActionFactory.create(record.actionType);
                        action.unserialize(record.data);
                        action.player = this.game.getPlayer(record.playerId);
                        action.process();
                    }
                    catch (error) {
                        console.warn(`[TurnManager] Failed to resume action at tick ${this.game.currentTick}:`, error);
                    }
                }
            }
            this.game.update();
            if (this.game.currentTick >= this.resumeUntilTick) this.finishResume();

            if (this.gameSpeedChanged) {
                this.game.speed.value = this.game.desiredSpeed.value;
                this.computeGameTurn(this.game.speed.value);
                this.gameSpeedChanged = false;
            }
            return true;
        }

        if (this.game.status !== GameStatus.Ended) {
            // Record the agreed pre-action boundary even when this is an idle turn.
            this.replayRecorder?.recordPreTurn?.(this.game.currentTick);
            let actions = this.inputActions.dequeueAll();
            if (actions.length) {
                // Menu actions (e.g. Observe/Resign) can be queued without a player.
                // Playback must use the same canonical owner that processActions applies.
                for (const action of actions) action.player = this.currentPlayer;
                this.replayRecorder?.recordActions?.(this.game.currentTick, actions);
                this.onActionsSent.dispatch(this);
            } else {
                actions = [new NoAction()];
            }
            this.processActions(actions);
        }

        this.game.update();

        if (this.gameSpeedChanged) {
            this.game.speed.value = this.game.desiredSpeed.value;
            this.computeGameTurn(this.game.speed.value);
            this.gameSpeedChanged = false;
        }

        return true;
    }

    private verifyCampaignResumeHash(): void {
        const tick = this.game.currentTick;
        const expected = this.resumeCampaignHashes?.get(tick);
        if (expected !== undefined) {
            const actual = this.game.getHash();
            if (actual !== expected) {
                this.errorState = true;
                throw Error(`Solo campaign resume desync at tick ${tick}: expected=${expected}, actual=${actual}`);
            }
        }
    }

    private finishResume(): void {
        try {
            // Independently replayed campaign permission and active paid exit
            // production/movement authority must agree before either envelope
            // can mutate state, including the new tick-zero resume frontier.
            preflightOrdinaryHospitalSnapshotResume(this.game,this.resumeWorldState,this.resumeExtensionState);
            preflightAdjacentInfantryTailResume(this.game,this.resumeWorldState,this.resumeExtensionState);
            assertNoActiveStockCampaignTeamSnapshot(this.game,this.resumeWorldState);
            if (this.resumeWorldState !== undefined || this.resumeExtensionState !== undefined)
                this.game.triggers?.validateStockBuildInfantry?.((this.resumeExtensionState as any)?.triggerState);
            preflightOrdinarySuppressionResume(this.game,this.resumeWorldState,this.resumeExtensionState,()=>captureWorldState(this.game),validateExtensionState);
            preflightOrdinaryPaidAircraftRepairResume(this.game,this.resumeWorldState,this.resumeExtensionState,()=>captureWorldState(this.game),validateExtensionState);
            preflightExclusiveOrdinaryPersistenceResume(this.game,this.resumeWorldState,this.resumeExtensionState);
            preflightPlayerNeutralGarrisonResume(this.game,this.resumeWorldState,this.resumeExtensionState,validateWorldState,validateExtensionState,
                ()=>captureWorldState(this.game),()=>captureExtensionState(this.game),this.resumeActionsByTick?.values()??[]);
            preflightOrdinaryPaidOreGatherResume(this.game,this.resumeWorldState,this.resumeExtensionState,validateWorldState,validateExtensionState,
                ()=>captureWorldState(this.game),()=>captureExtensionState(this.game),this.resumeActionsByTick?.values()??[]);
            preflightEasyNeutralGarrisonResume(this.game,this.resumeWorldState,this.resumeExtensionState,validateWorldState,validateExtensionState,
                ()=>captureWorldState(this.game),()=>captureExtensionState(this.game),this.resumeActionsByTick?.values()??[]);
            preflightCampaignRedeployResume(this.game,this.resumeWorldState,this.resumeExtensionState);
            preflightOrdinaryPaidBuildingBuildupResume(this.game,this.resumeWorldState,this.resumeExtensionState,validateWorldState,validateExtensionState,
                ()=>captureWorldState(this.game),()=>captureExtensionState(this.game),this.resumeActionsByTick?.values()??[]);
            if(this.resumeWorldState!==undefined){
                preflightOrdinaryApproachMovement(this.game,this.resumeExtensionState);
                preflightPaidInfantryExitProduction(this.game,this.resumeExtensionState);
                preflightPaidVehicleExitProduction(this.game,this.resumeExtensionState);
                preflightOrdinaryPaidOreUnloadProduction(this.game,this.resumeExtensionState);
                preflightOrdinaryPaidDepotRepairProduction(this.game,this.resumeExtensionState);
            }
            if (this.zeroTickCampaignSnapshot) {
                // Preflight both structural envelopes before either restorer
                // mutates state. Existing strict semantic checks still run.
                if (this.resumeWorldState!==undefined) {
                    const world=validateWorldState(this.resumeWorldState);
                    if (world.tick!==0 || world.status!==GameStatus.Started)
                        throw Error("Invalid tick-zero campaign world snapshot boundary");
                }
                if (this.resumeExtensionState!==undefined) validateExtensionState(this.resumeExtensionState);
            }
            if (this.resumeWorldState !== undefined) {
                if (!this.resumeWorldStateRestorer) {
                    this.errorState = true;
                    throw new Error("Saved world state cannot be restored");
                }
                try {
                    this.resumeWorldStateRestorer(this.resumeWorldState);
                }
                catch (error) {
                    this.errorState = true;
                    throw error;
                }
            }
            if (this.resumeExtensionState !== undefined) {
                if (!this.resumeStateRestorer) {
                    this.errorState = true;
                    throw new Error("Saved extension state cannot be restored");
                }
                try {
                    this.resumeStateRestorer(this.resumeExtensionState);
                }
                catch (error) {
                    this.errorState = true;
                    throw error;
                }
            }
            // A separately supplied end-frontier checkpoint, unlike an
            // ordinary recorded pre-turn sample, describes the restored save.
            this.verifyCampaignResumeHash();
            this.resumeCampaignHashes = undefined;
            if (this.pendingResumeSelections) {
                if (!this.inputActions.peekAll || !this.inputActions.push || this.inputActions.peekAll().length)
                    throw Error("Cannot restore pending campaign input over a nonempty action queue");
                validatePendingSoloCampaignSelections(this.game,this.currentPlayer,this.pendingResumeSelections);
                const pending=this.pendingResumeSelections;
                let actions:Action[];
                if (pending.version===2) {
                    // Use the same factory (and order selection context) as live input.
                    const select=this.resumeActionFactory.create(ActionType.SelectUnits);
                    const move=this.resumeActionFactory.create(ActionType.OrderUnits);
                    select.player=move.player=this.currentPlayer;
                    select.unitIds=[...pending.unitIds];
                    move.orderType=OrderType.Move;
                    move.target=this.game.createTarget(undefined,this.game.map.tiles.getByMapCoords(pending.rx,pending.ry));
                    actions=[select,move];
                } else actions=pending.unitIds.map(id=>{
                    const action=new CampaignSelectionAction(this.game);action.unitId=id;return action;
                });
                this.inputActions.push(...actions);
                this.pendingResumeSelections=undefined;
            }
            this.zeroTickCampaignSnapshot = false;
            this.resumeActionsByTick = undefined;
            this.resumeActionFactory = undefined;
            this.resumeExtensionState = undefined;
            this.resumeStateRestorer = undefined;
            this.resumeWorldState = undefined;
            this.resumeWorldStateRestorer = undefined;
        } catch (error) {
            this.errorState=true;
            throw error;
        }
    }

    private processActions(actions: any[]): void {
        actions.forEach((action) => {
            action.player = this.currentPlayer;
            // A malformed or failing action must not abort the whole turn:
            // the throw would skip every remaining action AND this tick's
            // game.update(), permanently jamming the input pipeline while the
            // world keeps rendering — the game appears alive but ignores all
            // commands. Drop the bad action and keep the turn going.
            try {
                action.process();
            }
            catch (error) {
                console.error(`[TurnManager] Dropped action that failed to process: ${action?.constructor?.name}`, error);
            }
            const printable = action.print?.();
            if (printable) {
                this.actionLogger?.debug(`(${action.player.name})@${this.game.currentTick}: ${printable}`);
            }
        });
    }

    dispose(): void {
        this.disposed = true;
        this.turnCommitCallbacks = undefined;
        if (this.game.campaignMode === true && this.game.soloCampaignSelection === true) this.game.setCampaignSelectionSink?.(undefined);
        this.game.desiredSpeed.onChange.unsubscribe(this.onGameSpeedChanged);
    }
}
