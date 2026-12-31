import { VirtualFile } from '@/data/vfs/VirtualFile';
import { MapDigest } from '@/engine/MapDigest';
import { GameOpts } from '@/game/gameopts/GameOpts';
import { hasUnsupportedLanAi, LAN_CUSTOM_AI_BLOCK_REASON } from '@/game/gameopts/LanAiPolicy';
import { LAN_CANONICAL_ORDER_HASH, assertCanonicalLanLaunch, assertCanonicalLanAssignments } from "@/game/gameopts/LanCanonicalHashPolicy";
import { NO_TEAM_ID, OBS_COUNTRY_ID, RANDOM_COLOR_ID, RANDOM_COUNTRY_ID, RANDOM_START_POS } from '@/game/gameopts/constants';
import { SlotInfo, SlotType as NetSlotType } from '@/network/gameopt/SlotInfo';
import { LanPeerIdentity } from '@/network/lan/LanQrPayload';
import { LanMeshAppMessage, LanMeshSession, LanMeshSnapshot } from '@/network/lan/LanMeshSession';
import { EventDispatcher } from '@/util/event';
import { base64StringToUint8Array, uint8ArrayToBase64String } from '@/util/string';

interface GameMode {
    id: number;
    mpDialogSettings: any;
}

interface GameModes {
    getById(id: number): GameMode;
}

interface MapDirectory {
    containsEntry(entryName: string): Promise<boolean>;
    writeFile(file: VirtualFile): Promise<void>;
}

interface MapList {
    addFromMapFile(file: VirtualFile): void;
}

interface MapFileLoader {
    load(mapName: string): Promise<any>;
}

export interface LanHumanAssignment {
    peerId: string;
    slotIndex: number;
    name: string;
}

export interface LanMapTransferPeerState {
    status: 'idle' | 'pending' | 'sending' | 'receiving' | 'complete' | 'error';
    receivedBytes?: number;
    totalBytes?: number;
    error?: string;
    updatedAt: number;
}

export interface LanRoomState {
    version: 1;
    /** A new selection gets a distinct token even when returning A→B→A. */
    mapSelectionId: string;
    hostPeerId: string;
    memberOrder: string[];
    humanAssignments: LanHumanAssignment[];
    gameOpts: GameOpts;
    slotsInfo: SlotInfo[];
    readyStateByPeerId: Record<string, boolean>;
    mapTransferStateByPeerId: Record<string, LanMapTransferPeerState>;
    /** Effective simulation content identity; peers with mismatches reject. */
    contentIdentity: string;
}

export interface LanLaunchDescriptor {
    kind: 'lan';
    roomId: string;
    gameId: string;
    timestamp: number;
    mapSelectionId: string;
    hostPeerId: string;
    localPeerId: string;
    localPlayerName: string;
    gameOpts: GameOpts;
    humanAssignments: LanHumanAssignment[];
    mapTransferStateByPeerId: Record<string, LanMapTransferPeerState>;
    contentIdentity: string;
    returnRoute: {
        screenType: number;
        params?: any;
    };
}

export interface LanRoomMemberSnapshot {
    peerId: string;
    name: string;
    isSelf: boolean;
    isHost: boolean;
    isConnected: boolean;
    slotIndex?: number;
    ready: boolean;
    mapTransfer: LanMapTransferPeerState;
}

export interface LanRoomSnapshot {
    self: LanPeerIdentity;
    mesh: LanMeshSnapshot;
    isRoomActive: boolean;
    isHost: boolean;
    hostPeerId?: string;
    roomState?: LanRoomState;
    members: LanRoomMemberSnapshot[];
    localMapFileReady: boolean;
    canInvite: boolean;
    canStart: boolean;
    startBlockedReason?: string;
    launchDescriptor?: LanLaunchDescriptor;
}

type LanRoomMessage =
    | {
        type: 'state-sync';
        state: LanRoomState;
    }
    | {
        type: 'slot-request';
        peerId: string;
        slotIndex: number;
        countryId: number;
        colorId: number;
        startPos: number;
        teamId: number;
    }
    | {
        type: 'ready';
        peerId: string;
        ready: boolean;
    }
    | {
        type: 'map-offer';
        peerId: string;
        mapSelectionId: string;
        filename: string;
        digest: string;
        sizeBytes: number;
        totalChunks: number;
    }
    | {
        type: 'map-chunk';
        peerId: string;
        mapSelectionId: string;
        digest: string;
        index: number;
        totalChunks: number;
        data: string;
    }
    | {
        type: 'map-complete';
        peerId: string;
        mapSelectionId: string;
        digest: string;
        ok: boolean;
        error?: string;
    }
    | {
        type: 'start-game';
        descriptor: LanLaunchDescriptor;
    }
    | {
        type: 'host-handover';
        hostPeerId: string;
    };

interface IncomingMapTransfer {
    mapSelectionId: string;
    finishing?: boolean;
    filename: string;
    digest: string;
    totalChunks: number;
    sizeBytes: number;
    chunks: string[];
}

const MAP_CHUNK_SIZE = 12 * 1024;

function cloneHumanPlayer(player: any) {
    return {
        name: player.name,
        countryId: player.countryId,
        colorId: player.colorId,
        startPos: player.startPos,
        teamId: player.teamId,
    };
}

function cloneAiPlayer(ai: any) {
    return ai
        ? {
            difficulty: ai.difficulty,
            ...(ai.customBotId!==undefined?{customBotId:ai.customBotId}:{}),
            countryId: ai.countryId,
            colorId: ai.colorId,
            startPos: ai.startPos,
            teamId: ai.teamId,
        }
        : undefined;
}

