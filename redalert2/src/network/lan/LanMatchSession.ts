import { LanMeshAppMessage, LanMeshSession, LanMeshSnapshot } from '@/network/lan/LanMeshSession';
import { LanHumanAssignment, LanLaunchDescriptor } from '@/network/lan/LanRoomSession';
import { EventDispatcher } from '@/util/event';
import { base64StringToUint8Array, uint8ArrayToBase64String } from '@/util/string';

interface LanMatchPeerIdentity {
    id: string;
    name: string;
}

interface LanMatchSnapshotMember {
    id: string;
    isSelf: boolean;
    status: 'self' | 'known' | 'connected' | 'connecting';
}

interface LanMatchTransportSnapshot {
    members: LanMatchSnapshotMember[];
}

interface LanMatchTransportMessage {
    from: LanMatchPeerIdentity;
    payload: unknown;
    timestamp: number;
}

export interface LanMatchTransport {
    getSelf(): LanMatchPeerIdentity;
    getSnapshot(): LanMatchTransportSnapshot;
    broadcastAppMessage(payload: unknown, excludedPeerId?: string): void;
    leaveRoom?(): void;
    onSnapshotChange: {
        subscribe(listener: (snapshot: LanMatchTransportSnapshot, source: LanMeshSession) => void): void;
        unsubscribe(listener: (snapshot: LanMatchTransportSnapshot, source: LanMeshSession) => void): void;
    };
    onAppMessage: {
        subscribe(listener: (entry: LanMatchTransportMessage, source: LanMeshSession) => void): void;
        unsubscribe(listener: (entry: LanMatchTransportMessage, source: LanMeshSession) => void): void;
    };
}

interface LanGameTurnMessage {
    type: 'lan-game-turn';
    gameId: string;
    tick: number;
    fromPeerId: string;
    turnId: string;
    actionData: string;
    dropPeerIds: string[];
}

interface LanGameLoadProgressMessage {
    type: 'lan-game-load-progress';
    gameId: string;
    fromPeerId: string;
    loadPercent: number;
}

/** Transport-only acknowledgement of a globally finished committed world.
 * It is not an input action and never marks a player or simulation ended. */
interface LanGameTerminalMessage {
    type: 'lan-game-terminal';
    gameId: string;
    fromPeerId: string;
    tick: number;
    hash: number;
}

export const LAN_TERMINAL_ACK_TIMEOUT_MS = 15_000;
type LanTerminalFrontier = {tick: number; hash: number};
type LanTerminalWait = {
    frontier: LanTerminalFrontier;
    requiredPeerIds: string[];
    promise: Promise<boolean>;
    resolve: (matched: boolean) => void;
    timer: ReturnType<typeof setTimeout>;
    settled: boolean;
};

function isTerminalFrontier(tick: unknown, hash: unknown): tick is number {
    return typeof tick === 'number' && Number.isSafeInteger(tick) && tick >= 0 &&
        typeof hash === 'number' && Number.isInteger(hash) && hash >= 0 && hash <= 0xffffffff;
}

export interface LanMatchTurnBatch {
    tick: number;
    peerId: string;
    turnId: string;
    actionData: Uint8Array;
    dropPeerIds: string[];
    receivedAt: number;
}

export interface LanResolvedTurn {
    tick: number;
    controlPeerId: string;
    dropPeerIds: string[];
    batches: LanMatchTurnBatch[];
}

export interface LanMatchSnapshotState {
    gameId: string;
    localPeerId: string;
    controlPeerId: string;
    activePeerIds: string[];
    suspectedDropPeerIds: string[];
    bufferedTicks: number[];
    batchPeerIdsByTick: Record<number, string[]>;
    pendingLocalTicks: number[];
    allPeersLoaded: boolean;
    loadPercentByPeerId: Record<string, number>;
    transportMembers: LanMatchSnapshotMember[];
}

function sortAssignments(assignments: LanHumanAssignment[]): LanHumanAssignment[] {
    return assignments
        .slice()
        .sort((left, right) => left.slotIndex - right.slotIndex || left.name.localeCompare(right.name, 'zh-Hans-CN'));
}

