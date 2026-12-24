import { Engine } from "../Engine";
import { StorageKey, type LocalPrefs } from "../../LocalPrefs";
import type { AudioSystem } from "./AudioSystem";
import { Music } from "./Music";
import { MusicSpecs } from "./MusicSpecs";

/** Build the menu and match player from the current installation and selected mod.
 * A loose soundtrack need not include the legacy preconverted music/ directory.
 */
export function createGameMusic(audio: AudioSystem, prefs: Pick<LocalPrefs, "getItem">): Music | undefined {
    if (!Engine.vfs) return;
    const specs = new MusicSpecs(Engine.getIni(Engine.getFileNameVariant("theme.ini")));
    if (!specs.getAll().length) return;
    const player = new Music({
        playMusicFile: async (file, repeat, ended) => {
            await audio.playMusicFile(file, repeat, ended);
            return true;
        },
        stopMusic: () => audio.stopMusic(),
    }, Engine.getThemes(), specs);
    const options = prefs.getItem(StorageKey.MusicOpts);
    if (options) {
        try { player.unserializeOptions(options); }
        catch (error) { console.warn("[Music] Could not read saved options", error); }
    }
    return player;
}
