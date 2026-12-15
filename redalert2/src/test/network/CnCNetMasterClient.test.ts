import { describe, expect, test } from "bun:test";
import { CnCNetMasterClient, cnCNetPlayerKey } from "@/network/cncnet/CnCNetMasterClient";

/**
 * The C&C Net master server client.
 *
 * The master server's answers are plain lists, so the interesting part is
 * the parsing: a record that does not name something usable is skipped
 * rather than turned into a broken entry.
 */
describe("C&C Net master client", () => {
    /** A client whose HTTP answers are fixed. */
    function clientWith(responses: Record<string, unknown>): {
        client: CnCNetMasterClient;
        requests: string[];
    } {
        const requests: string[] = [];
        const originalFetch = globalThis.fetch;
        globalThis.fetch = (async (input: any) => {
            const url = String(input);
            requests.push(url);
            for (const [path, body] of Object.entries(responses)) {
                if (url.includes(path)) {
                    return new Response(JSON.stringify(body), {
                        status: 200,
                        headers: { "Content-Type": "application/json" },
                    });
                }
            }
            return new Response("not found", { status: 404 });
        }) as typeof fetch;
        const client = new CnCNetMasterClient("https://master.example");
        return {
            client,
            requests,
            restore: () => { globalThis.fetch = originalFetch; },
        };
    }

    test("the tunnels are read from the master's answer", async () => {
        const harness = clientWith({
            "/api/tunnels": [
                { address: "1.2.3.4", port: 10010, name: "Europe", clients: 12, maxClients: 100, version: 3 },
            ],
        });
        try {
            const tunnels = await harness.client.listTunnels();
            expect(tunnels.length).toBe(1);
            expect(tunnels[0]).toMatchObject({
                address: "1.2.3.4",
                port: 10010,
                name: "Europe",
                clients: 12,
                maxClients: 100,
                version: 3,
            });
        }
        finally {
            harness.restore();
        }
    });

    test("a tunnel record with no address is skipped", async () => {
        const harness = clientWith({
            "/api/tunnels": [
                { port: 10010 },
                { address: "1.2.3.4", port: 10010 },
            ],
        });
        try {
            const tunnels = await harness.client.listTunnels();
            expect(tunnels.length).toBe(1);
            expect(tunnels[0].address).toBe("1.2.3.4");
        }
        finally {
            harness.restore();
        }
    });

    test("the players on a tunnel are read from the master's answer", async () => {
        const harness = clientWith({
            "/api/tunnel/1.2.3.4/players": [
                { name: "Player", peerId: 5, country: "Cuba" },
                { peerId: 6 },
            ],
        });
        try {
            const players = await harness.client.listPlayers("1.2.3.4");
            expect(players.length).toBe(1);
            expect(players[0]).toMatchObject({
                name: "Player",
                tunnelAddress: "1.2.3.4",
                peerId: 5,
                country: "Cuba",
            });
        }
        finally {
            harness.restore();
        }
    });

    test("a player name is compared without regard to case", () => {
        expect(cnCNetPlayerKey("Player")).toBe(cnCNetPlayerKey("player"));
        expect(cnCNetPlayerKey(" Player ")).toBe(cnCNetPlayerKey("player"));
    });

    test("a master server that answers with an error is reported", async () => {
        const originalFetch = globalThis.fetch;
        globalThis.fetch = (async () => new Response("no", { status: 500 })) as typeof fetch;
        try {
            const client = new CnCNetMasterClient("https://master.example");
            await expect(client.listTunnels()).rejects.toThrow(/500/);
        }
        finally {
            globalThis.fetch = originalFetch;
        }
    });

    test("a master server that answers with something that is not JSON is reported", async () => {
        const originalFetch = globalThis.fetch;
        globalThis.fetch = (async () => new Response("<html>", { status: 200 })) as typeof fetch;
        try {
            const client = new CnCNetMasterClient("https://master.example");
            await expect(client.listTunnels()).rejects.toThrow(/not JSON/);
        }
        finally {
            globalThis.fetch = originalFetch;
        }
    });
});
