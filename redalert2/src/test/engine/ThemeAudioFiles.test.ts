import { expect, test } from "bun:test";
import { ThemeAudioFiles } from "@/engine/sound/ThemeAudioFiles";
import { Music, MusicType } from "@/engine/sound/Music";
import { VirtualFile } from "@/data/vfs/VirtualFile";
import { GAME_PROFILES } from "@/engine/GameProfile";
import { silentWaveFixture } from "../data/silentWaveFixture";

const fixture = silentWaveFixture(200);
const raw = VirtualFile.fromBytes(fixture, "probe.wav");
const vfs = { fileExists: (n:string) => n === "probe.wav", openFile: () => raw };
const mp3 = { asFile: () => new File([], "probe.mp3", {type:"audio/mpeg"}) };
const spec = { name:"Probe", sound:"Probe", normal:true, repeat:false };
const specs = { getAll: () => [spec], getSpec: () => spec };

test("mounted WAV overrides converted MP3, preserves PCM bytes, accepts optional WAV suffix", async () => {
    const calls:string[] = [];
    const files = new ThemeAudioFiles(vfs, {get:async n => { calls.push(n); return mp3; }});
    for (const name of ["PrObE", "PROBE.wav"]) {
        const f = (await files.get(name))!.asFile(); expect(f.type).toBe("audio/wav");
        expect(f.name).toBe("probe.wav");
        expect(new Uint8Array(await f.arrayBuffer())).toEqual(fixture);
    }
    expect(calls).toEqual([]);
    expect(await files.get("probe.mp3")).toBe(mp3);
    expect(await files.get("stock")).toBe(mp3);
    expect(calls).toEqual(["probe.mp3","stock.mp3"]);
    for (const n of ["../probe","a\\b","https://example.invalid", "", ".."]) expect(await files.get(n)).toBeUndefined();
    expect(calls.length).toBe(2);
});

test("a failed or empty playlist can be retried; jukebox selection works without starting a match", async () => {
    let attempts = 0;
    const adapter = { stopMusic: () => {}, playMusicFile: async () => ++attempts > 1 };
    const files = {get: async () => mp3};
    const music = new Music(adapter, files, specs);
    await music.play(MusicType.Normal); await music.play(MusicType.Normal);
    expect(attempts).toBe(2);
    const empty = new Music(adapter,files,{getAll:()=>[],getSpec:()=>undefined});
    await empty.play(MusicType.Normal); expect(empty.getCurrentPlaylistItem()).toBeUndefined();
    const menu = new Music(adapter,files,specs);
    await menu.selectPlaylistItem(menu.getPlaylist()[0]);
    expect(attempts).toBe(3); expect(menu.getCurrentPlaylistItem()).toBe(spec);
});

test("stopping while an imported source resolves cannot start stale playback", async () => {
    let resolve!: (f: typeof mp3) => void, calls = 0;
    const music = new Music({stopMusic:()=>{}, playMusicFile:async()=>{ calls++; return true; }},
        {get:()=>new Promise(r => {resolve=r;})},specs);
    const pending=music.play(MusicType.Normal); music.stopPlaying(); resolve(mp3); await pending;
    expect(calls).toBe(0);
});

test("use MO's theme index only if mounted; other YR mods keep their authored YR file", () => {
    const mo = GAME_PROFILES["mental-omega"];
    expect(mo.resolveCanonicalFile("theme.ini", n => n === "thememo.ini")).toBe("thememo.ini");
    expect(mo.resolveCanonicalFile("theme.ini", () => false)).toBe("thememd.ini");
    expect(GAME_PROFILES.yr.resolveCanonicalFile("theme.ini", () => true)).toBe("thememd.ini");
});
