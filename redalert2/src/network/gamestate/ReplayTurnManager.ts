import {preflightOrdinaryPaidAircraftRepairResume} from "@/game/state/OrdinaryPaidAircraftRepairPreflight";
import {preflightOrdinarySuppressionResume} from "@/game/state/OrdinarySuppressionStancePreflight";
import {preflightAdjacentInfantryTailResume} from "@/game/state/PaidInfantryExitPreflight";
import {assertNoActiveStockCampaignTeamSnapshot,preflightStockCampaignTeamReplay} from "@/game/state/StockCampaignPaidAiDemandPreflight";
import {preflightOrdinaryHospitalSnapshotResume} from "@/game/state/YrOrdinaryHospitalPreflight";
import {guardExclusiveOrdinaryPersistenceOffer,preflightExclusiveOrdinaryPersistenceResume} from "@/game/state/ExclusiveOrdinaryPersistencePreflight";
import {guardOfferedNeutralGarrisonResume,preflightPlayerNeutralGarrisonResume,validatePlayerNeutralGarrisonHistory} from "@/game/state/PlayerNeutralGroundGarrisonPreflight";
import {guardOfferedOrdinaryPaidOreGatherResume,preflightOrdinaryPaidOreGatherResume} from "@/game/state/OrdinaryPaidOreGatherPreflight";
import {offersEasyNeutralGarrison,preflightEasyNeutralGarrisonResume,validateEasyNeutralGarrisonHistory} from "@/game/state/OrdinaryEasyNeutralGarrisonPreflight";
import { offersOrdinaryNormalAiBuildup, preflightOrdinaryPaidBuildingBuildupResume,
    validateOrdinaryNormalAiBuildupHistory } from "@/game/state/OrdinaryPaidBuildingBuildupPreflight";
import { parsePendingSoloCampaignSelections } from "@/game/state/PendingSoloCampaignSelections";
import { ActionRecord, ReplayEventRecord, ReplayEventType, HashCheckpoint } from './Replay';
import { ChatMessageReplayEvent } from './replay/ChatMessageReplayEvent';
import { TauntReplayEvent } from './replay/TauntReplayEvent';
import { GameStatus } from "@/game/Game";
import { GameSpeed } from '@/game/GameSpeed';
import { canonicalLanReplayHistory, hasLanCanonicalHashMarker, assertCanonicalLanLaunch } from "@/game/gameopts/LanCanonicalHashPolicy";
import { EventDispatcher } from '@/util/event';
import { captureExtensionState, restoreExtensionState, validateExtensionState } from '@/game/state/ExtensionStateSnapshot';
import { captureWorldState, restoreWorldState, validateWorldState } from '@/game/state/WorldStateSnapshot';

export type ReplayExtensionStateRestorer = (state: unknown) => void;

export class ReplayTurnManager {
    private gameTurnMillis = 1000 / GameSpeed.BASE_TICKS_PER_SECOND;
    private errorState = false;
    private gameSpeedChanged = false;
    private finished = false;
    private readonly canonicalLan: boolean;

    private actionsByTick: Map<number, ActionRecord[]>;
    private eventsByTick: Map<number, ReplayEventRecord[]>;
    private hashByTick: Map<number, number>;
    private readonly extensionStateRestorer: ReplayExtensionStateRestorer;
    private readonly worldStateRestorer: (state: unknown) => void;

    public readonly onReplayEvent = new EventDispatcher<this, any>();
    public readonly onActionsSent = new EventDispatcher<this, void>();
    public readonly onFinished = new EventDispatcher<this, void>();

    private readonly onGameSpeedChanged = () => {
        this.gameSpeedChanged = true;
    };

