// Authored test content, not extracted from any game.
export function makeTerrainTile(extra = false, color = 19): Uint8Array {
    // Two slots. The first is deliberately empty, the second is located at (+30,+15).
    const offset = 24, pixels = 900, w = 8, h = 6;
    const bytes = new Uint8Array(offset + 52 + 2 * pixels + (extra ? 2 * w * h : 0));
    const v = new DataView(bytes.buffer);
    [2, 1, 60, 30, 0, offset].forEach((n, i) => v.setUint32(i * 4, n, true));
    [30, 15, extra ? 52 + 2 * pixels : 0, 52 + pixels, extra ? 52 + 2 * pixels + w*h : 0,
     88, 42, extra ? w : 0, extra ? h : 0, extra ? 3 : 2].forEach((n, i) => v.setInt32(offset + i*4, n, true));
    bytes[offset + 41] = 1;
    bytes.fill(color, offset + 52, offset + 52 + pixels);
    if (extra) bytes.fill(23, offset + 52 + 2*pixels, offset + 52 + 2*pixels + w*h);
    return bytes;
}
