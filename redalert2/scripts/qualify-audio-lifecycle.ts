// Technical, entirely silent browser regression of the real BAG→VFS→WAV→Web Audio path.
import assert from "node:assert/strict";
import { chromium } from "playwright";
const origin = new URL(process.env.RA2_PLAYTEST_URL ?? "http://127.0.0.1:4499/").origin;
if (!["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin).hostname)) throw Error("Require loopback");
const browser = await chromium.launch({ executablePath: process.env.RA2_CHROMIUM || undefined, args: ["--disable-gpu", "--renderer-process-limit=1", "--mute-audio"] });
try {
    const context = await browser.newContext({ serviceWorkers: "block" });
    let external = 0;
    const errors: string[] = [];
    await context.route("**/*", route => {
        const url = new URL(route.request().url());
        if (url.origin !== origin) { external++; return route.abort(); }
        if (url.pathname === "/__audio_lifecycle") return route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Silent technical fixture</title><button>Initialize audio</button>" });
        return route.continue();
    });
    await context.routeWebSocket("**/*", socket => { if (new URL(socket.url()).host !== new URL(origin).host) { external++; socket.close(); } else socket.connectToServer(); });
    const page = await context.newPage();
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
    await page.goto(origin + "/__audio_lifecycle");
    await page.evaluate(async () => {
        const { AudioBagFile } = await import("/src/data/AudioBagFile.ts");
        const { VirtualFile } = await import("/src/data/vfs/VirtualFile.ts");
        const { VirtualFileSystem } = await import("/src/data/vfs/VirtualFileSystem.ts");
        const { ResourceLayer } = await import("/src/data/vfs/ResourceLayer.ts");
        const { WavFile } = await import("/src/data/WavFile.ts");
        const { AudioSystem } = await import("/src/engine/sound/AudioSystem.ts");
        const { ChannelType } = await import("/src/engine/sound/ChannelType.ts");
        const bag = new AudioBagFile();
        const payload = new Uint8Array(2206);
        await bag.fromVirtualFile(VirtualFile.fromBytes(payload, "fixture.bag"), { entries: new Map([["silent.wav", { offset: 0, length: payload.length, sampleRate: 22050, flags: 2, chunkSize: 0 }]]) } as any);
        const vfs = new VirtualFileSystem(undefined as any, { info() {}, warn() {}, error() {} } as any);
        vfs.addArchive(bag, "fixture.bag", { layer: ResourceLayer.BaseGame, source: "fixture" });
        const file = vfs.openFile("SILENT.WAV");
        const wav = new WavFile(file);
        const data = wav.getData();
        const system = new AudioSystem({ onVolumeChange: { subscribe() {}, unsubscribe() {} }, getVolume: () => 1, isMuted: () => false, setMuted() {} });
        const check = (result: boolean, message: string) => { if (!result) throw Error(message); };
        const until = async (predicate: () => boolean, timeout = 5000) => {
            const end = performance.now() + timeout;
            while (!predicate()) { if (performance.now() >= end) throw Error("Timed out waiting for source lifecycle"); await new Promise(resolve => setTimeout(resolve, 10)); }
        };
        const result = new Promise(resolve => {
            document.querySelector("button")!.addEventListener("click", () => resolve((async () => {
                system.initialize();
                await system.resume();
                const runtime = system as any;
                const ctx = runtime.audioContext as AudioContext;
                const decode = ctx.decodeAudioData.bind(ctx);
                let decodes = 0, starts = 0, ends = 0, disconnects = 0;
                const disconnected = new WeakSet<AudioNode>();
                const originalDisconnect = AudioNode.prototype.disconnect;
                const createSource = ctx.createBufferSource.bind(ctx);
                ctx.decodeAudioData = ((bytes: ArrayBuffer) => { decodes++; return decode(bytes); }) as typeof ctx.decodeAudioData;
                ctx.createBufferSource = () => {
                    const source = createSource();
                    const start = source.start.bind(source);
                    source.start = (...args: Parameters<AudioBufferSourceNode["start"]>) => { starts++; start(...args); };
                    source.addEventListener("ended", () => ends++, { once: true });
                    return source;
                };
                AudioNode.prototype.disconnect = function(...args: any[]) {
                    if (!disconnected.has(this)) { disconnected.add(this); disconnects++; }
                    return (originalDisconnect as any).apply(this, args);
                };
                const audio = { getData: () => data, asFile: () => file.asFile("audio/wav") };
                try {
                    const handles = Array.from({ length: 12 }, () => system.playWavFile(audio, ChannelType.Effect, 0));
                    await until(() => starts === 12 && ends === 12 && runtime.soundsPlaying.size === 0);
                    check(decodes === 1, "pending decodes not coalesced");
                    check(handles.every(handle => !handle.isPlaying()), "naturally ended handle still playing");
                    check(data.byteLength > 44, "browser detached original WAV source");
                    for (let batch = 0; batch < 19; batch++) {
                        const count = (batch + 2) * 12;
                        const group = Array.from({ length: 12 }, () => system.playWavFile(audio, ChannelType.Effect, 0));
                        await until(() => ends === count && runtime.soundsPlaying.size === 0);
                        check(group.every(handle => !handle.isPlaying()), "natural completion retained playback handles");
                    }
                    check(starts === 240 && ends === 240 && disconnects === 720 && decodes === 1, "effect graph release count mismatch");
                    const stop = system.playWavFile(audio, ChannelType.Effect, 0, 0, 1, 1, true);
                    stop.stop();
                    check(!stop.isPlaying() && runtime.soundsPlaying.size === 0 && disconnects === 723, "explicit stop did not release graph");
                    const dispose = system.playWavFile(audio, ChannelType.Effect, 0, 0, 1, 1, true);
                    system.dispose();
                    check(!dispose.isPlaying() && runtime.soundsPlaying.size === 0 && disconnects === 726, "dispose did not release effect graph");
                    check(data.byteLength > 44 && runtime.audioBufferCache.size === 0 && runtime.pendingAudioBuffers.size === 0, "dispose retained decoded cache or detached source");
                    const disconnectedEdges = disconnects;
                    // Exercise grouped effects in an actual replacement context as well.
                    system.initialize();
                    await system.resume();
                    const sequence = system.playWavSequence([audio, audio], ChannelType.Effect, 0);
                    const finite = system.playWavLoop([audio], ChannelType.Effect, 0, 0, undefined, 1, false, false, 2);
                    await until(() => !sequence.isPlaying() && !finite.isPlaying() && runtime.soundsPlaying.size === 0);
                    check(runtime.activeAudioGroups.size === 0, "finished audio groups retained");
                    const loop = system.playWavLoop([audio, audio, audio], ChannelType.Effect, 0, 0, undefined, 1, true, true);
                    await until(() => runtime.soundsPlaying.size >= 3);
                    system.dispose();
                    check(!loop.isPlaying() && runtime.activeAudioGroups.size === 0 && runtime.soundsPlaying.size === 0, "active looping scheduler was not cancelled");
                    system.initialize();
                    await system.resume();
                    await new Promise(resolve => setTimeout(resolve, 200));
                    check(runtime.soundsPlaying.size === 0, "old ended callback scheduled a new context source");
                    return { naturalStarts: 240, naturalEnds: 240, disconnectedEdges, decodes, groupedCompletionAndShutdown: true };
                } finally { AudioNode.prototype.disconnect = originalDisconnect; system.dispose(); }
            })()), { once: true });
        });
        (window as any).__audioGate = result;
    });
    await page.getByRole("button", {name: "Initialize audio"}).click();
    const result = await page.evaluate(() => Promise.race([
        (window as any).__audioGate,
        new Promise((_, reject) => setTimeout(() => reject(Error("Audio lifecycle gate timed out")), 45000)),
    ]));
    assert.equal(external, 0, "external requests");
    assert.deepEqual(errors, [], "browser page or decoder errors");
    console.log("PASS: silent decoded BAG member lifecycle", JSON.stringify(result));
} finally { await browser.close(); }