    constructor(
        private readonly game: any,
        private readonly replay: any,
        private readonly actionFactory: any,
        private readonly actionLogger?: { debug(message: string): void },
        extensionStateRestorer?: ReplayExtensionStateRestorer,
        worldStateRestorer?: (state: unknown) => void,
    ) {
        const canonicalLanSeed = canonicalLanReplayHistory(replay);
        this.canonicalLan = canonicalLanSeed !== undefined;
        if (canonicalLanSeed !== undefined || hasLanCanonicalHashMarker(game.gameOpts)) {
            assertCanonicalLanLaunch(game.gameOpts, canonicalLanSeed);
            const context = game.getLanOrderActionContext?.("match");
            if (game.startTimestamp !== canonicalLanSeed || !context ||
                actionFactory.getRegisteredOrderActionContext?.() !== context) {
                throw new Error("Canonical LAN replay game, seed or order context mismatch");
            }
        }
        assertNoActiveStockCampaignTeamSnapshot(undefined,replay.worldState);
        guardExclusiveOrdinaryPersistenceOffer(replay);
        const offeredNeutral=guardOfferedNeutralGarrisonResume(replay,"actionRecords","finishedTick");
        if(offeredNeutral)
            validatePlayerNeutralGarrisonHistory(game,offeredNeutral.frontier,[offeredNeutral.records]);
        guardOfferedOrdinaryPaidOreGatherResume(game,replay,"finishedTick","actionRecords");
        const offeredEasy=guardOfferedNeutralGarrisonResume(replay,"actionRecords","finishedTick",offersEasyNeutralGarrison);
        if(offeredEasy)
            validateEasyNeutralGarrisonHistory([offeredEasy.records]);
        if (offersOrdinaryNormalAiBuildup(game, replay.worldState))
            validateOrdinaryNormalAiBuildupHistory(game, replay.finishedTick, [replay.actionRecords ?? []]);
        // A viewer may inspect a saved future move, never execute it as history.
        // Enforce the same unambiguous committed frontier as solo resume.
        if (replay.extensionState?.pendingSoloCampaignSelections?.version===2) {
            const pending=parsePendingSoloCampaignSelections(replay.extensionState.pendingSoloCampaignSelections)!;
            if (!game.getSoloCampaignHuman?.() || replay.worldState===undefined ||
                pending.tick!==replay.finishedTick ||
                replay.actionRecords.some((record:ActionRecord)=>record.tick>=pending.tick))
                throw Error("Invalid replay viewer pending solo campaign move boundary");
        }
        this.extensionStateRestorer = extensionStateRestorer ??
            (state => restoreExtensionState(this.game, state, {
                strict: true,
                pendingSelectionPolicy: "viewer",
                superWeaponWorld: this.game,
            }));
        this.worldStateRestorer = worldStateRestorer ??
            (state => restoreWorldState(this.game, state, {
                strict: true,
                createObject: (type, name) => this.game.createObject?.(type, name),
                spawnObject: (object, tile) => this.game.restoreSpawnedObject?.(object, tile),
                unspawnObject: object => this.game.restoreUnspawnedObject?.(object),
            }));
        this.actionsByTick = this.buildTickMap<ActionRecord>(replay.actionRecords ?? [], r => r.tick);
        this.eventsByTick = this.buildTickMap<ReplayEventRecord>(replay.eventRecords ?? [], r => r.tick);
        this.hashByTick = new Map<number, number>();
        for (const cp of (replay.hashCheckpoints ?? []) as HashCheckpoint[]) {
            this.hashByTick.set(cp.tick, cp.hash);
        }
    }

