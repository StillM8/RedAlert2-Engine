import { describe, expect, test } from "bun:test";
import { createSocket } from "node:dgram";
import {
    CNC_NET_PING_SIZE,
    CNC_NET_PING_TAG_OFFSET,
    readCnCNetPingTag,
    writeCnCNetPing,
} from "@/network/cncnet/CnCNetPing";

/**
 * The tunnel's liveness check.
 *
 * The tunnel answers a ping with the same tag. The ping is fifty bytes and
 * the tag sits at offset eight, which is the format the C&C Net client that
 * ships with the service uses.
 */
describe("the C&C Net tunnel ping", () => {
    test("the ping is fifty bytes with the tag at offset eight", () => {
        const ping = writeCnCNetPing(0xdeadbeef);
        expect(ping.byteLength).toBe(CNC_NET_PING_SIZE);
        expect(CNC_NET_PING_TAG_OFFSET).toBe(8);
        expect(readCnCNetPingTag(ping)).toBe(0xdeadbeef);
    });

    test("the identifiers stay zero, which is what marks it as a ping", () => {
        const ping = writeCnCNetPing(1);
        expect(readCnCNetPingTag(ping)).toBe(1);
        // The first eight bytes are the two identifiers, and both are zero.
        for (let index = 0; index < 8; index++) {
            expect(ping[index]).toBe(0);
        }
    });

    test("the tag is little-endian, as the tunnel reads it", () => {
        const ping = writeCnCNetPing(0x11223344);
        expect([...ping.subarray(8, 12)]).toEqual([0x44, 0x33, 0x22, 0x11]);
    });

    test("an answer that is too short carries no tag", () => {
        expect(readCnCNetPingTag(new Uint8Array(4))).toBeUndefined();
    });

    test("a local socket echoes the tag back", async () => {
        // The tunnel's answer is the tag it was sent, so a local socket
        // stands in for the tunnel.
        const tunnel = createSocket("udp4");
        const port = await new Promise<number>((resolve) => {
            tunnel.on("message", (bytes, source) => {
                tunnel.send(bytes, source.port, source.address);
            });
            tunnel.bind(0, "127.0.0.1", () => resolve((tunnel.address() as any).port));
        });

        const client = createSocket("udp4");
        const tag = await new Promise<number | undefined>((resolve) => {
            const timer = setTimeout(() => resolve(undefined), 3000);
            client.on("message", (bytes) => {
                clearTimeout(timer);
                resolve(readCnCNetPingTag(bytes));
            });
            client.bind(0, "127.0.0.1", () => client.send(writeCnCNetPing(0x0badf00d), port, "127.0.0.1"));
        });

        client.close();
        tunnel.close();
        expect(tag).toBe(0x0badf00d);
    });
});
