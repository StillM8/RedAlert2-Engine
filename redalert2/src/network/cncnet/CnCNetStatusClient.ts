/**
 * The C&C Net status service.
 *
 * The service reports how many players are online and how many of them are
 * playing each game. The engine reads it so the multiplayer screen can show
 * the same numbers the C&C Net client shows, and so the player knows there
 * are opponents to find.
 *
 * The answer is a flat object of counts, keyed by the game's short name:
 *
 *     {"cncnet5":800,"cncnet5_yr":332,"cncnet5_mo":297,"total":800}
 *
 * The address is the one the C&C Net client itself uses.
 */

/** The address of the status service. */
export const CNC_NET_STATUS_URL = "https://api.cncnet.org/status";

/** The counts the status service reports. */
export interface CnCNetStatus {
    /** How many players are online. */
    total: number;
    /** How many are playing each game, keyed by the game's short name. */
    games: Record<string, number>;
}

/**
 * The client's for the C&C Net status service.
 */
export class CnCNetStatusClient {
    private readonly baseUrl: string;

    constructor(baseUrl: string = CNC_NET_STATUS_URL) {
        this.baseUrl = baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
    }

    /**
     * The counts the service reports.
     *
     * A count that is not a number is skipped, because a service that
     * answers with something unexpected should not lose the counts that are
     * readable.
     */
    async getStatus(): Promise<CnCNetStatus> {
        const response = await fetch(this.baseUrl, {
            headers: { Accept: "application/json" },
        });
        if (!response.ok) {
            throw new Error(`The C&C Net status service answered ${response.status}`);
        }
        const text = await response.text();
        return parseCnCNetStatus(text);
    }
}

/**
 * The counts the status service's answer names.
 *
 * The `total` is the number of players online, and the rest are the number
 * playing each game.
 */
export function parseCnCNetStatus(text: string): CnCNetStatus {
    const games: Record<string, number> = {};
    let total = 0;
    let parsed: unknown;
    try {
        parsed = JSON.parse(text);
    }
    catch {
        throw new Error("The C&C Net status service answered with something that is not JSON");
    }
    if (!parsed || typeof parsed !== "object") {
        return { total: 0, games };
    }
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
        const count = typeof value === "number" ? value : Number(value);
        if (!Number.isFinite(count)) {
            continue;
        }
        if (key === "total") {
            total = count;
            continue;
        }
        games[key] = count;
    }
    return { total, games };
}
