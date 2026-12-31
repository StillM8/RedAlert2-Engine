import { AiDifficulty, type GameOpts } from './GameOpts';
import { SlotType, type SlotInfo } from '@/network/gameopt/SlotInfo';

/** Uploaded bots are local executable content, not part of the prepared LAN
 * simulation identity. Peers must not fall back to different local bots. */
export const LAN_CUSTOM_AI_BLOCK_REASON =
    'Custom AI is not supported in LAN. Choose a built-in AI or close the slot.';
export const LAN_UNSUPPORTED_CUSTOM_AI_OPTION = '__lan_unsupported_custom_ai__';

/** Undefined is the ordinary absent ID. Empty/null/malformed explicit IDs
 * are not silently treated as a built-in AI selection. */
export function isUnsupportedLanAi(difficulty: unknown, customBotId: unknown): boolean {
    return difficulty === AiDifficulty.Custom || customBotId !== undefined;
}

export function hasUnsupportedLanAi(gameOpts: Pick<GameOpts, 'aiPlayers'> | undefined, slots?: readonly SlotInfo[]): boolean {
    const aiPlayers=gameOpts?.aiPlayers;
    return (Array.isArray(aiPlayers) &&
        aiPlayers.some(ai => !!ai && isUnsupportedLanAi(ai.difficulty, ai.customBotId))) ||
        (Array.isArray(slots) &&
            slots.some(slot => slot?.type === SlotType.Ai && isUnsupportedLanAi(slot.difficulty, slot.customBotId)));
}
