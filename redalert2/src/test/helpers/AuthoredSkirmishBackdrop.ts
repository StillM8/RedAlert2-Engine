// Tiny original synthetic data, not artwork or palette bytes from any game.
export function shpScreen(width: number, height: number, color: number, rowEncoding = true): Uint8Array {
    const rowLength = width + (rowEncoding ? 2 : 0);
    const bytes = new Uint8Array(32 + rowLength * height);
    const view = new DataView(bytes.buffer);
    view.setUint16(2, width, true);
    view.setUint16(4, height, true);
    view.setUint16(6, 1, true);
    view.setUint16(12, width, true);
    view.setUint16(14, height, true);
    view.setUint8(16, rowEncoding ? 2 : 0);
    view.setUint32(28, 32, true);
    for (let y = 0; y < height; y++) {
        let offset = 32 + y * rowLength;
        if (rowEncoding) {
            view.setUint16(offset, rowLength, true);
            offset += 2;
        }
        bytes.fill(color, offset, offset + width);
    }
    return bytes;
}

export function paletteForIndex(index: number, rgb: readonly [number, number, number]): Uint8Array {
    const bytes = new Uint8Array(768);
    bytes.set(rgb, index * 3);
    return bytes;
}
