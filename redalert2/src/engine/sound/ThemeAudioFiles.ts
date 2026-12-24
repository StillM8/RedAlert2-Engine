import type { VirtualFileSystem } from "../../data/vfs/VirtualFileSystem";
import { WavFile } from "../../data/WavFile";

export interface ThemeFile { asFile(): File }

/** Resolve the Sound= leaf against the mounted game/mod before the imported
 * retail MP3 cache. No network URLs or soundtrack files ship with the engine.
 */
export class ThemeAudioFiles {
    constructor(
        private readonly vfs: Pick<VirtualFileSystem, "fileExists" | "openFile"> | undefined,
        private readonly converted: { get(name: string): Promise<ThemeFile | undefined> },
    ) {}

    async get(sound: string): Promise<ThemeFile | undefined> {
        const name = sound.trim().toLowerCase();
        if (!name || /[/:\\\x00-\x1f]/.test(name) || name === "." || name === "..") return;
        const base = name.replace(/\.(?:wav|mp3)$/i, "");
        if (!base) return;
        const wav = base + ".wav";
        if (!name.endsWith(".mp3") && this.vfs?.fileExists(wav)) {
            const source = this.vfs.openFile(wav);
            return { asFile: () => {
                const file = new WavFile(source);
                // Browsers differ on IMA ADPCM; feed decoded PCM in that case.
                const bytes = file.isRawImaAdpcm() ? file.getData() : file.getRawData()!;
                return new File([new Uint8Array(bytes)], wav, { type: "audio/wav" });
            } };
        }
        return this.converted.get(base + ".mp3");
    }
}
