import { describe, expect, test } from "bun:test";
import {
    parseCnCNetMasterLine,
    parseCnCNetMasterList,
} from "@/network/cncnet/CnCNetMasterClient";

/**
 * The C&C Net master server's tunnel list.
 *
 * The list is plain text: every line names a tunnel, the fields are
 * separated by semicolons, and the first line is the header that names the
 * fields. The address carries the port with a colon.
 */
describe("the C&C Net master list", () => {
    /** A list in the server's format. */
    const HEADER = "address;country;countrycode;name;password;clients;maxclients;official;latitude;longitude;version;distance";

    test("a line names its tunnel", () => {
        const tunnel = parseCnCNetMasterLine(
            "51.75.126.186:50001;France;FR;[EU]Hottwire.me;0;11;100;2;0;0;3;0",
        );
        expect(tunnel).toBeDefined();
        expect(tunnel!.address).toBe("51.75.126.186");
        expect(tunnel!.port).toBe(50001);
        expect(tunnel!.name).toBe("[EU]Hottwire.me");
        expect(tunnel!.country).toBe("France");
        expect(tunnel!.countryCode).toBe("FR");
        expect(tunnel!.clients).toBe(11);
        expect(tunnel!.maxClients).toBe(100);
        expect(tunnel!.version).toBe(3);
        expect(tunnel!.official).toBe(true);
        expect(tunnel!.requiresPassword).toBe(false);
    });

    test("a tunnel that needs a password is marked as one", () => {
        const tunnel = parseCnCNetMasterLine(
            "1.2.3.4:50000;Nowhere;XX;Secret;1;0;10;0;0;0;3;0",
        );
        expect(tunnel!.requiresPassword).toBe(true);
        expect(tunnel!.official).toBe(false);
    });

    test("a recommended tunnel is one the server marks as status one", () => {
        const tunnel = parseCnCNetMasterLine(
            "1.2.3.4:50000;Nowhere;XX;Somewhere;0;0;10;1;0;0;3;0",
        );
        expect(tunnel!.recommended).toBe(true);
        expect(tunnel!.official).toBe(false);
    });

    test("a line that cannot be read is skipped", () => {
        expect(parseCnCNetMasterLine("nonsense")).toBeUndefined();
        expect(parseCnCNetMasterLine("1.2.3.4;France;FR;Name")).toBeUndefined();
        expect(parseCnCNetMasterLine("1.2.3.4:notaport;France;FR;Name;0;0;1;0;0;0;3;0")).toBeUndefined();
    });

    test("the list skips its header and the tunnels that need a password", () => {
        const tunnels = parseCnCNetMasterList([
            HEADER,
            "51.75.126.186:50001;France;FR;[EU]Hottwire.me;0;11;100;2;0;0;3;0",
            "1.2.3.4:50000;Nowhere;XX;Secret;1;0;10;0;0;0;3;0",
            "149.28.164.124:50002;Australia;AU;CnCNet Australia (Matchmaking);0;3;250;2;0;0;4;0",
        ].join("\r\n"));
        expect(tunnels.length).toBe(2);
        expect(tunnels.map((tunnel) => tunnel.address)).toEqual([
            "51.75.126.186",
            "149.28.164.124",
        ]);
    });

    test("a duplicate tunnel is listed once", () => {
        const tunnels = parseCnCNetMasterList([
            HEADER,
            "51.75.126.186:50001;France;FR;[EU]Hottwire.me;0;11;100;2;0;0;3;0",
            "51.75.126.186:50001;France;FR;[EU]Hottwire.me;0;11;100;2;0;0;3;0",
        ].join("\r\n"));
        expect(tunnels.length).toBe(1);
    });
});
