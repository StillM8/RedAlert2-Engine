// Independently generated, uncompressed ZIP fixtures for importer tests.
const encoder = new TextEncoder();

function crc32(data: Uint8Array): number {
    let crc = 0xffffffff;
    for (const value of data) {
        crc ^= value;
        for (let bit = 0; bit < 8; bit++) {
            crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
        }
    }
    return (crc ^ 0xffffffff) >>> 0;
}

function concat(parts: readonly Uint8Array[]): Uint8Array {
    const result = new Uint8Array(parts.reduce((total, part) => total + part.byteLength, 0));
    let offset = 0;
    for (const part of parts) {
        result.set(part, offset);
        offset += part.byteLength;
    }
    return result;
}

export function zipBytes(entries: Record<string, string | Uint8Array>): Uint8Array {
    const localParts: Uint8Array[] = [];
    const centralParts: Uint8Array[] = [];
    let localOffset = 0;
    for (const [rawName, value] of Object.entries(entries)) {
        const name = encoder.encode(rawName);
        const data = typeof value === "string" ? encoder.encode(value) : value;
        const crc = crc32(data);
        const local = new Uint8Array(30 + name.byteLength + data.byteLength);
        const localView = new DataView(local.buffer);
        localView.setUint32(0, 0x04034b50, true);
        localView.setUint16(4, 20, true);
        localView.setUint16(6, 0, true);
        localView.setUint16(8, 0, true);
        localView.setUint16(10, 0, true);
        localView.setUint16(12, 0, true);
        localView.setUint32(14, crc, true);
        localView.setUint32(18, data.byteLength, true);
        localView.setUint32(22, data.byteLength, true);
        localView.setUint16(26, name.byteLength, true);
        local.set(name, 30);
        local.set(data, 30 + name.byteLength);
        localParts.push(local);
        const central = new Uint8Array(46 + name.byteLength);
        const centralView = new DataView(central.buffer);
        centralView.setUint32(0, 0x02014b50, true);
        centralView.setUint16(4, 20, true);
        centralView.setUint16(6, 20, true);
        centralView.setUint16(8, 0, true);
        centralView.setUint16(10, 0, true);
        centralView.setUint16(12, 0, true);
        centralView.setUint16(14, 0, true);
        centralView.setUint32(16, crc, true);
        centralView.setUint32(20, data.byteLength, true);
        centralView.setUint32(24, data.byteLength, true);
        centralView.setUint16(28, name.byteLength, true);
        centralView.setUint32(42, localOffset, true);
        central.set(name, 46);
        centralParts.push(central);
        localOffset += local.byteLength;
    }
    const central = concat(centralParts);
    const end = new Uint8Array(22);
    const endView = new DataView(end.buffer);
    endView.setUint32(0, 0x06054b50, true);
    endView.setUint16(8, localParts.length, true);
    endView.setUint16(10, localParts.length, true);
    endView.setUint32(12, central.byteLength, true);
    endView.setUint32(16, localOffset, true);
    return concat([...localParts, central, end]);
}
