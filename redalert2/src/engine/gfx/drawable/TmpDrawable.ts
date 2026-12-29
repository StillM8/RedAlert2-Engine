import { IndexedBitmap } from '@/data/Bitmap';
interface TileData {
    tileData: ArrayLike<number>;
    x: number;
    y: number;
    extraX?: number;
    extraY?: number;
    hasExtraData?: boolean;
    extraWidth?: number;
    extraHeight?: number;
    extraData?: ArrayLike<number>;
}
/** Union in base-tile pixel coordinates. Pixel (0,0) of the diamond is
 * unchanged by an overhang on any side; the renderer and bitmap share bounds. */
export function tmpFrameBounds(tile: TileData, width: number, height: number) {
    const dx = (tile.extraX ?? tile.x) - tile.x, dy = (tile.extraY ?? tile.y) - tile.y;
    const ew = tile.extraWidth ?? 0, eh = tile.extraHeight ?? 0;
    const extra = tile.hasExtraData && ew > 0 && eh > 0;
    const left = extra ? Math.min(0, dx) : 0, top = extra ? Math.min(0, dy) : 0;
    const w = (extra ? Math.max(width, dx + ew) : width) - left;
    const h = (extra ? Math.max(height, dy + eh) : height) - top;
    // Coordinates are signed file fields. Refuse unreasonable atlas entries
    // before allocation instead of trying to allocate across a coordinate gap.
    if (!Number.isSafeInteger(w) || !Number.isSafeInteger(h) || w <= 0 || h <= 0 ||
        w > 8192 || h > 8192 || w * h > 16777216) {
        throw new Error("TMP tile exceeds supported bitmap bounds");
    }
    return { left, top, width: w, height: h };
}
export class TmpDrawable {
    drawTileBlock(tile: TileData, bitmap: IndexedBitmap, width: number, height: number, offsetX: number, offsetY: number): void {
        const data = bitmap.data;
        const halfHeight = height / 2;
        let pos = width / 2 - 2 + bitmap.width * offsetY + offsetX;
        const totalPixels = bitmap.width * bitmap.height;
        let tileIndex = 0;
        let row = 0;
        let rowWidth = 0;
        for (; row < halfHeight; row++) {
            rowWidth += 4;
            for (let i = 0; i < rowWidth; i++) {
                const pixel = tile.tileData[tileIndex];
                if (pixel !== 0 && pos >= 0 && pos < totalPixels) {
                    data[pos] = pixel;
                }
                pos++;
                tileIndex++;
            }
            pos += bitmap.width - (rowWidth + 2);
        }
        pos += 4;
        for (; row < height; row++) {
            rowWidth -= 4;
            for (let i = 0; i < rowWidth; i++) {
                const pixel = tile.tileData[tileIndex];
                if (pos >= 0 && pos < totalPixels) {
                    data[pos] = pixel;
                }
                pos++;
                tileIndex++;
            }
            pos += bitmap.width - (rowWidth - 2);
        }
    }
    draw(tile: TileData, width: number, height: number): IndexedBitmap {
        const bounds = tmpFrameBounds(tile, width, height);
        const bitmap = new IndexedBitmap(bounds.width, bounds.height);
        this.drawTileBlock(tile, bitmap, width, height, -bounds.left, -bounds.top);
        if (tile.hasExtraData) {
            this.drawExtraData(tile, bitmap);
        }
        return bitmap;
    }
    drawExtraData(tile: TileData, bitmap: IndexedBitmap): void {
        if (!tile.hasExtraData)
            return;
        const data = bitmap.data;
        const width = bitmap.width;
        const height = bitmap.height;
        const extraOffsetX = Math.max(0, (tile.extraX ?? 0) - tile.x);
        const stride = width;
        const totalPixels = width * height;
        let pos = stride * Math.max(0, (tile.extraY ?? 0) - tile.y) + extraOffsetX;
        let extraIndex = 0;
        for (let y = 0; y < (tile.extraHeight ?? 0); y++) {
            for (let x = 0; x < (tile.extraWidth ?? 0); x++) {
                const pixel = tile.extraData?.[extraIndex];
                if (pixel !== 0 && pos >= 0 && pos < totalPixels) {
                    data[pos] = pixel;
                }
                pos++;
                extraIndex++;
            }
            pos += stride - (tile.extraWidth ?? 0);
        }
    }
}