function cloneBatch(batch: LanMatchTurnBatch): LanMatchTurnBatch {
    return {
        tick: batch.tick,
        peerId: batch.peerId,
        turnId: batch.turnId,
        actionData: new Uint8Array(batch.actionData),
        dropPeerIds: [...batch.dropPeerIds],
        receivedAt: batch.receivedAt,
    };
}

function cloneLaunchDescriptor(descriptor: LanLaunchDescriptor): LanLaunchDescriptor {
    return {
        ...descriptor,
        humanAssignments: descriptor.humanAssignments.map((assignment) => ({ ...assignment })),
        mapTransferStateByPeerId: Object.fromEntries(
            Object.entries(descriptor.mapTransferStateByPeerId).map(([peerId, transferState]) => [peerId, { ...transferState }])
        ),
    };
}

function arePeerListsEqual(left: string[], right: string[]): boolean {
    if (left.length !== right.length) {
        return false;
    }
    return left.every((peerId, index) => peerId === right[index]);
}

function logLanMatch(event: string, details: Record<string, unknown>): void {
    console.log(`[lan-match] ${event}`, details);
}

export class LanMatchSession {
    private readonly descriptor: LanLaunchDescriptor;
    private readonly orderedAssignments: LanHumanAssignment[];
    private readonly assignmentByPeerId = new Map<string, LanHumanAssignment>();
    private readonly activePeerIds = new Set<string>();
    private readonly suspectedDropPeerIds = new Set<string>();
    private readonly turnBatchesByTick = new Map<number, Map<string, LanMatchTurnBatch>>();
    private readonly localTurnIdByTick = new Map<number, string>();
    private readonly loadPercentByPeerId = new Map<string, number>();
    // Retain early acknowledgements: another peer can finish its committed
    // turn before this browser consumes the same already-submitted inputs.
    private readonly terminalFrontiersByPeerId = new Map<string, LanTerminalFrontier>();
    private terminalWait?: LanTerminalWait;

    private lastSnapshot: LanMatchTransportSnapshot;
    private localTurnCounter = 0;
    private disposed = false;
    private roomLeft = false;

    public readonly onSnapshotChange = new EventDispatcher<this, LanMatchSnapshotState>();
    public readonly onActionsReceived = new EventDispatcher<this, string>();

    constructor(
        private readonly transport: LanMatchTransport,
        descriptor: LanLaunchDescriptor,
        private readonly traceTurns = false
    ) {
        this.descriptor = cloneLaunchDescriptor(descriptor);
        this.orderedAssignments = sortAssignments(this.descriptor.humanAssignments);
        this.orderedAssignments.forEach((assignment) => {
            this.assignmentByPeerId.set(assignment.peerId, { ...assignment });
            this.activePeerIds.add(assignment.peerId);
            this.loadPercentByPeerId.set(assignment.peerId, 0);
        });
        this.lastSnapshot = this.transport.getSnapshot();
        this.handleSnapshotChange = this.handleSnapshotChange.bind(this);
        this.handleAppMessage = this.handleAppMessage.bind(this);
        this.transport.onSnapshotChange.subscribe(this.handleSnapshotChange);
        this.transport.onAppMessage.subscribe(this.handleAppMessage);
        this.handleSnapshotChange(this.lastSnapshot, this.transport as LanMeshSession);
    }

    dispose(): void {
        if (this.disposed) {
            return;
        }
        this.disposed = true;
        this.settleTerminalWait(false);
        this.terminalFrontiersByPeerId.clear();
        this.transport.onSnapshotChange.unsubscribe(this.handleSnapshotChange);
        this.transport.onAppMessage.unsubscribe(this.handleAppMessage);
    }

    leaveRoom(): void {
        if (this.roomLeft) {
            return;
        }
        this.roomLeft = true;
        this.settleTerminalWait(false);
        this.transport.leaveRoom?.();
    }

