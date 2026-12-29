import { Engine } from "../Engine";
import type { VirtualFileSystem } from "../../data/vfs/VirtualFileSystem";
/** Keyboard preferences have a separate reader. Theme INIs are normal mod overlays. */
export async function mountStandaloneGameResources(vfs: VirtualFileSystem): Promise<void> {
    await vfs.loadStandaloneFiles({ exclude: [Engine.getFileNameVariant("keyboard.ini")] });
}
