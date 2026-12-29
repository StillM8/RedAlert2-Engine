// Browser-only fixture. Uses the mounted OPFS, actual GUI jukebox and audio stack;
// every sample of both duration markers is digital silence.
import React from "react";
import { createRoot } from "react-dom/client";
import { Engine } from "../src/engine/Engine";
import { createGameMusic } from "../src/engine/sound/GameMusic";
import { AudioSystem } from "../src/engine/sound/AudioSystem";
import { MusicJukebox } from "../src/gui/screen/options/component/MusicJukebox";
import { mountStandaloneGameResources } from "../src/engine/gameRes/mountStandaloneGameResources";
import { silentWaveFixture } from "../src/test/data/silentWaveFixture";
import { GAME_PROFILES } from "../src/engine/GameProfile";

async function write(dir:FileSystemDirectoryHandle, name:string, bytes:Uint8Array | string) {
    const h=await dir.getFileHandle(name,{create:true}); const writer=await h.createWritable();
    await writer.write(typeof bytes === "string" ? bytes : new Uint8Array(bytes)); await writer.close();
}
export async function openGate(state: "base"|"overlay"|"restore") {
    const opfs = await navigator.storage.getDirectory();
    const base = await opfs.getDirectoryHandle("base",{create:true});
    const mod = await opfs.getDirectoryHandle("overlay",{create:true});
    const theme=(name:string)=>`[Themes]\n0=Marker\n[Marker]\nName=${name}\nSound=Probe\nNormal=yes\nRepeat=yes\n`;
    if(state === "base") {
        await write(base, "THEME.INI", theme("Base marker"));
        await write(base, "Probe.WAV", silentWaveFixture(4_000)); // 0.5 s
        await write(mod, "THEME.INI", theme("Overlay marker"));
        await write(mod, "Probe.WAV", silentWaveFixture(8_000)); // 1 s
    }
    const rfs=await Engine.initRfs(base);
    if(state === "overlay") rfs.addDirectoryHandle(mod);
    const vfs=await Engine.initVfs(rfs,console,GAME_PROFILES.ra2);
    await mountStandaloneGameResources(vfs);
    if(await rfs.containsEntry("music")) throw new Error("unexpected converted music directory");
    const audio = new AudioSystem({onVolumeChange:{subscribe(){},unsubscribe(){}},getVolume:()=>0,isMuted:()=>true,setMuted(){}});
    audio.initialize();
    const music = createGameMusic(audio,{getItem:()=>undefined});
    if(!music) throw new Error("GUI failed to initialize the imported theme");
    createRoot(document.querySelector("#root")!).render(
        <MusicJukebox music={music as any} strings={{get:(s:string)=>s}}/>);
    const media=()=>((audio as any).musicState?.source.mediaElement as HTMLAudioElement | undefined);
    return { probe:()=>({t:media()?.currentTime || 0, dur:media()?.duration, paused:media()?.paused, src:media()?.currentSrc}) };
}
