import { describe, expect, test } from "bun:test";
import { CnCNetMasterClient, cnCNetPlayerKey } from "@/network/cncnet/CnCNetMasterClient";

/**
 * The C&C Net master server client.
 *
 * The master server's tunnel list is plain text: every line names a tunnel,
 * the fields are separated by semicolons and the first line is the header
 * that names them. A record that does not name something usable is skipped
 * rather than turned into a broken entry.
 */
describe("C&C Net master client", () => {
    /** The header the service sends. */
    const HEADER = "address;country;countrycode;name;password;clients;maxclients;official;latitude;longitude;version;distance";

    /** A client whose HTTP answers are fixed. */
    function clientWith(responses: Record<string, string>): {
        client: CnCNetMasterClient;
        requests: string[];
        restore: () => void;
    } {
        const requests: string[] = [];
        const originalFetch = globalThis.fetch;
        globalThis.fetch = (async (input: any) => {
            const url = String(input);
            requests.push(url);
            for (const [path, body] of Object.entries(responses)) {
                if (url.includes(path)) {
                    return new Response(body, { status: 200 });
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
            "master-list": [
                HEADER,
                "1.2.3.4:10010;Europe;EU;Europe;0;12;100;2;0;0;3;0",
            ].join("\n"),
        });
        try {
            const tunnels = await harness.client.listTunnels();
            expect(tunnels.length).toBe(1);
            expect(tunnels[0]).toMatchObject({
                address: "1.2.3.4",
                port: 10010,
                name: "Europe",
                country: "Europe",
                clients: 12,
                maxClients: 100,
                version: 3,
                official: true,
            });
        }
        finally {
            harness.restore();
        }
    });

    test("a tunnel record with no address is skipped", async () => {
        const harness = clientWith({
            "master-list": [
                HEADER,
                ";Nowhere;XX;Broken;0;0;10;0;0;0;3;0",
                "5.6.7.8:10010;Europe;EU;Europe;0;1;100;2;0;0;3;0",
            ].join("\n"),
        });
        try {
            const tunnels = await harness.client.listTunnels();
            expect(tunnels.length).toBe(1);
            expect(tunnels[0].address).toBe("5.6.7.8");
        }
        finally {
            harness.restore();
        }
    });

    test("only the tunnels of a supported version are listed", async () => {
        const harness = clientWith({
            "master-list": [
                HEADER,
                "1.2.3.4:10010;Europe;EU;Old;0;0;100;2;0;0;2;0",
                "5.6.7.8:10010;Europe;EU;New;0;0;100;2;0;0;3;0",
            ].join("\n"),
        });
        try {
            const tunnels = await harness.client.listTunnels([3]);
            expect(tunnels.length).toBe(1);
            expect(tunnels[0].address).toBe("5.6.7.8");
        }
        finally {
            harness.restore();
        }
    });

    test("a master server that answers with something that is not JSON is reported", async () => {
        const harness = clientWith({});
        try {
            await expect(harness.client.listTunnels()).rejects.toThrow();
        }
        finally {
            harness.restore();
        }
    });

    test("the player's name is compared without regard to case", () => {
        expect(cnCNetPlayerKey("Player")).toBe(cnCNetPlayerKey("player"));
    });
});
