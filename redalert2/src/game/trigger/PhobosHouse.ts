import type { Player } from "@/game/Player";
import { TRIGGER_LOCATION_HOUSE_ID_BEGIN } from "@/game/trigger/HouseReference";

/** Unlike legacy generic token aliases, a literal country slot isn't a start location. */
export function resolvePhobosHouseIndex(players: readonly Player[], index: number): Player | undefined {
    if (index >= TRIGGER_LOCATION_HOUSE_ID_BEGIN && index < TRIGGER_LOCATION_HOUSE_ID_BEGIN + 8) {
        return players.find(player => !player.isNeutral && player.startLocation === index - TRIGGER_LOCATION_HOUSE_ID_BEGIN);
    }
    return players.find(player => player.country?.order === index);
}
