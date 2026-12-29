/**
 * The C&C Net wire protocol.
 *
 * C&C Net is the online service the retail Red Alert 2 and Yuri's Revenge
 * clients use. It does not replace the game's own peer-to-peer protocol; it
 * only makes that traffic routable between players who cannot reach each
 * other directly, by relaying it through a tunnel.
 *
 * The protocol is small and fully described by the C&C Net sources:
 *
 * - `CnCNet/cncnet4`, branch `cncnet5-nag`, `src/net.c` and `src/net.h` —
 *   the command set and the wire primitives.
 * - `CnCNet/cncnet-server`, `CnCNet/Net/Tunnel/TunnelV3.cs` — the tunnel
 *   server, which is the other end of this.
 *
 * The format, read from those sources:
 *
 * - The integers are in network byte order, which is big-endian, because
 *   the C source copies the host's representation into the buffer and the
 *   clients are little-endian.
 * - `net_read_size()` returns how many bytes are **left in the buffer**, so
 *   it is not a length prefix.
 * - `net_read_data(ptr, len)` reads exactly `len` bytes, and stops short
 *   if the buffer ends first. There is no length prefix.
 * - `net_write_data(ptr, len)` writes exactly `len` bytes.
 * - `net_write_string(str)` writes the string **with its terminator**, and
 *   `net_read_string(str, len)` reads up to the terminator.
 */

/** The commands the tunnel protocol uses. */
export enum CnCNetCommand {
    /** Relay traffic for a peer through this tunnel. */
    Tunnel = 0x00,
    /** A peer-to-peer message. */
    PeerToPeer = 0x01,
    /** A peer is leaving. */
    Disconnect = 0x02,
    /** The tunnel is checking that a peer is alive. */
    Ping = 0x03,
    /** A query about the tunnel or the peers on it. */
    Query = 0x04,
    /** A peer-to-peer reachability test. */
    TestPeerToPeer = 0x05,
    /** Introduce a peer to the tunnel. */
    Register = 0x07,
    /** The game's own traffic, relayed unchanged. */
    GameData = 0x08,
    /** A peer asks which of the pairs it can reach. */
    ProbeRequest = 0x0d,
    /** The answer to a probe. */
    ProbeReport = 0x0e,
    /** The sender's tunnel table, in chunks. */
    TunnelList = 0x0f,
    /** The pair's ranked tunnel table. */
    TunnelSet = 0x10,
    /** The liveness and latency report for a path. */
    Heartbeat = 0x11,
    /** Padding, which keeps the traffic's shape unremarkable. */
    Filler = 0x12,
}

/** The largest buffer the protocol carries, from `NET_BUF_SIZE`. */
export const CNC_NET_MAX_BUFFER = 2048;

/**
 * The reader for the C&C Net wire format.
 *
 * The reader refuses a message that ends before the value it was asked for,
 * rather than returning a partial value, because a peer that sends a short
 * message must not be able to make the reader believe anything.
 */
export class CnCNetReader {
    private readonly bytes: Uint8Array;
    private offset = 0;

    constructor(bytes: Uint8Array) {
        this.bytes = bytes;
    }

    /** How many bytes are left to read. */
    get remaining(): number {
        return this.bytes.length - this.offset;
    }

    /** Read one byte. */
    readInt8(): number {
        this.require(1);
        const value = this.bytes[this.offset];
        this.offset += 1;
        return value << 24 >> 24;
    }

    /** Read a signed 16-bit integer. */
    readInt16(): number {
        this.require(2);
        const view = this.view(2);
        const value = (view[0] << 8) | view[1];
        this.offset += 2;
        return value << 16 >> 16;
    }

    /** Read a signed 32-bit integer. */
    readInt32(): number {
        this.require(4);
        const view = this.view(4);
        const value = (view[0] << 24) | (view[1] << 16) | (view[2] << 8) | view[3];
        this.offset += 4;
        return value | 0;
    }

    /**
     * Read the bytes that are left in the buffer.
     *
     * This is the C source's `net_read_size`, which counts what remains
     * rather than reading a length.
     */
    readSize(): number {
        return this.remaining;
    }