    /**
     * Called only after a normal globally-ended simulation turn is committed.
     * Do not leave merely because this client finished first: a slower client
     * may still be consuming that same turn. Acks do not change active peers,
     * drop suspicion, batches, actions, or the authoritative simulation.
     *
     * A bounded false result is unconfirmed, never a fabricated agreement.
     * The normal explicit leave/disconnect path remains unchanged.
     */
    waitForTerminalPeers(tick: number, hash: number, timeoutMs = LAN_TERMINAL_ACK_TIMEOUT_MS): Promise<boolean> {
        const localPeerId = this.transport.getSelf().id;
        if (this.disposed || this.roomLeft || !this.activePeerIds.has(localPeerId) ||
            !isTerminalFrontier(tick, hash) || !Number.isFinite(timeoutMs) || timeoutMs <= 0) {
            return Promise.resolve(false);
        }
        if (this.terminalWait) {
            const frontier = this.terminalWait.frontier;
            return frontier.tick === tick && frontier.hash === hash
                ? this.terminalWait.promise : Promise.resolve(false);
        }

        const frontier = {tick, hash};
        const requiredPeerIds = this.getOrderedActivePeerIds();
        let resolve!: (matched: boolean) => void;
        const promise = new Promise<boolean>(r => {resolve = r;});
        const timer = setTimeout(() => this.settleTerminalWait(false), Math.min(timeoutMs, LAN_TERMINAL_ACK_TIMEOUT_MS));
        this.terminalWait = {frontier, requiredPeerIds, promise, resolve, timer, settled: false};
        this.terminalFrontiersByPeerId.set(localPeerId, frontier);
        try {
            this.transport.broadcastAppMessage({
                type: 'lan-game-terminal',
                gameId: this.descriptor.gameId,
                fromPeerId: localPeerId,
                tick,
                hash,
            } satisfies LanGameTerminalMessage);
        }
        catch {
            this.settleTerminalWait(false);
            return promise;
        }
        this.checkTerminalWait();
        return promise;
    }

    private checkTerminalWait(): void {
        const wait = this.terminalWait;
        if (!wait || wait.settled) return;
        if (wait.requiredPeerIds.every(peerId => {
            const f = this.terminalFrontiersByPeerId.get(peerId);
            return f?.tick === wait.frontier.tick && f.hash === wait.frontier.hash;
        })) this.settleTerminalWait(true);
    }

    private settleTerminalWait(matched: boolean): void {
        const wait = this.terminalWait;
        if (!wait || wait.settled) return;
        wait.settled = true;
        clearTimeout(wait.timer);
        wait.resolve(matched);
    }

    getLaunchDescriptor(): LanLaunchDescriptor {
        return cloneLaunchDescriptor(this.descriptor);
    }

    getHumanAssignment(peerId: string): LanHumanAssignment | undefined {
        const assignment = this.assignmentByPeerId.get(peerId);
        return assignment ? { ...assignment } : undefined;
    }

    getSnapshot(): LanMatchSnapshotState {
        return this.createSnapshot();
    }

    reportLoadProgress(percent: number): void {
        const localPeerId = this.transport.getSelf().id;
        const nextPercent = Math.max(0, Math.min(100, Math.floor(percent)));
        const currentPercent = this.loadPercentByPeerId.get(localPeerId) ?? 0;
        if (nextPercent <= currentPercent) {
            return;
        }
        this.loadPercentByPeerId.set(localPeerId, nextPercent);
        this.transport.broadcastAppMessage({
            type: 'lan-game-load-progress',
            gameId: this.descriptor.gameId,
            fromPeerId: localPeerId,
            loadPercent: nextPercent,
        } satisfies LanGameLoadProgressMessage);
        this.dispatchSnapshot();
    }

    areAllPlayersLoaded(): boolean {
        return this.getOrderedActivePeerIds().every((peerId) => (this.loadPercentByPeerId.get(peerId) ?? 0) >= 100);
    }

