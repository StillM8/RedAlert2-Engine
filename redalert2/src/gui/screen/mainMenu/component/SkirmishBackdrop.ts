import { Palette } from "../../../../data/Palette";
import { ShpFile } from "../../../../data/ShpFile";
import type { VirtualFileSystem } from "../../../../data/vfs/VirtualFileSystem";
import type { GameProfileId } from "../../../../engine/GameProfile";

export const YR_SKIRMISH_BACKDROP = "mnscrnlcoopgamesetup.shp";
export const YR_SKIRMISH_PALETTE = "mnscrnlcoopgamesetup.pal";

type Artwork = { image: ShpFile; palette: Palette };
type Geometry = Pick<ShpFile, "width" | "height">;

/**
 * The stock YR skirmish dialog uses a distinct image and palette from ntrlmd.mix.
 * This optional pair must never recolor the default shell, replace a selected
 * mod's art, or change the size of the existing main menu controls.
 */
export function resolveSkirmishBackdrop(
    profile: GameProfileId,
    mod: string | undefined,
    geometry: Geometry,
    vfs: Pick<VirtualFileSystem, "fileExists" | "openFile"> | undefined,
): Artwork | undefined {
    if (profile !== "yr" || mod || !vfs) return;
    try {
        if (!vfs.fileExists(YR_SKIRMISH_BACKDROP) || !vfs.fileExists(YR_SKIRMISH_PALETTE)) return;
        const shp = vfs.openFile(YR_SKIRMISH_BACKDROP);
        const pal = vfs.openFile(YR_SKIRMISH_PALETTE);
        const bytes = shp.getBytes();
        const colors = pal.getBytes();
        // Avoid invoking the tolerant general SHP decoder on invalid/huge
        // dimensions. A static screen is exactly one frame of the shell size.
        if (!validStaticScreen(bytes, geometry) || colors.length !== 768 ||
            colors.some((component) => component > 63)) return;
        const image = ShpFile.fromVirtualFile(shp);
        const palette = Palette.fromVirtualFile(pal);
        if (image.numImages !== 1 || image.images.length !== 1 ||
            image.getImage(0).imageData.length !== geometry.width * geometry.height ||
            !image.getImage(0).imageData.some((index) => index !== 0) ||
            palette.size !== 256 || !palette.colors.some(({ r, g, b }) => r || g || b)) return;
        return { image, palette };
    }
    catch (error) {
        console.warn("[MainMenu] Optional Yuri skirmish artwork unavailable; retaining the default shell", error);
        return;
    }
}

/** Validate frame and row bounds before the regular retail SHP decoder. */
function validStaticScreen(data: Uint8Array, { width, height }: Geometry): boolean {
    if (!Number.isInteger(width) || !Number.isInteger(height) ||
        width <= 0 || height <= 0 || width > 2048 || height > 2048 ||
        data.length < 32) return false;
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    // TS SHP header, single full-screen frame at origin: no cropped,
    // animated, or shifted frame may displace the existing form.
    if (view.getUint16(0, true) !== 0 || view.getUint16(2, true) !== width ||
        view.getUint16(4, true) !== height || view.getUint16(6, true) !== 1 ||
        view.getInt16(8, true) !== 0 || view.getInt16(10, true) !== 0 ||
        view.getUint16(12, true) !== width || view.getUint16(14, true) !== height) return false;
    const type = view.getUint8(16);
    let offset = view.getInt32(28, true);
    if (offset < 32 || offset > data.length) return false;
    if (type <= 1) return data.length - offset >= width * height;
    if (type !== 2 && type !== 3) return false;
    for (let row = 0; row < height; row++) {
        if (offset + 2 > data.length) return false;
        const length = view.getUint16(offset, true);
        if (length < 2 || offset + length > data.length) return false;
        if (type === 2 && length !== width + 2) return false;
        if (type === 3) {
            let p = offset + 2;
            let expanded = 0;
            const end = offset + length;
            while (p < end) {
                if (data[p++] !== 0) expanded++;
                else {
                    if (p >= end || data[p] === 0) return false;
                    expanded += data[p++];
                }
                if (expanded > width) return false;
            }
        }
        offset += length;
    }
    return true;
}
