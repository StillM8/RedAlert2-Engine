import { ActionType } from '@/game/action/ActionType';
import { Replay, ReplayEventType } from './Replay';

export class ReplayRecorder {
    private checkpointInterval = 300; // ~20 seconds at 15 ticks/sec

    constructor(
        private readonly game: any,
        private readonly replay: Replay,
    ) {}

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
        if (tick > 0 && tick % this.checkpointInterval === 0 &&
            (this.replay.hashCheckpoints.length === 0 ||
             this.replay.hashCheckpoints[this.replay.hashCheckpoints.length - 1].tick !== tick)) {
            this.replay.hashCheckpoints.push({
                tick,
                hash: this.game.getHash(),
            });
        }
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
