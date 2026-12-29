import { GameStatus } from '@/game/Game';
import { assertCanonicalLanLaunch, canonicalLanReplaySeed, hasLanCanonicalHashMarker } from '@/game/gameopts/LanCanonicalHashPolicy';
import { ActionType } from '@/game/action/ActionType';
import { Replay, ReplayEventType } from './Replay';

export class ReplayRecorder {
    private checkpointInterval = 300; // ~20 seconds at 15 ticks/sec

    private readonly canonicalLan: boolean;

    constructor(
        private readonly game: any,
        private readonly replay: Replay,
    ) {
        this.canonicalLan = hasLanCanonicalHashMarker(game.gameOpts) || hasLanCanonicalHashMarker(replay.gameOpts);
        if (this.canonicalLan) {
            const seed = canonicalLanReplaySeed(replay.gameOpts,replay.gameTimestamp,replay.worldState,replay.extensionState);
            assertCanonicalLanLaunch(game.gameOpts,seed);
            if (game.startTimestamp !== seed)
                throw new Error("Canonical LAN replay recorder launch seed mismatch");
        }
    }

    recordActions(tick: number, actions: any[]): void {
        for (const action of actions) {
            let serialized: Uint8Array | undefined;
            try {
                serialized = action.serialize?.();
            }
            catch (error) {
                console.warn('[ReplayRecorder] Failed to serialize action for replay recording', {
                    tick,
                    actionType: action?.actionType,
                    action,
                    error,
                });
                continue;
            }
            // A zero-length operand is meaningful for clear-selection, observe, resign and drop.
            // Only an explicit no-op (or absent serialization) is non-recordable.
            if (!serialized || action.actionType === ActionType.NoAction) {
                continue;
            }
            this.replay.actionRecords.push({
                tick,
                playerId: this.resolvePlayerObjectId(action.player),
                actionType: action.actionType,
                data: serialized,
            });
        }
    }

    /** ReplayTurnManager verifies immediately before applying commands for this tick. */
    recordPreTurn(tick: number): void {
        if ((tick > 0 || this.canonicalLan && tick === 0) && tick % this.checkpointInterval === 0 &&
            (this.replay.hashCheckpoints.length === 0 ||
             this.replay.hashCheckpoints[this.replay.hashCheckpoints.length - 1].tick !== tick)) {
            this.replay.hashCheckpoints.push({
                tick,
                hash: this.game.getHash(),
            });
        }
    }

    /** The end event runs before Game.update increments currentTick. Record
     * only the actual globally-ended post-commit world, never a local loss
     * in a continuing match or a guessed/rewritten historical hash. */
    recordCommittedLanTerminal(tick: number): void {
        if (!this.canonicalLan || !Number.isSafeInteger(tick) || tick <= 0 || tick > 0xffffffff ||
            this.game.currentTick !== tick || this.game.status !== GameStatus.Ended ||
            this.game.alliances.getHostilePlayers().length) {
            throw new Error("Invalid canonical LAN committed terminal checkpoint");
        }
        const hash = this.game.getHash();
        const last = this.replay.hashCheckpoints[this.replay.hashCheckpoints.length-1];
        if (last?.tick === tick && last.hash === hash) return;
        if (!last || last.tick >= tick)
            throw new Error("Invalid canonical LAN terminal checkpoint order");
        this.replay.hashCheckpoints.push({tick,hash});
    }

    recordChatMessage(tick: number, playerName: string, message: string): void {
        const playerId = this.resolvePlayerId(playerName);
        this.replay.eventRecords.push({
            tick,
            type: ReplayEventType.Chat,
            playerId,
            payload: message,
        });
    }

    recordTaunt(tick: number, playerName: string, tauntNo: number): void {
        const playerId = this.resolvePlayerId(playerName);
        this.replay.eventRecords.push({
            tick,
            type: ReplayEventType.Taunt,
            playerId,
            payload: String(tauntNo),
        });
    }

    private resolvePlayerId(playerName: string): number {
        const player = this.game.getPlayerByName(playerName);
        return this.resolvePlayerObjectId(player);
    }

    /** Replay wire fields already carry a numeric player slot. Keep that
     * format, but source it from the canonical PlayerList membership rather
     * than the display name or an unstable object property. */
    private resolvePlayerObjectId(player: any): number {
        let index: unknown;
        if (player && typeof this.game.getPlayerNumber === 'function') {
            index = this.game.getPlayerNumber(player);
        }
        else {
            index = player?.playerListIndex;
        }
        if (!Number.isSafeInteger(index) || (index as number) < 0 || (index as number) > 255) {
            throw new Error('Replay player is not registered in the canonical PlayerList');
        }
        return index as number;
    }
}
