import { describe, test, expect } from "bun:test";
import { TmpFile } from "@/data/TmpFile";
import { VirtualFile } from "@/data/vfs/VirtualFile";
import { TmpDrawable } from "@/engine/gfx/drawable/TmpDrawable";
import { isLooseVisualResource } from "@/engine/LooseVisualResources";
import { makeTerrainTile } from "./tmpTerrainFixture";

describe("player-provided theater tiles", () => {
    test("preserves all six original theatre file extensions", () => {
        for (const ext of ["tem", "sno", "urb", "ubn", "des", "lun"]) {
            expect(isLooseVisualResource("Tile01." + ext.toUpperCase())).toBe(true);
        }
        expect(isLooseVisualResource("Tile01.UBN.bak")).toBe(false);
    });
    test("zero template offsets leave a hole without changing subsequent physical sub-tile IDs", () => {
        const f = new TmpFile(VirtualFile.fromBytes(makeTerrainTile(true), "probe01.ubn"));
        expect(f.images.length).toBe(2);
        expect(f.getTile(0, 0)).toBeUndefined(); expect(f.getTile(1, 0)?.terrainType).toBe(1);
        expect(f.getTile(1, 0)?.tileData[0]).toBe(19);
    });
    test("rejects a nonempty offset into the table or beyond the fixed image header", () => {
        for (const offset of [16, 0xffffffff]) {
            const bytes = makeTerrainTile();
            new DataView(bytes.buffer).setUint32(20, offset, true);
            expect(() => new TmpFile(VirtualFile.fromBytes(bytes, "bad.ubn"))).toThrow("image offset");
        }
        const truncated = makeTerrainTile().subarray(0, 20);
        expect(() => new TmpFile(VirtualFile.fromBytes(truncated, "short.ubn"))).toThrow("offset table");
    });
    test.each([
        [58, 27, 66, 33], [-3, -4, 63, 34], [-3, 28, 63, 34], [58, -4, 66, 34], [3, 1, 60, 30],
    ])("preserves complete colored overhang at (%d,%d) without row wrap", (dx,dy,w,h) => {
        const f = new TmpFile(VirtualFile.fromBytes(makeTerrainTile(true), "probe01.ubn"));
        const img = f.getTile(1,0)!;
        img.extraX = img.x + dx; img.extraY = img.y + dy;
        const bitmap = new TmpDrawable().draw(img,60,30);
        expect([bitmap.width,bitmap.height]).toEqual([w,h]);
        const left = Math.min(0,dx), top = Math.min(0,dy);
        // Compare every pixel against a deliberately independent public-format diamond oracle.
        let marked = 0;
        for (let y=top; y<top+h; y++) for (let x=left; x<left+w; x++) {
            const span = y < 0 || y >= 30 ? 0 : (y < 15 ? y+1 : 29-y) * 4;
            const diamond = x >= (60-span)/2 && x < (60+span)/2;
            const marker = x >= dx && x < dx+8 && y >= dy && y < dy+6;
            if (marker) marked++;
            expect(bitmap.data[(y-top)*w+x-left]).toBe(marker ? 23 : diamond ? 19 : 0);
        }
        expect(marked).toBe(48);
    });
});