function cloneGameOpts(gameOpts: GameOpts): GameOpts {
    return {
        gameMode: gameOpts.gameMode,
        gameSpeed: gameOpts.gameSpeed,
        credits: gameOpts.credits,
        unitCount: gameOpts.unitCount,
        shortGame: gameOpts.shortGame,
        superWeapons: gameOpts.superWeapons,
        buildOffAlly: gameOpts.buildOffAlly,
        mcvRepacks: gameOpts.mcvRepacks,
        cratesAppear: gameOpts.cratesAppear,
        hostTeams: gameOpts.hostTeams,
        destroyableBridges: gameOpts.destroyableBridges,
        multiEngineer: gameOpts.multiEngineer,
        noDogEngiKills: gameOpts.noDogEngiKills,
        mapName: gameOpts.mapName,
        mapTitle: gameOpts.mapTitle,
        mapDigest: gameOpts.mapDigest,
        mapSizeBytes: gameOpts.mapSizeBytes,
        maxSlots: gameOpts.maxSlots,
        mapOfficial: gameOpts.mapOfficial,
        humanPlayers: gameOpts.humanPlayers.map(cloneHumanPlayer),
        aiPlayers: gameOpts.aiPlayers.map(cloneAiPlayer),
        unknown: gameOpts.unknown,
    };
}

function cloneSlotsInfo(slotsInfo: SlotInfo[]): SlotInfo[] {
    return slotsInfo.map((slot) => ({
        type: slot.type,
        name: slot.name,
        difficulty: slot.difficulty,
        ...(slot.type===NetSlotType.Ai&&slot.customBotId!==undefined?{customBotId:slot.customBotId}:{}),
    }));
}

function cloneMapTransferState(state: Record<string, LanMapTransferPeerState>): Record<string, LanMapTransferPeerState> {
    const cloned: Record<string, LanMapTransferPeerState> = {};
    Object.entries(state).forEach(([peerId, value]) => {
        cloned[peerId] = { ...value };
    });
    return cloned;
}

function cloneRoomState(state: LanRoomState): LanRoomState {
    return {
        version: 1,
        mapSelectionId: state.mapSelectionId,
        hostPeerId: state.hostPeerId,
        memberOrder: [...state.memberOrder],
        humanAssignments: state.humanAssignments.map((assignment) => ({ ...assignment })),
        gameOpts: cloneGameOpts(state.gameOpts),
        slotsInfo: cloneSlotsInfo(state.slotsInfo),
        readyStateByPeerId: { ...state.readyStateByPeerId },
        mapTransferStateByPeerId: cloneMapTransferState(state.mapTransferStateByPeerId),
        contentIdentity: state.contentIdentity,
    };
}

function createTransferState(status: LanMapTransferPeerState['status'], totalBytes?: number, receivedBytes?: number, error?: string): LanMapTransferPeerState {
    return {
        status,
        totalBytes,
        receivedBytes,
        error,
        updatedAt: Date.now(),
    };
}

function getTransferStatePriority(status: LanMapTransferPeerState['status']): number {
    switch (status) {
        case 'idle':
            return 0;
        case 'pending':
            return 1;
        case 'sending':
            return 1;
        case 'receiving':
            return 2;
        case 'error':
            return 3;
        case 'complete':
            return 4;
        default:
            return 0;
    }
}