    init(): void {
        if (this.game.campaignMode === true && this.game.soloCampaignSelection === true) this.game.setCampaignSelectionSink?.(() => {});
        this.game.desiredSpeed.onChange.subscribe(this.onGameSpeedChanged);
        this.computeGameTurn(this.game.speed.value);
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

    isFinished(): boolean {
        return this.finished;
    }

    doGameTurn(_timestamp: number): boolean {
        if (this.errorState || this.finished) {
            return false;
        }

        const tick = this.game.currentTick;
        const finishedTick = this.replay.finishedTick;
        if (Number.isSafeInteger(finishedTick) && finishedTick >= 0 && tick >= finishedTick) {
            try{
                preflightOrdinaryHospitalSnapshotResume(this.game,this.replay.worldState,this.replay.extensionState);
                preflightStockCampaignTeamReplay(this.game,this.replay.worldState,this.replay.extensionState);
                preflightAdjacentInfantryTailResume(this.game,this.replay.worldState,this.replay.extensionState);
                if (this.replay.worldState !== undefined || this.replay.extensionState !== undefined)
                    this.game.triggers?.validateStockBuildInfantry?.(this.replay.extensionState?.triggerState);
            }catch(error){
                this.setErrorState();throw error;
            }
            preflightOrdinarySuppressionResume(this.game,this.replay.worldState,this.replay.extensionState,()=>captureWorldState(this.game),validateExtensionState);
            preflightOrdinaryPaidAircraftRepairResume(this.game,this.replay.worldState,this.replay.extensionState,()=>captureWorldState(this.game),validateExtensionState);
            preflightExclusiveOrdinaryPersistenceResume(this.game,this.replay.worldState,this.replay.extensionState);
            preflightPlayerNeutralGarrisonResume(this.game,this.replay.worldState,this.replay.extensionState,validateWorldState,validateExtensionState,
                ()=>captureWorldState(this.game),()=>captureExtensionState(this.game),this.actionsByTick.values());
            preflightOrdinaryPaidOreGatherResume(this.game,this.replay.worldState,this.replay.extensionState,validateWorldState,validateExtensionState,
                ()=>captureWorldState(this.game),()=>captureExtensionState(this.game),this.actionsByTick.values());
            preflightEasyNeutralGarrisonResume(this.game,this.replay.worldState,this.replay.extensionState,validateWorldState,validateExtensionState,
                ()=>captureWorldState(this.game),()=>captureExtensionState(this.game),this.actionsByTick.values());
            preflightOrdinaryPaidBuildingBuildupResume(this.game,this.replay.worldState,this.replay.extensionState,validateWorldState,validateExtensionState,
                ()=>captureWorldState(this.game),()=>captureExtensionState(this.game),this.actionsByTick.values());
            if (this.replay.worldState !== undefined) {
                try {
                    this.worldStateRestorer(this.replay.worldState);
                }
                catch (error) {
                    const message = error instanceof Error ? error.message : String(error);
                    throw new Error(
                        `[ReplayTurnManager] Cannot restore world state at tick ${tick}: ${message}`,
                    );
                }
            }
            if (this.replay.extensionState !== undefined) {
                try {
                    this.extensionStateRestorer(this.replay.extensionState);
                }
                catch (error) {
                    const message = error instanceof Error ? error.message : String(error);
                    throw new Error(
                        `[ReplayTurnManager] Cannot restore extension state at tick ${tick}: ${message}`,
                    );
                }
            }
            this.verifyHash(tick);
            if (this.canonicalLan && (tick !== finishedTick || this.game.status !== GameStatus.Ended ||
                this.game.alliances.getHostilePlayers().length)) {
                this.setErrorState();
                throw new Error("Canonical LAN replay did not reach a globally committed terminal world");
            }
            this.finished = true;
            this.onFinished.dispatch(this, undefined);
            return false;
        }
        this.verifyHash(tick);

        // Inject actions for this tick
        const records = this.actionsByTick.get(tick);
        if (records) {
            for (const record of records) {
                try {
                    const action = this.actionFactory.create(record.actionType);
                    action.unserialize(record.data);
                    action.player = this.game.getPlayer(record.playerId);
                    action.process();

                    const printable = action.print?.();
                    if (printable) {
                        this.actionLogger?.debug(`[replay](${action.player?.name})@${tick}: ${printable}`);
                    }
                } catch (error) {
                    if (this.canonicalLan) {
                        this.setErrorState();
                        throw new Error(`Canonical LAN replay action failed at tick ${tick}`, {cause:error});
                    }
                    console.warn(`[ReplayTurnManager] Failed to replay action at tick ${tick}:`, error);
                }
            }
            this.onActionsSent.dispatch(this);
        }

        // Advance game state
        this.game.update();

        // Dispatch replay events for this tick
        const events = this.eventsByTick.get(tick);
        if (events) {
            for (const event of events) {
                if (event.type === ReplayEventType.Chat) {
                    this.onReplayEvent.dispatch(this, new ChatMessageReplayEvent({
                        playerId: event.playerId,
                        message: event.payload,
                    }));
                } else if (event.type === ReplayEventType.Taunt) {
                    this.onReplayEvent.dispatch(this, new TauntReplayEvent({
                        playerId: event.playerId,
                        tauntNo: parseInt(event.payload, 10),
                    }));
                }
            }
        }

        // Handle game speed changes
        if (this.gameSpeedChanged) {
            this.game.speed.value = this.game.desiredSpeed.value;
            this.computeGameTurn(this.game.speed.value);
            this.gameSpeedChanged = false;
        }

        return true;
    }

    private verifyHash(tick: number): void {
        const expectedHash = this.hashByTick.get(tick);
        if (expectedHash === undefined) return;
        const actualHash = this.game.getHash();
        if (actualHash !== expectedHash) {
            if (this.canonicalLan) this.setErrorState();
            throw new Error(
                `[ReplayTurnManager] Desync detected at tick ${tick}: expected=${expectedHash}, actual=${actualHash}`,
            );
        }
    }

    dispose(): void {
        if (this.game.campaignMode === true && this.game.soloCampaignSelection === true) this.game.setCampaignSelectionSink?.(undefined);
        this.game.desiredSpeed.onChange.unsubscribe(this.onGameSpeedChanged);
    }

    private buildTickMap<T>(records: T[], getKey: (r: T) => number): Map<number, T[]> {
        const map = new Map<number, T[]>();
        for (const record of records) {
            const key = getKey(record);
            let list = map.get(key);
            if (!list) {
                list = [];
                map.set(key, list);
            }
            list.push(record);
        }
        return map;
    }
}