    submitLocalTurn(tick: number, actionData: Uint8Array): string {
        const existingTurnId = this.localTurnIdByTick.get(tick);
        if (existingTurnId) {
            return existingTurnId;
        }

        const localPeerId = this.transport.getSelf().id;
        const turnId = `${localPeerId}:${tick}:${++this.localTurnCounter}`;
        const dropPeerIds = this.getControlPeerId() === localPeerId
            ? this.getSortedPeerIds(this.suspectedDropPeerIds)
            : [];
        const batch: LanMatchTurnBatch = {
            tick,
            peerId: localPeerId,
            turnId,
            actionData: new Uint8Array(actionData),
            dropPeerIds,
            receivedAt: Date.now(),
        };

        this.localTurnIdByTick.set(tick, turnId);
        this.storeBatch(batch);
        // Ordinary frame-by-frame trace is opt-in, including construction of
        // its detail arrays. Keep exceptional control/drop diagnostics visible.
        if (this.traceTurns || dropPeerIds.length || this.suspectedDropPeerIds.size) {
            logLanMatch('submit-local-turn', {
                localPeerId,
                tick,
                turnId,
                controlPeerId: this.getControlPeerId(),
                dropPeerIds,
                activePeerIds: this.getOrderedActivePeerIds(),
            });
        }
        this.transport.broadcastAppMessage({
            type: 'lan-game-turn',
            gameId: this.descriptor.gameId,
            tick,
            fromPeerId: localPeerId,
            turnId,
            actionData: uint8ArrayToBase64String(actionData),
            dropPeerIds,
        } satisfies LanGameTurnMessage);

        return turnId;
    }

    tryConsumeTurn(tick: number): LanResolvedTurn | undefined {
        const tickBatches = this.turnBatchesByTick.get(tick);
        if (!tickBatches) {
            return undefined;
        }

        // A terminal-ready peer may disconnect after our bounded hold but
        // before this browser consumes its already-complete final turn.
        // Preserve that real buffered input exactly once; never substitute
        // missing batches or defer ordinary drops on subsequent turns.
        const protectedControlBatch = this.getBufferedTerminalControlBatch(tick, tickBatches);
        const controlPeerId = protectedControlBatch?.peerId ?? this.getControlPeerId();
        const controlBatch = protectedControlBatch ?? tickBatches.get(controlPeerId);
        if (!controlBatch) {
            return undefined;
        }

        const dropPeerIds = controlBatch.dropPeerIds.filter((peerId) => this.activePeerIds.has(peerId));
        const expectedPeerIds = this.getOrderedActivePeerIds().filter((peerId) => !dropPeerIds.includes(peerId));
        if (expectedPeerIds.some((peerId) => !tickBatches.has(peerId))) {
            return undefined;
        }

        const resolvedBatches = expectedPeerIds
            .map((peerId) => tickBatches.get(peerId))
            .filter((batch): batch is LanMatchTurnBatch => Boolean(batch))
            .map(cloneBatch);

        this.turnBatchesByTick.delete(tick);
        this.commitDrops(dropPeerIds);
        if (this.traceTurns || dropPeerIds.length || protectedControlBatch || this.suspectedDropPeerIds.size) {
            logLanMatch('resolve-turn', {
                localPeerId: this.transport.getSelf().id,
                tick,
                controlPeerId,
                dropPeerIds,
                peerIds: resolvedBatches.map((batch) => batch.peerId),
            });
        }

        const localTurnId = this.localTurnIdByTick.get(tick);
        if (localTurnId) {
            this.localTurnIdByTick.delete(tick);
            this.onActionsReceived.dispatch(this, localTurnId);
        }

        this.dispatchSnapshot();
        return {
            tick,
            controlPeerId,
            dropPeerIds: [...dropPeerIds],
            batches: resolvedBatches,
        };
    }

    private handleSnapshotChange(snapshot: LanMatchTransportSnapshot, _source: LanMeshSession): void {
        this.lastSnapshot = snapshot;
        const connectedPeerIds = new Set(
            snapshot.members
                .filter((member) => member.isSelf || member.status === 'connected')
                .map((member) => member.id)
        );

        this.getOrderedActivePeerIds().forEach((peerId) => {
            if (!connectedPeerIds.has(peerId)) {
                this.suspectedDropPeerIds.add(peerId);
            }
        });

        this.refreshLocalControlTurns();
        this.dispatchSnapshot();
    }

