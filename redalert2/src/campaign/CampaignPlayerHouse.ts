import type { MapFileHouse } from "@/data/MapFile";

type House = Pick<MapFileHouse, "name" | "sectionName" | "index" | "country" | "playerControl">;
const normalized = (value?: string) => value?.trim().toLowerCase();

/** [Basic] Player identifies the local house; more than one authored house may be player-controllable. */
export function resolveCampaignPlayerHouse<H extends House>(houses: readonly H[], basicPlayer?: string, requestedHouse?: string): H | undefined {
    function match(identity?: string): H | undefined {
        const id = normalized(identity);
        if (!id) return undefined;
        const index = /^\d+$/.test(id) ? Number(id) : undefined;
        const named = houses.filter(h => normalized(h.name) === id || normalized(h.sectionName) === id || (index !== undefined && h.index === index));
        if (named.length) return named.length === 1 ? named[0] : undefined;
        const countries = houses.filter(h => normalized(h.country) === id);
        return countries.length === 1 ? countries[0] : undefined;
    }
    const explicit = match(basicPlayer);
    if (explicit) return explicit;
    const controlled = houses.filter(h => h.playerControl);
    if (controlled.length === 1) return controlled[0];
    return match(requestedHouse);
}