function generateId(): string {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
        return crypto.randomUUID();
    }
    return `${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

function createDefaultHumanPlayer(name: string, mustAlly: boolean) {
    return {
        name,
        countryId: RANDOM_COUNTRY_ID,
        colorId: RANDOM_COLOR_ID,
        startPos: RANDOM_START_POS,
        teamId: mustAlly ? 0 : NO_TEAM_ID,
    };
}

export class LanRoomSession {
    private roomState?: LanRoomState;
    private currentMapFile?: VirtualFile;
    private verifiedMapSelection?: string;
    private localVerificationSelection?: string;
    private incomingTransfers = new Map<string, IncomingMapTransfer>();
    private lastMeshSnapshot: LanMeshSnapshot;
    private launchDescriptor?: LanLaunchDescriptor;
    private disposed = false;

    public readonly onSnapshotChange = new EventDispatcher<this, LanRoomSnapshot>();
    public readonly onLog = new EventDispatcher<this, { level: 'info' | 'warn' | 'error'; text: string; timestamp: number }>();
    public readonly onLaunch = new EventDispatcher<this, LanLaunchDescriptor>();

    constructor(
        private readonly meshSession: LanMeshSession,
        private gameModes: GameModes,
        private readonly mapFileLoader: MapFileLoader,
        private contentIdentity: string,
        private readonly mapDir?: MapDirectory,
        private readonly mapList?: MapList
    ) {
        this.lastMeshSnapshot = meshSession.getSnapshot();
        this.handleMeshSnapshot = this.handleMeshSnapshot.bind(this);
        this.handleAppMessage = this.handleAppMessage.bind(this);
        this.meshSession.onSnapshotChange.subscribe(this.handleMeshSnapshot);
        this.meshSession.onAppMessage.subscribe(this.handleAppMessage);
    }

    dispose(): void {
        if (this.disposed) {
            return;
        }
        this.disposed = true;
        this.meshSession.onSnapshotChange.unsubscribe(this.handleMeshSnapshot);
        this.meshSession.onAppMessage.unsubscribe(this.handleAppMessage);
    }

    /** Bind the effective rules identity before the player can create/join
     * a room. Never silently relabel an advertised or connected session. */
    bindPreparedContent(contentIdentity: string, gameModes: GameModes): boolean {
        if (this.disposed || !contentIdentity) throw new Error("LAN content is unavailable");
        if (this.roomState || this.meshSession.getSnapshot().isInRoom) {
            if (this.contentIdentity !== contentIdentity)
                throw new Error("LAN content changed; leave the room and join again");
            return false;
        }
        this.contentIdentity = contentIdentity;
        this.gameModes = gameModes;
        return true;
    }

    getSnapshot(): LanRoomSnapshot {
        return this.createSnapshot();
    }

    getResolvedMapFile(): VirtualFile | undefined {
        return this.roomState && this.verifiedMapSelection === this.roomState.mapSelectionId
            ? this.currentMapFile : undefined;
    }

    getResolvedCustomMapFile(): VirtualFile | undefined {
        return this.roomState && !this.roomState.gameOpts.mapOfficial ? this.getResolvedMapFile() : undefined;
    }

    private matchesMap(opts: GameOpts, file: VirtualFile | undefined): boolean {
        return !!file && file.filename === opts.mapName && file.getSize() === opts.mapSizeBytes &&
            MapDigest.compute(file) === opts.mapDigest;
    }

    private sameMap(left: GameOpts, right: GameOpts): boolean {
        return left.mapName === right.mapName && left.mapDigest === right.mapDigest &&
            left.mapSizeBytes === right.mapSizeBytes && left.mapOfficial === right.mapOfficial;
    }

    private clearSelectedMap(): void {
        this.currentMapFile = undefined;
        this.verifiedMapSelection = undefined;
        this.localVerificationSelection = undefined;
        this.incomingTransfers.clear();
        this.launchDescriptor = undefined;
    }

    private resolveHostMap(snapshot: {gameOpts: GameOpts; currentMapFile?: any}): void {
        if (!this.roomState || this.getResolvedMapFile() || !snapshot.currentMapFile) return;
        const file = VirtualFile.fromBytes(snapshot.currentMapFile.getBytes().slice(), snapshot.gameOpts.mapName);
        if (this.matchesMap(snapshot.gameOpts, file)) {
            this.currentMapFile = file;
            this.verifiedMapSelection = this.roomState.mapSelectionId;
            this.roomState.mapTransferStateByPeerId[this.meshSession.getSelf().id] =
                createTransferState("complete", file.getSize(), file.getSize());
        }
    }

    startHosting(snapshot: { gameOpts: GameOpts; slotsInfo: SlotInfo[]; currentMapFile?: any }): void {
        const meshSnapshot = this.meshSession.ensureLocalRoom();
        this.lastMeshSnapshot = meshSnapshot;
        const self = meshSnapshot.self;
        this.clearSelectedMap();
        const state: LanRoomState = {
            version: 1,
            mapSelectionId: generateId(),
            hostPeerId: self.id,
            memberOrder: [self.id],
            humanAssignments: [{ peerId: self.id, slotIndex: 0, name: self.name }],
            gameOpts: cloneGameOpts(snapshot.gameOpts),
            slotsInfo: cloneSlotsInfo(snapshot.slotsInfo),
            readyStateByPeerId: { [self.id]: false },
            mapTransferStateByPeerId: {
                [self.id]: createTransferState("pending", snapshot.gameOpts.mapSizeBytes, 0),
            },
            contentIdentity: this.contentIdentity,
        };
        this.roomState = state;
        this.resolveHostMap(snapshot);
        this.reconcileRoomStateWithMesh();
        this.broadcastStateSync();
        this.scheduleCustomMapTransfers();
        void this.ensureLocalMapIfNeeded();
        this.dispatchSnapshot();
    }

    applyHostPregameSnapshot(snapshot: { gameOpts: GameOpts; slotsInfo: SlotInfo[]; currentMapFile?: any }): void {
        if (!this.roomState || !this.isHost()) return;
        const changed = !this.sameMap(this.roomState.gameOpts, snapshot.gameOpts);
        this.roomState.gameOpts = cloneGameOpts(snapshot.gameOpts);
        this.roomState.slotsInfo = cloneSlotsInfo(snapshot.slotsInfo);
        if (changed) {
            this.clearSelectedMap();
            this.roomState.mapSelectionId = generateId();
            this.roomState.mapTransferStateByPeerId = {};
            this.roomState.readyStateByPeerId = {};
        }
        this.resolveHostMap(snapshot);
        this.reconcileRoomStateWithMesh();
        this.broadcastStateSync();
        this.scheduleCustomMapTransfers();
        void this.ensureLocalMapIfNeeded();
        this.dispatchSnapshot();
    }

    async setReady(ready: boolean): Promise<void> {
        const self = this.meshSession.getSelf();
        if (!this.roomState) {
            return;
        }
        if (this.isHost()) {
            this.roomState.readyStateByPeerId[self.id] = ready;
            this.broadcastStateSync();
            this.dispatchSnapshot();
            return;
        }
        this.meshSession.sendAppMessage(this.roomState.hostPeerId, {
            type: 'ready',
            peerId: self.id,
            ready,
        } satisfies LanRoomMessage);
    }

    async requestSlotConfig(slotIndex: number, config: { countryId: number; colorId: number; startPos: number; teamId: number }): Promise<void> {
        if (!this.roomState || this.isHost()) {
            return;
        }
        const self = this.meshSession.getSelf();
        this.meshSession.sendAppMessage(this.roomState.hostPeerId, {
            type: 'slot-request',
            peerId: self.id,
            slotIndex,
            ...config,
        } satisfies LanRoomMessage);
    }

    leaveRoom(): void {
        if (this.roomState && this.isHost()) {
            const nextHostPeerId = this.findNextHostPeerId(this.roomState.hostPeerId);
            if (nextHostPeerId) {
                this.meshSession.broadcastAppMessage({
                    type: 'host-handover',
                    hostPeerId: nextHostPeerId,
                } satisfies LanRoomMessage);
            }
        }
        this.roomState = undefined;
        this.clearSelectedMap();
        this.dispatchSnapshot();
    }

    startGame(returnRoute: { screenType: number; params?: any }): LanLaunchDescriptor {
        if (!this.roomState || !this.isHost()) {
            throw new Error('Only the host can start the game.');
        }
        if (hasUnsupportedLanAi(this.roomState.gameOpts,this.roomState.slotsInfo)) {
            throw new Error(LAN_CUSTOM_AI_BLOCK_REASON);
        }
        if (!this.canStart()) {
            throw new Error('The room is not ready to start the game yet.');
        }
        const self = this.meshSession.getSelf();
        const timestamp = Date.now();
        const gameOpts: GameOpts = {...cloneGameOpts(this.roomState.gameOpts),
            lanCanonicalOrderHash: LAN_CANONICAL_ORDER_HASH, lanSeedMillis: timestamp};
        assertCanonicalLanLaunch(gameOpts, timestamp);
        assertCanonicalLanAssignments(gameOpts,this.roomState.humanAssignments,self.id,self.name);
        const descriptor: LanLaunchDescriptor = {
            kind: 'lan',
            roomId: this.lastMeshSnapshot.roomId ?? '',
            gameId: generateId(),
            timestamp,
            mapSelectionId: this.roomState.mapSelectionId,
            hostPeerId: this.roomState.hostPeerId,
            localPeerId: self.id,
            localPlayerName: self.name,
            gameOpts,
            humanAssignments: this.roomState.humanAssignments.map((assignment) => ({ ...assignment })),
            mapTransferStateByPeerId: cloneMapTransferState(this.roomState.mapTransferStateByPeerId),
            contentIdentity: this.contentIdentity,
            returnRoute,
        };
        this.launchDescriptor = descriptor;
        this.meshSession.broadcastAppMessage({
            type: 'start-game',
            descriptor,
        } satisfies LanRoomMessage);
        this.onLaunch.dispatch(this, descriptor);
        this.dispatchSnapshot();
        return descriptor;
    }

    private handleMeshSnapshot(snapshot: LanMeshSnapshot): void {
        const previous = this.lastMeshSnapshot;
        this.lastMeshSnapshot = snapshot;
        if (!snapshot.isInRoom) {
            this.roomState = undefined;
            this.clearSelectedMap();
            this.dispatchSnapshot();
            return;
        }
        if (!this.roomState) {
            this.dispatchSnapshot();
            return;
        }

        const previousHostPeerId = this.roomState.hostPeerId;
        if (this.isHost()) {
            for (const member of snapshot.members.filter(m => !m.isSelf)) {
                if (previous.members.find(m => m.id === member.id)?.status !== member.status) {
                    this.roomState.mapTransferStateByPeerId[member.id] =
                        createTransferState("pending", this.roomState.gameOpts.mapSizeBytes, 0);
                    this.roomState.readyStateByPeerId[member.id] = false;
                }
            }
        }
        this.reconcileRoomStateWithMesh();

        if (previousHostPeerId !== this.roomState.hostPeerId && this.isHost()) {
            this.log('info', 'Host role has been transferred to this client.');
            this.broadcastStateSync();
            this.scheduleCustomMapTransfers();
        }

        if (this.isHost()) {
            this.broadcastStateSync();
            this.scheduleCustomMapTransfers();
            void this.ensureLocalMapIfNeeded();
        }
        this.dispatchSnapshot();
    }

    private handleAppMessage(entry: LanMeshAppMessage, _sender: LanMeshSession): void {
        const payload = entry.payload;
        if (!payload || typeof payload !== 'object') {
            return;
        }
        const message = payload as LanRoomMessage;
        switch (message.type) {
            case 'state-sync':
                this.handleStateSync(entry.from, message);
                return;
            case 'slot-request':
                this.handleSlotRequest(entry.from, message);
                return;
            case 'ready':
                this.handleReady(entry.from, message);
                return;
            case 'map-offer':
                this.handleMapOffer(entry.from, message);
                return;
            case 'map-chunk':
                void this.handleMapChunk(entry.from, message);
                return;
            case 'map-complete':
                this.handleMapComplete(entry.from, message);
                return;
            case 'start-game':
                this.handleStartGame(entry.from, message);
                return;
            case 'host-handover':
                this.handleHostHandover(entry.from, message);
                return;
            default:
                return;
        }
    }

    private handleStateSync(from: LanPeerIdentity, message: Extract<LanRoomMessage, { type: 'state-sync' }>): void {
        if (this.isHost() && from.id !== this.roomState?.hostPeerId) {
            return;
        }
        // Reject a room whose effective simulation content differs.  Peers
        // with different mods/INIs must never start a lockstep match.
        if (message.state.contentIdentity !== this.contentIdentity) {
            this.log('error', `Content identity mismatch with host: local=${this.contentIdentity}, remote=${message.state.contentIdentity}`);
            return;
        }
        if (!message.state.mapSelectionId || typeof message.state.mapSelectionId !== "string") {
            this.log("error", "Incompatible LAN map-sync protocol; update both clients.");
            return;
        }
        if (from.id !== message.state.hostPeerId) return;
        const selfPeerId = this.meshSession.getSelf().id;
        const sameSelection = this.roomState?.mapSelectionId === message.state.mapSelectionId;
        if (sameSelection && !this.sameMap(this.roomState!.gameOpts, message.state.gameOpts)) {
            this.log("error", "LAN host changed map bytes without a new map selection.");
            return;
        }
        const previousLocalTransferState = sameSelection
            ? this.roomState?.mapTransferStateByPeerId[selfPeerId] : undefined;
        const hostTransferState = message.state.mapTransferStateByPeerId[selfPeerId];
        if (!sameSelection) this.clearSelectedMap();
        this.roomState = cloneRoomState(message.state);
        this.reconcileRoomStateWithMesh();
        if (!this.isHost() && previousLocalTransferState) {
            const nextRemoteTransferState = this.roomState.mapTransferStateByPeerId[selfPeerId];
            if (!nextRemoteTransferState ||
                getTransferStatePriority(previousLocalTransferState.status) > getTransferStatePriority(nextRemoteTransferState.status) ||
                (previousLocalTransferState.status === nextRemoteTransferState.status &&
                    previousLocalTransferState.updatedAt > nextRemoteTransferState.updatedAt)) {
                this.roomState.mapTransferStateByPeerId[selfPeerId] = { ...previousLocalTransferState };
            }
        }
        // Never display or acknowledge a host's claimed completion without
        // this client's own matching bytes for the current selection.
        if (!this.isHost() && !this.getResolvedMapFile() &&
            this.roomState.mapTransferStateByPeerId[selfPeerId]?.status === "complete") {
            this.roomState.mapTransferStateByPeerId[selfPeerId] = createTransferState("pending", this.roomState.gameOpts.mapSizeBytes, 0);
        }
        if (!this.isHost() && this.getResolvedMapFile() && hostTransferState?.status === "pending") {
            // A reconnected peer may already hold the verified bytes, but its
            // host must receive a fresh acknowledgement for the connection.
            this.reportLocalMapReady(true);
        } else {
            void this.ensureLocalMapIfNeeded();
        }
        this.dispatchSnapshot();
    }

    private handleSlotRequest(from: LanPeerIdentity, message: Extract<LanRoomMessage, { type: 'slot-request' }>): void {
        if (!this.roomState || !this.isHost() || message.peerId !== from.id) {
            return;
        }
        const assignment = this.roomState.humanAssignments.find((candidate) => candidate.peerId === from.id);
        if (!assignment || assignment.slotIndex !== message.slotIndex) {
            return;
        }
        const slotInfo = this.roomState.slotsInfo[assignment.slotIndex];
        if (!slotInfo || slotInfo.type !== NetSlotType.Player) {
            return;
        }
        const human = this.roomState.gameOpts.humanPlayers.find((player) => player.name === assignment.name);
        if (!human) {
            return;
        }
        human.countryId = message.countryId;
        human.colorId = message.colorId;
        human.startPos = message.startPos;
        human.teamId = message.teamId;
        this.broadcastStateSync();
        this.dispatchSnapshot();
    }

    private handleReady(from: LanPeerIdentity, message: Extract<LanRoomMessage, { type: 'ready' }>): void {
        if (!this.roomState || !this.isHost() || message.peerId !== from.id) {
            return;
        }
        this.roomState.readyStateByPeerId[from.id] = message.ready;
        this.broadcastStateSync();
        this.dispatchSnapshot();
    }

    private acceptsMapMessage(from: LanPeerIdentity, message: {peerId: string; mapSelectionId: string; digest: string}): boolean {
        return !this.isHost() && !!this.roomState &&
            from.id === this.roomState.hostPeerId && message.peerId === this.meshSession.getSelf().id &&
            message.mapSelectionId === this.roomState.mapSelectionId && message.digest === this.roomState.gameOpts.mapDigest;
    }

    private handleMapOffer(from: LanPeerIdentity, message: Extract<LanRoomMessage, { type: 'map-offer' }>): void {
        if (!this.acceptsMapMessage(from, message) || this.roomState!.gameOpts.mapOfficial) return;
        if (this.getResolvedMapFile()) {
            this.reportLocalMapReady(true);
            return;
        }
        const opts = this.roomState!.gameOpts;
        if (message.filename !== opts.mapName || message.sizeBytes !== opts.mapSizeBytes ||
            message.sizeBytes <= 0 || message.totalChunks !== Math.ceil(4 * Math.ceil(message.sizeBytes / 3) / MAP_CHUNK_SIZE) ||
            !Number.isSafeInteger(message.totalChunks)) return;
        this.incomingTransfers.set(from.id, {
            mapSelectionId: message.mapSelectionId, filename: message.filename, digest: message.digest,
            totalChunks: message.totalChunks, sizeBytes: message.sizeBytes, chunks: new Array(message.totalChunks),
        });
        this.updateLocalMapTransferState("receiving", message.sizeBytes, 0);
        this.dispatchSnapshot();
    }

    private async handleMapChunk(from: LanPeerIdentity, message: Extract<LanRoomMessage, { type: 'map-chunk' }>): Promise<void> {
        if (!this.acceptsMapMessage(from, message)) return;
        const transfer = this.incomingTransfers.get(from.id);
        if (!transfer || transfer.finishing || transfer.mapSelectionId !== message.mapSelectionId ||
            transfer.digest !== message.digest || message.totalChunks !== transfer.totalChunks ||
            !Number.isInteger(message.index) || message.index < 0 || message.index >= transfer.totalChunks ||
            typeof message.data !== "string" || !message.data.length || message.data.length > MAP_CHUNK_SIZE) return;
        transfer.chunks[message.index] = message.data;
        const receivedCount = transfer.chunks.filter(Boolean).length;
        this.updateLocalMapTransferState("receiving", transfer.sizeBytes,
            Math.min(transfer.sizeBytes, Math.floor(receivedCount * MAP_CHUNK_SIZE * 3 / 4)));
        this.dispatchSnapshot();
        if (receivedCount !== transfer.totalChunks) return;
        transfer.finishing = true;
        const isCurrent = () => this.acceptsMapMessage(from, message) && this.incomingTransfers.get(from.id) === transfer;
        try {
            const file = VirtualFile.fromBytes(base64StringToUint8Array(transfer.chunks.join("")), transfer.filename);
            if (!this.matchesMap(this.roomState!.gameOpts, file)) throw new Error("Received custom map digest or size does not match.");
            await this.persistCustomMap(file);
            if (!isCurrent()) return;
            this.currentMapFile = file;
            this.verifiedMapSelection = transfer.mapSelectionId;
            this.incomingTransfers.delete(from.id);
            this.reportLocalMapReady(true);
        } catch (error) {
            if (!isCurrent()) return;
            this.incomingTransfers.delete(from.id);
            this.reportLocalMapReady(false, (error as Error).message);
        }
    }

    private handleMapComplete(from: LanPeerIdentity, message: Extract<LanRoomMessage, { type: 'map-complete' }>): void {
        if (!this.roomState || !this.isHost() || message.peerId !== from.id ||
            !this.lastMeshSnapshot.members.some(member => member.id === from.id && !member.isSelf && member.status === "connected")) return;
        if (!message.mapSelectionId) {
            this.roomState.mapTransferStateByPeerId[from.id] = createTransferState("error",
                this.roomState.gameOpts.mapSizeBytes, undefined, "Incompatible LAN map-sync protocol; update both clients.");
        } else {
            if (message.mapSelectionId !== this.roomState.mapSelectionId || message.digest !== this.roomState.gameOpts.mapDigest) return;
            this.roomState.mapTransferStateByPeerId[from.id] = message.ok
                ? createTransferState("complete", this.roomState.gameOpts.mapSizeBytes, this.roomState.gameOpts.mapSizeBytes)
                : createTransferState("error", this.roomState.gameOpts.mapSizeBytes, undefined, message.error);
        }
        this.broadcastStateSync();
        this.dispatchSnapshot();
    }

    private handleStartGame(from: LanPeerIdentity, message: Extract<LanRoomMessage, { type: 'start-game' }>): void {
        const advertised = message.descriptor;
        if (advertised.contentIdentity !== this.contentIdentity) {
            this.log("error", `Rejecting LAN launch with mismatched content identity: local=${this.contentIdentity}, remote=${advertised.contentIdentity}`);
            return;
        }
        const state = this.roomState, self = this.meshSession.getSelf();
        if (hasUnsupportedLanAi(advertised.gameOpts) || (state && hasUnsupportedLanAi(state.gameOpts,state.slotsInfo))) {
            this.log("error", LAN_CUSTOM_AI_BLOCK_REASON);
            return;
        }
        try {
            assertCanonicalLanLaunch(advertised.gameOpts, advertised.timestamp);
            assertCanonicalLanAssignments(advertised.gameOpts,advertised.humanAssignments,self.id,self.name);
        }
        catch (error) {
            this.log("error", "Rejected LAN launch: invalid canonical hash policy or exact host seed.");
            return;
        }
        const assignment = advertised.humanAssignments.find(member => member.peerId === self.id);
        if (!state || from.id !== state.hostPeerId || advertised.hostPeerId !== state.hostPeerId ||
            advertised.roomId !== this.lastMeshSnapshot.roomId || advertised.mapSelectionId !== state.mapSelectionId ||
            !this.sameMap(advertised.gameOpts, state.gameOpts) || !assignment ||
            advertised.humanAssignments.length !== state.humanAssignments.length ||
            advertised.humanAssignments.some(row => !state.humanAssignments.some(saved =>
                saved.peerId === row.peerId && saved.slotIndex === row.slotIndex && saved.name === row.name)) ||
            !this.matchesMap(advertised.gameOpts, this.getResolvedMapFile())) {
            this.log("error", "Rejected LAN launch: host or verified selected map does not match this room.");
            return;
        }
        if (this.launchDescriptor?.gameId === advertised.gameId) return;
        const descriptor = {...advertised, localPeerId: self.id, localPlayerName: assignment.name};
        this.launchDescriptor = descriptor;
        this.onLaunch.dispatch(this, descriptor);
        this.dispatchSnapshot();
    }

    private handleHostHandover(from: LanPeerIdentity, message: Extract<LanRoomMessage, { type: 'host-handover' }>): void {
        if (!this.roomState || from.id !== this.roomState.hostPeerId ||
            !this.lastMeshSnapshot.members.some(member => member.id === message.hostPeerId)) {
            return;
        }
        this.roomState.hostPeerId = message.hostPeerId;
        this.reconcileRoomStateWithMesh();
        if (this.isHost()) {
            this.broadcastStateSync();
            this.scheduleCustomMapTransfers();
        }
        this.dispatchSnapshot();
    }

    private reconcileRoomStateWithMesh(): void {
        if (!this.roomState) {
            return;
        }
        const activeMembers = this.lastMeshSnapshot.members.map((member) => ({
            id: member.id,
            name: member.name,
        }));
        const activeIds = new Set(activeMembers.map((member) => member.id));

        this.roomState.memberOrder = this.roomState.memberOrder.filter((peerId) => activeIds.has(peerId));
        activeMembers.forEach((member) => {
            if (!this.roomState!.memberOrder.includes(member.id)) {
                this.roomState!.memberOrder.push(member.id);
            }
        });

        if (!activeIds.has(this.roomState.hostPeerId)) {
            const nextHostPeerId = this.findNextHostPeerId(this.roomState.hostPeerId);
            if (nextHostPeerId) {
                this.roomState.hostPeerId = nextHostPeerId;
            }
        }

        const readyStateByPeerId: Record<string, boolean> = {};
        const mapTransferStateByPeerId: Record<string, LanMapTransferPeerState> = {};
        activeMembers.forEach((member) => {
            readyStateByPeerId[member.id] = this.roomState!.readyStateByPeerId[member.id] ?? false;
            mapTransferStateByPeerId[member.id] = this.roomState!.mapTransferStateByPeerId[member.id] ??
                (member.id === this.meshSession.getSelf().id && this.getResolvedMapFile()
                    ? createTransferState("complete", this.roomState!.gameOpts.mapSizeBytes, this.roomState!.gameOpts.mapSizeBytes)
                    : createTransferState("pending", this.roomState!.gameOpts.mapSizeBytes, 0));
        });
        this.roomState.readyStateByPeerId = readyStateByPeerId;
        this.roomState.mapTransferStateByPeerId = mapTransferStateByPeerId;
        this.syncHumanAssignments(activeMembers);
    }

    private syncHumanAssignments(activeMembers: Array<{ id: string; name: string }>): void {
        if (!this.roomState) {
            return;
        }
        const state = this.roomState;
        const activeMemberMap = new Map(activeMembers.map((member) => [member.id, member]));
        const activePeerIds = new Set(activeMembers.map((member) => member.id));
        const previousAssignments = state.humanAssignments;
        const departedHumanSlots = new Set(previousAssignments
            .filter((assignment) => !activePeerIds.has(assignment.peerId))
            .map((assignment) => assignment.slotIndex));
        const previousHumanByPeerId = new Map<string, any>();
        previousAssignments.forEach((assignment) => {
            const existingHuman = state.gameOpts.humanPlayers.find((player) => player.name === assignment.name);
            if (existingHuman) {
                previousHumanByPeerId.set(assignment.peerId, cloneHumanPlayer(existingHuman));
            }
        });

        const nextAssignments: LanHumanAssignment[] = [];
        const takenSlots = new Set<number>();
        const visibleSlots = this.computeVisibleSlots(state);

        state.memberOrder.forEach((peerId) => {
            const member = activeMemberMap.get(peerId);
            if (!member) {
                return;
            }
            const previousAssignment = previousAssignments.find((candidate) => candidate.peerId === peerId);
            let slotIndex = previousAssignment?.slotIndex;
            if (slotIndex === undefined || slotIndex < 0 || slotIndex >= visibleSlots || takenSlots.has(slotIndex)) {
                slotIndex = this.findNextAssignableSlot(state, takenSlots, visibleSlots, departedHumanSlots);
            }
            if (slotIndex === undefined) {
                return;
            }
            takenSlots.add(slotIndex);
            nextAssignments.push({
                peerId,
                slotIndex,
                name: member.name,
            });
        });

        const nextHumans = nextAssignments
            .slice()
            .sort((left, right) => left.slotIndex - right.slotIndex)
            .map((assignment) => previousHumanByPeerId.get(assignment.peerId) ?? createDefaultHumanPlayer(assignment.name, this.gameModes.getById(state.gameOpts.gameMode).mpDialogSettings.mustAlly))
            .map((player: any, index) => ({
                ...player,
                name: nextAssignments.slice().sort((left, right) => left.slotIndex - right.slotIndex)[index].name,
            }));

        const nextSlotsInfo = cloneSlotsInfo(state.slotsInfo);
        const nextAiPlayers = state.gameOpts.aiPlayers.map(cloneAiPlayer);
        for (let slotIndex = 0; slotIndex < nextSlotsInfo.length; slotIndex += 1) {
            if (slotIndex >= visibleSlots) {
                nextSlotsInfo[slotIndex] = { type: NetSlotType.Closed };
                nextAiPlayers[slotIndex] = undefined;
                continue;
            }
            const assignment = nextAssignments.find((candidate) => candidate.slotIndex === slotIndex);
            if (assignment) {
                nextSlotsInfo[slotIndex] = {
                    type: NetSlotType.Player,
                    name: assignment.name,
                };
                nextAiPlayers[slotIndex] = undefined;
                continue;
            }
            if (nextSlotsInfo[slotIndex].type === NetSlotType.Player) {
                nextSlotsInfo[slotIndex] = { type: NetSlotType.Open };
                nextAiPlayers[slotIndex] = undefined;
                continue;
            }
            if (nextSlotsInfo[slotIndex].type !== NetSlotType.Ai) {
                nextAiPlayers[slotIndex] = undefined;
            }
        }

        state.humanAssignments = nextAssignments;
        state.gameOpts.humanPlayers = nextHumans;
        state.gameOpts.aiPlayers = nextAiPlayers;
        state.slotsInfo = nextSlotsInfo;
    }

    private computeVisibleSlots(state: LanRoomState): number {
        const observerActive = state.gameOpts.humanPlayers[0]?.countryId === OBS_COUNTRY_ID;
        return observerActive ? state.gameOpts.maxSlots + 1 : state.gameOpts.maxSlots;
    }

    private findNextAssignableSlot(state: LanRoomState, takenSlots: Set<number>, visibleSlots: number, departedHumanSlots: Set<number>): number | undefined {
        for (let slotIndex = 0; slotIndex < visibleSlots; slotIndex += 1) {
            if (takenSlots.has(slotIndex)) {
                continue;
            }
            if (state.slotsInfo[slotIndex]?.type === NetSlotType.Open) {
                return slotIndex;
            }
        }
        for (let slotIndex = 0; slotIndex < visibleSlots; slotIndex += 1) {
            if (takenSlots.has(slotIndex)) {
                continue;
            }
            if (departedHumanSlots.has(slotIndex)) {
                return slotIndex;
            }
        }
        for (let slotIndex = 0; slotIndex < visibleSlots; slotIndex += 1) {
            if (takenSlots.has(slotIndex)) {
                continue;
            }
            if (state.slotsInfo[slotIndex]?.type === NetSlotType.Ai) {
                return slotIndex;
            }
        }
        for (let slotIndex = 0; slotIndex < visibleSlots; slotIndex += 1) {
            if (!takenSlots.has(slotIndex) && state.slotsInfo[slotIndex]?.type === NetSlotType.Closed) {
                return slotIndex;
            }
        }
        return undefined;
    }

    private findNextHostPeerId(currentHostPeerId: string): string | undefined {
        if (!this.roomState) {
            return undefined;
        }
        return this.roomState.memberOrder.find((peerId) => peerId !== currentHostPeerId && this.lastMeshSnapshot.members.some((member) => member.id === peerId));
    }

    private broadcastStateSync(): void {
        if (!this.roomState) {
            return;
        }
        this.meshSession.broadcastAppMessage({
            type: 'state-sync',
            state: cloneRoomState(this.roomState),
        } satisfies LanRoomMessage);
    }

    private scheduleCustomMapTransfers(): void {
        if (!this.roomState || !this.isHost() || !this.getResolvedCustomMapFile()) return;
        this.lastMeshSnapshot.members.filter(member => !member.isSelf && member.status === "connected").forEach(member => {
            const transferState = this.roomState!.mapTransferStateByPeerId[member.id];
            if (transferState?.status === "complete" || transferState?.status === "sending" || transferState?.status === "error") return;
            void this.sendMapToPeer(member.id);
        });
    }

    private async sendMapToPeer(peerId: string): Promise<void> {
        const state = this.roomState, file = this.getResolvedCustomMapFile();
        if (!state || !file || !this.isHost()) return;
        const { mapSelectionId } = state, opts = state.gameOpts, base64 = uint8ArrayToBase64String(file.getBytes());
        const isCurrent = () => this.roomState === state && state.mapSelectionId === mapSelectionId && this.isHost() &&
            this.lastMeshSnapshot.members.some(member => member.id === peerId && member.status === "connected");
        const chunks = Math.ceil(base64.length / MAP_CHUNK_SIZE);
        state.mapTransferStateByPeerId[peerId] = createTransferState("sending", opts.mapSizeBytes, 0);
        this.broadcastStateSync();
        this.meshSession.sendAppMessage(peerId, {
            type: "map-offer", peerId, mapSelectionId, filename: opts.mapName, digest: opts.mapDigest,
            sizeBytes: opts.mapSizeBytes, totalChunks: chunks,
        } satisfies LanRoomMessage);
        for (let index = 0; index < chunks; index++) {
            if (!isCurrent() || state.mapTransferStateByPeerId[peerId]?.status !== "sending") return;
            this.meshSession.sendAppMessage(peerId, {
                type: "map-chunk", peerId, mapSelectionId, digest: opts.mapDigest,
                index, totalChunks: chunks, data: base64.slice(index * MAP_CHUNK_SIZE, (index + 1) * MAP_CHUNK_SIZE),
            } satisfies LanRoomMessage);
            if (!isCurrent() || state.mapTransferStateByPeerId[peerId]?.status !== "sending") return;
            state.mapTransferStateByPeerId[peerId] = createTransferState("sending", opts.mapSizeBytes,
                Math.min(opts.mapSizeBytes, Math.floor((index + 1) / chunks * opts.mapSizeBytes)));
            this.broadcastStateSync();
            await Promise.resolve();
        }
    }

    private async ensureLocalMapIfNeeded(): Promise<void> {
        const state = this.roomState;
        if (!state || this.getResolvedMapFile()) return;
        const { mapSelectionId, hostPeerId } = state, opts = state.gameOpts;
        const verification = `${mapSelectionId}:${hostPeerId}`;
        if (this.localVerificationSelection === verification) return;
        this.localVerificationSelection = verification;
        const isCurrent = () => this.roomState?.mapSelectionId === mapSelectionId &&
            this.roomState.hostPeerId === hostPeerId && this.sameMap(this.roomState.gameOpts, opts);
        try {
            const localFile = await this.mapFileLoader.load(opts.mapName);
            if (!isCurrent()) return;
            const file = VirtualFile.fromBytes(localFile.getBytes().slice(), opts.mapName);
            if (!this.matchesMap(opts, file)) throw new Error("Local map bytes do not match the selected map.");
            this.currentMapFile = file;
            this.verifiedMapSelection = mapSelectionId;
            this.incomingTransfers.clear();
            this.reportLocalMapReady(true);
        } catch (error) {
            // Custom guests can receive the exact bytes from the host. Official
            // maps must exist locally and match, and are never transferred.
            if (!isCurrent() || (!opts.mapOfficial && !this.isHost())) return;
            this.reportLocalMapReady(false, (error as Error).message);
        }
    }

    private reportLocalMapReady(ok: boolean, error?: string): void {
        const state = this.roomState;
        if (!state) return;
        this.updateLocalMapTransferState(ok ? "complete" : "error", state.gameOpts.mapSizeBytes,
            ok ? state.gameOpts.mapSizeBytes : undefined, error);
        if (this.isHost()) {
            this.broadcastStateSync();
            this.scheduleCustomMapTransfers();
        } else {
            this.meshSession.sendAppMessage(state.hostPeerId, {
                type: "map-complete", peerId: this.meshSession.getSelf().id, mapSelectionId: state.mapSelectionId,
                digest: state.gameOpts.mapDigest, ok, error,
            } satisfies LanRoomMessage);
        }
        this.dispatchSnapshot();
    }

    private updateLocalMapTransferState(status: LanMapTransferPeerState['status'], totalBytes?: number, receivedBytes?: number, error?: string): void {
        if (!this.roomState) {
            return;
        }
        const selfPeerId = this.meshSession.getSelf().id;
        this.roomState.mapTransferStateByPeerId[selfPeerId] = createTransferState(status, totalBytes, receivedBytes, error);
        if (!this.isHost()) {
            this.dispatchSnapshot();
        }
    }

    private async persistCustomMap(file: VirtualFile): Promise<void> {
        if (!this.mapDir) {
            return;
        }
        if (!(await this.mapDir.containsEntry(file.filename))) {
            await this.mapDir.writeFile(file);
            this.mapList?.addFromMapFile(file);
        }
    }

    private isHost(): boolean {
        return this.roomState?.hostPeerId === this.meshSession.getSelf().id;
    }

    private canStart(): boolean {
        if (!this.roomState || !this.isHost() || hasUnsupportedLanAi(this.roomState.gameOpts,this.roomState.slotsInfo)) {
            return false;
        }
        if (this.roomState.humanAssignments.length < 2) {
            return false;
        }
        if (this.roomState.humanAssignments.length !== this.lastMeshSnapshot.members.length) {
            return false;
        }
        const connectedMembers = this.lastMeshSnapshot.members.filter((member) => member.isSelf || member.status === 'connected');
        if (connectedMembers.length !== this.lastMeshSnapshot.members.length) {
            return false;
        }
        return !!this.getResolvedMapFile() && !this.launchDescriptor &&
            this.lastMeshSnapshot.members.every(member => this.roomState!.mapTransferStateByPeerId[member.id]?.status === "complete");
    }

    private canInvite(): boolean {
        if (!this.roomState || !this.lastMeshSnapshot.isInRoom) {
            return false;
        }
        const visibleSlots = this.computeVisibleSlots(this.roomState);
        const occupiedSlots = new Set(this.roomState.humanAssignments.map((assignment) => assignment.slotIndex));
        for (let slotIndex = 0; slotIndex < visibleSlots; slotIndex += 1) {
            if (occupiedSlots.has(slotIndex)) {
                continue;
            }
            const slotType = this.roomState.slotsInfo[slotIndex]?.type;
            if (slotType === NetSlotType.Open || slotType === NetSlotType.OpenObserver) {
                return true;
            }
        }
        return false;
    }

    private createSnapshot(): LanRoomSnapshot {
        const roomState = this.roomState ? cloneRoomState(this.roomState) : undefined;
        const hostPeerId = roomState?.hostPeerId;
        const members = this.lastMeshSnapshot.members.map((member) => {
            const assignment = roomState?.humanAssignments.find((candidate) => candidate.peerId === member.id);
            return {
                peerId: member.id,
                name: member.name,
                isSelf: member.isSelf,
                isHost: hostPeerId === member.id,
                isConnected: member.isSelf || member.status === 'connected',
                slotIndex: assignment?.slotIndex,
                ready: roomState?.readyStateByPeerId[member.id] ?? false,
                mapTransfer: roomState?.mapTransferStateByPeerId[member.id] ?? createTransferState('idle'),
            };
        });

        return {
            self: this.meshSession.getSelf(),
            mesh: this.lastMeshSnapshot,
            isRoomActive: Boolean(roomState),
            isHost: Boolean(hostPeerId && hostPeerId === this.meshSession.getSelf().id),
            hostPeerId,
            roomState,
            members,
            localMapFileReady: Boolean(this.getResolvedMapFile()),
            canInvite: this.canInvite(),
            canStart: this.canStart(),
            ...(roomState && hasUnsupportedLanAi(roomState.gameOpts,roomState.slotsInfo)
                ?{startBlockedReason:LAN_CUSTOM_AI_BLOCK_REASON}:{}),
            launchDescriptor: this.launchDescriptor,
        };
    }

    private dispatchSnapshot(): void {
        this.onSnapshotChange.dispatch(this, this.createSnapshot());
    }

    private log(level: 'info' | 'warn' | 'error', text: string): void {
        this.onLog.dispatch(this, {
            level,
            text,
            timestamp: Date.now(),
        });
    }
}
