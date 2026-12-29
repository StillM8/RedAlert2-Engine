import { describe, expect, test } from "bun:test";
import { IniFile } from "@/data/IniFile";
import {
    CNC_NET_DEFAULT_PROTOCOL,
    parseCnCNetSession,
} from "@/network/cncnet/CnCNetSession";
import { readCnCNetSession } from "@/network/cncnet/CnCNetSpawnIni";

/**
 * The session a C&C Net match is played in.
 *
 * The client writes a `spawn.ini` beside the game and the game reads it to
 * learn how to join the session. The file's shape was read from the
 * client's own source.
 */

/** The reader the parser takes. */
function readerOf(ini: IniFile): (name: string) => Map<string, string> | undefined {
    return (name: string) => {
        const section = ini.getSection(name);
        if (!section) return undefined;
        const entries = new Map<string, string>();
        for (const [key, value] of section.entries) {
            entries.set(key, Array.isArray(value) ? String(value[0] ?? "") : String(value));
        }
        return entries;
    };
}

/** A `spawn.ini` as the C&C Net client writes it. */
const CLIENT_SPAWN_INI = `
[Tunnel]
Ip=1.2.3.4
Port=10010

[Settings]
GameID=1234567
Host=1
Port=4711
Protocol=2
FrameSendRate=3
MaxAhead=40
`;

describe("the C&C Net session", () => {
    test("the tunnel and the session are read from the file", () => {
        const session = parseCnCNetSession(readerOf(new IniFile(CLIENT_SPAWN_INI)));

        expect(session).toBeDefined();
        expect(session!.tunnel).toEqual({ ip: "1.2.3.4", port: 10010 });
        expect(session!.gameId).toBe(1234567);
        expect(session!.isHost).toBe(true);
        expect(session!.port).toBe(4711);
        expect(session!.protocol).toBe(2);
        expect(session!.frameSendRate).toBe(3);
        expect(session!.maxAhead).toBe(40);
    });

    test("a file with no session names no session", () => {
        expect(parseCnCNetSession(readerOf(new IniFile("")))).toBeUndefined();
        expect(parseCnCNetSession(readerOf(new IniFile("[Settings]\nCredits=5000\n")))).toBeUndefined();
    });

    test("the protocol falls back to the client's default", () => {
        const session = parseCnCNetSession(readerOf(new IniFile(`
[Settings]
GameID=1
Port=2
`)));
        expect(session!.protocol).toBe(CNC_NET_DEFAULT_PROTOCOL);
    });

    test("a client that is not the host says so", () => {
        const session = parseCnCNetSession(readerOf(new IniFile(`
[Settings]
GameID=1
Port=2
Host=0
`)));
        expect(session!.isHost).toBe(false);
    });

    test("a session without a tunnel is still a session", () => {
        const session = parseCnCNetSession(readerOf(new IniFile(`
[Settings]
GameID=9
Port=3
`)));
        expect(session).toBeDefined();
        expect(session!.tunnel).toBeUndefined();
    });

    test("the session is read from the file the client wrote", () => {
        const session = readCnCNetSession(new IniFile(CLIENT_SPAWN_INI));
        expect(session?.gameId).toBe(1234567);
        expect(session?.tunnel?.ip).toBe("1.2.3.4");
    });

    test("a file that names no session is read as no session", () => {
        expect(readCnCNetSession(new IniFile("[Settings]\nCredits=5000\n"))).toBeUndefined();
        expect(readCnCNetSession(undefined)).toBeUndefined();
    });
});