    private handleAppMessage(entry: LanMeshAppMessage, _source: LanMeshSession): void {
        const payload = entry.payload;
        if (!payload || typeof payload !== 'object') {
            return;
        }

        const message = payload as LanGameTurnMessage | LanGameLoadProgressMessage | LanGameTerminalMessage;
        if (message.gameId !== this.descriptor.gameId) {
            return;
        }
        if (message.fromPeerId !== entry.from.id || !this.assignmentByPeerId.has(message.fromPeerId)) {
            return;
        }

        if (message.type === 'lan-game-terminal') {
            const peerId = message.fromPeerId;
            if (this.disposed || this.roomLeft || peerId === this.transport.getSelf().id ||
                !this.activePeerIds.has(peerId) || !isTerminalFrontier(message.tick, message.hash)) {
                return;
            }
            // One immutable claim per assigned peer: an exact duplicate is
            // harmless; a conflicting/stale claimed frontier cannot replace it.
            if (!this.terminalFrontiersByPeerId.has(peerId)) {
                this.terminalFrontiersByPeerId.set(peerId, {tick: message.tick, hash: message.hash});
                this.checkTerminalWait();
            }
            return;
        }

        if (message.type === 'lan-game-load-progress') {
            const currentPercent = this.loadPercentByPeerId.get(message.fromPeerId) ?? 0;
            if (message.loadPercent > currentPercent) {
                this.loadPercentByPeerId.set(message.fromPeerId, Math.min(100, Math.floor(message.loadPercent)));
                this.dispatchSnapshot();
            }
            return;
        }

        if (message.type !== 'lan-game-turn') {
            return;
        }

        this.storeBatch({
            tick: message.tick,
            peerId: message.fromPeerId,
            turnId: message.turnId,
            actionData: base64StringToUint8Array(message.actionData),
            dropPeerIds: this.getSortedPeerIds(new Set((message.dropPeerIds ?? []).filter((peerId) => this.activePeerIds.has(peerId)))),
            receivedAt: entry.timestamp,
        });
        if (this.traceTurns || message.dropPeerIds?.length || this.suspectedDropPeerIds.size) {
            logLanMatch('receive-turn', {
                localPeerId: this.transport.getSelf().id,
                fromPeerId: message.fromPeerId,
                tick: message.tick,
                turnId: message.turnId,
                dropPeerIds: message.dropPeerIds ?? [],
            });
        }
    }

    private storeBatch(batch: LanMatchTurnBatch): void {
        if (!this.activePeerIds.has(batch.peerId)) {
            return;
        }

        let tickBatches = this.turnBatchesByTick.get(batch.tick);
        if (!tickBatches) {
            tickBatches = new Map<string, LanMatchTurnBatch>();
            this.turnBatchesByTick.set(batch.tick, tickBatches);
        }
        const existingBatch = tickBatches.get(batch.peerId);
        if (existingBatch) {
            if (existingBatch.turnId === batch.turnId &&
                !arePeerListsEqual(existingBatch.dropPeerIds, batch.dropPeerIds)) {
                tickBatches.set(batch.peerId, cloneBatch(batch));
                this.dispatchSnapshot();
            }
            return;
        }

        tickBatches.set(batch.peerId, cloneBatch(batch));
        this.suspectedDropPeerIds.delete(batch.peerId);
        this.dispatchSnapshot();
    }

    /**
     * A received terminal marker is not a world instruction. It only prevents
     * a transport departure from rewriting an already complete real input
     * turn for that exact acknowledged frontier. If ANY suspected active
     * peer lacks its marker or real batch, or the original control batch
     * cannot resolve normally, use the existing ordinary disconnect policy.
     */
    private getBufferedTerminalControlBatch(tick: number, tickBatches: Map<string, LanMatchTurnBatch>): LanMatchTurnBatch | undefined {
        const active = this.getOrderedActivePeerIds();
        const suspected = active.filter(peerId => this.suspectedDropPeerIds.has(peerId));
        if (!suspected.length || suspected.some(peerId =>
            this.terminalFrontiersByPeerId.get(peerId)?.tick !== tick + 1 || !tickBatches.has(peerId))) {
            return undefined;
        }

        const control = tickBatches.get(active[0]);
        if (!control || suspected.some(peerId => control.dropPeerIds.includes(peerId))) return undefined;
        const expected = active.filter(peerId => !control.dropPeerIds.includes(peerId));
        if (expected.some(peerId => !tickBatches.has(peerId))) return undefined;
        return control;
    }