    /**
     * Read exactly `length` bytes.
     *
     * The C source stops short when the buffer ends; this refuses instead,
     * because a short message is a fault rather than an end of data.
     */
    readData(length: number): Uint8Array {
        if (length < 0 || !Number.isSafeInteger(length)) {
            throw new RangeError(`The C&C Net message asked for ${length} bytes, which is not a length`);
        }
        this.require(length);
        const slice = this.bytes.slice(this.offset, this.offset + length);
        this.offset += length;
        return slice;
    }

    /**
     * Read a terminated string.
     *
     * The C source reads up to the terminator into a fixed buffer. The
     * terminator is not part of the value.
     */
    readString(): string {
        const end = this.bytes.indexOf(0, this.offset);
        if (end < 0) {
            throw new RangeError("The C&C Net message ended before the string's terminator");
        }
        const value = new TextDecoder("utf-8").decode(this.bytes.subarray(this.offset, end));
        this.offset = end + 1;
        return value;
    }

    private require(length: number): void {
        if (this.remaining < length) {
            throw new RangeError(`The C&C Net message ended before ${length} bytes could be read`);
        }
    }

    private view(length: number): Uint8Array {
        return this.bytes.subarray(this.offset, this.offset + length);
    }
}

/**
 * The writer for the C&C Net wire format.
 *
 * The writer mirrors the reader exactly, so a message written here is read
 * by the tunnel server and by the retail clients.
 */
export class CnCNetWriter {
    private readonly chunks: Uint8Array[] = [];
    private length = 0;

    /** Write one byte. */
    writeInt8(value: number): this {
        return this.push(Uint8Array.of(value & 0xff));
    }

    /** Write a signed 16-bit integer. */
    writeInt16(value: number): this {
        const bytes = new Uint8Array(2);
        new DataView(bytes.buffer).setInt16(0, value | 0, false);
        return this.push(bytes);
    }

    /** Write a signed 32-bit integer. */
    writeInt32(value: number): this {
        const bytes = new Uint8Array(4);
        new DataView(bytes.buffer).setInt32(0, value | 0, false);
        return this.push(bytes);
    }

    /** Write exactly `length` bytes. */
    writeData(data: Uint8Array): this {
        return this.push(data);
    }

    /** Write a string with its terminator, as the C source does. */
    writeString(value: string): this {
        const bytes = new TextEncoder().encode(value);
        const terminated = new Uint8Array(bytes.byteLength + 1);
        terminated.set(bytes);
        terminated[bytes.byteLength] = 0;
        return this.push(terminated);
    }

    /** Write a number as the decimal string the C source writes. */
    writeStringInt32(value: number): this {
        return this.writeString(String(value | 0));
    }

    /** The bytes written so far. */
    toBytes(): Uint8Array {
        const result = new Uint8Array(this.length);
        let offset = 0;
        for (const chunk of this.chunks) {
            result.set(chunk, offset);
            offset += chunk.byteLength;
        }
        return result;
    }

    private push(bytes: Uint8Array): this {
        this.chunks.push(bytes);
        this.length += bytes.byteLength;
        return this;
    }
}

/**
 * A message on the tunnel protocol.
 *
 * The command is the first byte, and the payload is whatever the command
 * carries.
 */
export interface CnCNetMessage {
    command: CnCNetCommand;
    payload: Uint8Array;
}

/**
 * Read a message.
 *
 * A message that carries no command byte is refused, because there is no
 * sensible way to act on it.
 */
export function readCnCNetMessage(bytes: Uint8Array): CnCNetMessage {
    const reader = new CnCNetReader(bytes);
    const command = reader.readInt8();
    return { command: command as CnCNetCommand, payload: bytes.subarray(1) };
}

/**
 * Write a message.
 *
 * The command byte is written first, and the payload follows.
 */
export function writeCnCNetMessage(command: CnCNetCommand, payload?: Uint8Array): Uint8Array {
    const writer = new CnCNetWriter();
    writer.writeInt8(command);
    if (payload && payload.byteLength > 0) {
        writer.writeData(payload);
    }
    return writer.toBytes();
}