    private refreshLocalControlTurns(): void {
        const localPeerId = this.transport.getSelf().id;
        if (this.getControlPeerId() !== localPeerId) {
            return;
        }

        const nextDropPeerIds = this.getSortedPeerIds(this.suspectedDropPeerIds);
        this.localTurnIdByTick.forEach((turnId, tick) => {
            const tickBatches = this.turnBatchesByTick.get(tick);
            const localBatch = tickBatches?.get(localPeerId);
            if (!tickBatches || !localBatch || this.getBufferedTerminalControlBatch(tick, tickBatches) ||
                arePeerListsEqual(localBatch.dropPeerIds, nextDropPeerIds)) {
                return;
            }

            const updatedBatch: LanMatchTurnBatch = {
                ...localBatch,
                dropPeerIds: [...nextDropPeerIds],
            };
            tickBatches.set(localPeerId, updatedBatch);
            logLanMatch('refresh-control-turn', {
                localPeerId,
                tick,
                turnId,
                dropPeerIds: updatedBatch.dropPeerIds,
            });
            this.transport.broadcastAppMessage({
                type: 'lan-game-turn',
                gameId: this.descriptor.gameId,
                tick,
                fromPeerId: localPeerId,
                turnId,
                actionData: uint8ArrayToBase64String(updatedBatch.actionData),
                dropPeerIds: updatedBatch.dropPeerIds,
            } satisfies LanGameTurnMessage);
        });
    }

    private commitDrops(dropPeerIds: string[]): void {
        if (!dropPeerIds.length) {
            return;
        }

        dropPeerIds.forEach((peerId) => {
            this.activePeerIds.delete(peerId);
            this.suspectedDropPeerIds.delete(peerId);
        });

        Array.from(this.turnBatchesByTick.entries()).forEach(([tick, tickBatches]) => {
            dropPeerIds.forEach((peerId) => tickBatches.delete(peerId));
            if (!tickBatches.size) {
                this.turnBatchesByTick.delete(tick);
            }
        });
    }

    private getControlPeerId(): string {
        const orderedActivePeerIds = this.getOrderedActivePeerIds();
        const availableControlPeers = orderedActivePeerIds.filter((peerId) => !this.suspectedDropPeerIds.has(peerId));
        return availableControlPeers[0] ?? orderedActivePeerIds[0] ?? this.transport.getSelf().id;
    }

    private getOrderedActivePeerIds(): string[] {
        return this.orderedAssignments
            .map((assignment) => assignment.peerId)
            .filter((peerId) => this.activePeerIds.has(peerId));
    }

    private getSortedPeerIds(peerIds: Set<string>): string[] {
        const orderedPeerIds = this.getOrderedActivePeerIds();
        return orderedPeerIds.filter((peerId) => peerIds.has(peerId));
    }

    private createSnapshot(): LanMatchSnapshotState {
        const batchPeerIdsByTick = Object.fromEntries(
            Array.from(this.turnBatchesByTick.entries())
                .sort(([left], [right]) => left - right)
                .map(([tick, tickBatches]) => [
                    tick,
                    Array.from(tickBatches.keys()).sort((left, right) => {
                        const orderedPeerIds = this.getOrderedActivePeerIds();
                        return orderedPeerIds.indexOf(left) - orderedPeerIds.indexOf(right);
                    }),
                ])
        );
        const orderedActivePeerIds = this.getOrderedActivePeerIds();
        return {
            gameId: this.descriptor.gameId,
            localPeerId: this.transport.getSelf().id,
            controlPeerId: this.getControlPeerId(),
            activePeerIds: orderedActivePeerIds,
            suspectedDropPeerIds: this.getSortedPeerIds(this.suspectedDropPeerIds),
            bufferedTicks: Array.from(this.turnBatchesByTick.keys()).sort((left, right) => left - right),
            batchPeerIdsByTick,
            pendingLocalTicks: Array.from(this.localTurnIdByTick.keys()).sort((left, right) => left - right),
            allPeersLoaded: orderedActivePeerIds.every((peerId) => (this.loadPercentByPeerId.get(peerId) ?? 0) >= 100),
            loadPercentByPeerId: Object.fromEntries(
                this.orderedAssignments.map((assignment) => [assignment.peerId, this.loadPercentByPeerId.get(assignment.peerId) ?? 0])
            ),
            transportMembers: this.lastSnapshot.members.map((member) => ({ ...member })),
        };
    }

    private dispatchSnapshot(): void {
        this.onSnapshotChange.dispatch(this, this.createSnapshot());
    }
}
