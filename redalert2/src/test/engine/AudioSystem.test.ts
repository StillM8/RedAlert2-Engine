import { describe, expect, test } from "bun:test";
import { AudioSystem } from "@/engine/sound/AudioSystem";
import { ChannelType } from "@/engine/sound/ChannelType";
import { InternalPlaybackHandle } from "@/engine/sound/InternalPlaybackHandle";

class FakeAudioNode {
    gain = { value: 0 };
    pan = { value: 0 };
    buffer: unknown;
    playbackRate = { value: 1 };
    loop = false;
    connections = new Set<FakeAudioNode>();
    disconnectCalls = 0;
    stopCalls = 0;
    failStart = false;
    endedListeners = new Set<() => void>();

    connect(target: FakeAudioNode): FakeAudioNode {
        this.connections.add(target);
        return target;
    }
    disconnect(): void { this.disconnectCalls++; this.connections.clear(); }
    addEventListener(event: string, handler: () => void): void { if (event === "ended") this.endedListeners.add(handler); }
    removeEventListener(event: string, handler: () => void): void { if (event === "ended") this.endedListeners.delete(handler); }
    end(): void { [...this.endedListeners].forEach((fn) => fn()); }
    start(): void { if (this.failStart) throw new Error("failed to start fixture source"); }
    stop(): void { this.stopCalls++; }
}

class FakeAudioContext {
    state: AudioContextState = "suspended";
    currentTime = 0;
    resumeCalls = 0;
    destination = new FakeAudioNode();
    sources: FakeAudioNode[] = [];
    gains: FakeAudioNode[] = [];
    panners: FakeAudioNode[] = [];
    failStart = false;
    decodeCalls = 0;
    decodedInput?: ArrayBuffer;
    decodeGate?: Promise<{ duration: number }>;

    async resume(): Promise<void> {
        this.resumeCalls++;
        this.state = "running";
    }

    async close(): Promise<void> {
        this.state = "closed";
    }

    createGain(): FakeAudioNode {
        const node = new FakeAudioNode(); this.gains.push(node); return node;
    }

    createDynamicsCompressor(): FakeAudioNode {
        return new FakeAudioNode();
    }

    createStereoPanner(): FakeAudioNode {
        const node = new FakeAudioNode(); this.panners.push(node); return node;
    }

    createBufferSource(): FakeAudioNode {
        const node = new FakeAudioNode(); node.failStart = this.failStart; this.sources.push(node); return node;
    }

    async decodeAudioData(data: ArrayBuffer): Promise<{ duration: number }> {
        this.decodeCalls++;
        this.decodedInput = data;
        return this.decodeGate ?? { duration: 1 };
    }
}

describe("AudioSystem lifecycle", () => {
    test("resumes suspended audio even when music is not initialized", async () => {
        const originalAudioContext = (globalThis as any).AudioContext;
        (globalThis as any).AudioContext = FakeAudioContext;
        const mixer = {
            onVolumeChange: {
                subscribe: () => undefined,
                unsubscribe: () => undefined,
            },
            getVolume: () => 1,
            isMuted: () => false,
        };
        try {
            const audioSystem = new AudioSystem(mixer as any);
            audioSystem.initialize();
            const audioContext = (audioSystem as any).audioContext as FakeAudioContext;

            expect(audioSystem.isSuspended()).toBe(true);
            await audioSystem.resume();
            await audioSystem.resume();

            expect(audioSystem.isSuspended()).toBe(false);
            expect(audioContext.resumeCalls).toBe(1);
            audioSystem.dispose();
        }
        finally {
            (globalThis as any).AudioContext = originalAudioContext;
        }
    });

    test("requests a suspended-context resume when playback starts", async () => {
        const originalAudioContext = (globalThis as any).AudioContext;
        (globalThis as any).AudioContext = FakeAudioContext;
        const mixer = {
            onVolumeChange: {
                subscribe: () => undefined,
                unsubscribe: () => undefined,
            },
            getVolume: () => 1,
            isMuted: () => false,
        };
        try {
            const audioSystem = new AudioSystem(mixer as any);
            audioSystem.initialize();
            audioSystem.playWavFile({
                getData: () => new ArrayBuffer(4),
                asFile: () => new File([], "test.wav"),
            }, ChannelType.Voice);
            await Promise.resolve();
            await Promise.resolve();

            const audioContext = (audioSystem as any).audioContext as FakeAudioContext;
            expect(audioContext.resumeCalls).toBe(1);
            audioSystem.dispose();
        }
        finally {
            (globalThis as any).AudioContext = originalAudioContext;
        }
    });
});

const testMixer = {onVolumeChange:{subscribe(){},unsubscribe(){}},getVolume:()=>1,isMuted:()=>false,setMuted(){}};
async function withGraph(fn: (system: AudioSystem, context: FakeAudioContext) => Promise<void> | void) {
    const old = (globalThis as any).AudioContext;
    (globalThis as any).AudioContext = FakeAudioContext;
    const system = new AudioSystem(testMixer);
    try {
        system.initialize();
        await system.resume();
        await fn(system, (system as any).audioContext);
    } finally { system.dispose(); (globalThis as any).AudioContext = old; }
}
function playTestGraph(system: AudioSystem) {
    const handle = new InternalPlaybackHandle();
    const source = (system as any).playAudioBuffer(handle, {duration: 0.03}, ChannelType.CreditTicks, 1, 0, 0, 1, false) as FakeAudioNode;
    return {handle,source};
}
function expectReleased(source: FakeAudioNode, context: FakeAudioContext) {
    const pan = context.panners.at(-1)!;
    const gain = context.gains.at(-1)!;
    for (const node of [source,pan,gain]) {
        expect(node.connections.size).toBe(0);
        expect(node.disconnectCalls).toBe(1);
    }
    expect(source.endedListeners.size).toBe(0);
}
describe("short sound graph ownership", () => {
    test("natural completion releases each source, panner and gain, and stop is idempotent", () => withGraph((system,context)=>{
        for(let i=0;i<240;i++) {
            const {handle,source}=playTestGraph(system);
            expect(handle.isPlaying()).toBe(true);
            source.end();
            expect(handle.isPlaying()).toBe(false);
            handle.stop();
            expect(source.stopCalls).toBe(0);
            expectReleased(source,context);
        }
        expect((system as any).soundsPlaying.size).toBe(0);
    }));
    test("explicit stop releases graph once; disposing active sources releases them too", () => withGraph((system,context)=>{
        const first=playTestGraph(system);
        first.handle.stop();
        first.handle.stop();
        expect(first.source.stopCalls).toBe(1);
        expectReleased(first.source,context);
        const active=playTestGraph(system);
        system.dispose();
        expect(active.handle.isPlaying()).toBe(false);
        expectReleased(active.source,context);
        expect(context.state).toBe("closed");
    }));
    test("start failure releases graph and records no active source", () => withGraph((system,context)=>{
        context.failStart=true;
        expect(()=>playTestGraph(system)).toThrow("failed to start");
        expectReleased(context.sources.at(-1)!,context);
        expect((system as any).soundsPlaying.size).toBe(0);
    }));
    test("simultaneous requests decode once, preserve bytes and never resurrect a stopped/disposed graph", () => withGraph(async(system,context)=>{
        let complete!: (buffer:{duration:number})=>void;
        context.decodeGate=new Promise(resolve=>{complete=resolve;});
        const bytes=new Uint8Array([1,2,3,4]).buffer;
        const file={getData:()=>bytes,asFile:()=>new File([],"technical.wav")};
        const first=system.playWavFile(file,ChannelType.CreditTicks);
        const second=system.playWavFile(file,ChannelType.CreditTicks);
        expect(context.decodeCalls).toBe(1);
        expect(context.decodedInput).not.toBe(bytes);
        first.stop();
        system.dispose();
        complete({duration:0.03});
        for(let i=0;i<10;i++) await Promise.resolve();
        expect(first.isPlaying()).toBe(false);
        expect(second.isPlaying()).toBe(false);
        expect(context.sources.length).toBe(0);
        expect(new Uint8Array(bytes)).toEqual(new Uint8Array([1,2,3,4]));
    }));
});

describe("grouped effect graph ownership", () => {
    const file = { getData: () => new Uint8Array(4), asFile: () => new File([], "technical.wav") };
    const flush = async () => { for (let i = 0; i < 16; i++) await Promise.resolve(); };
    test("dispose cancels active loops without a decay tail and blocks late end callbacks in replacement context", () => withGraph(async (system, context) => {
        const loop = system.playWavLoop([file, file, file], ChannelType.Effect, 1, 0, undefined, 1, true, true);
        const sequence = system.playWavSequence([file, file], ChannelType.Effect);
        await flush();
        expect(loop.isPlaying()).toBe(true);
        expect(sequence.isPlaying()).toBe(true);
        const oldSources = [...context.sources];
        expect(oldSources.length).toBeGreaterThan(3);
        system.dispose();
        expect(loop.isPlaying()).toBe(false);
        expect(sequence.isPlaying()).toBe(false);
        expect(context.sources).toEqual(oldSources); // no decay graph created on shutdown
        expect(oldSources.every(source => source.stopCalls === 1 && source.connections.size === 0)).toBe(true);
        system.initialize();
        await system.resume();
        const replacement = (system as any).audioContext as FakeAudioContext;
        context.currentTime = 999;
        for (const source of oldSources) source.end();
        expect(replacement.sources).toHaveLength(0);
        expect((system as any).activeAudioGroups.size).toBe(0);
    }));
    test("disposal while decoding cancels pending groups, never scheduling stale buffers", () => withGraph(async (system, context) => {
        let resolve!: (buffer: { duration: number }) => void;
        context.decodeGate = new Promise(complete => { resolve = complete; });
        const loop = system.playWavLoop([file], ChannelType.Effect);
        const sequence = system.playWavSequence([file], ChannelType.Effect);
        system.dispose();
        expect(loop.isPlaying()).toBe(false);
        expect(sequence.isPlaying()).toBe(false);
        resolve({duration: 1});
        await flush();
        expect(context.sources).toHaveLength(0);
        expect((system as any).activeAudioGroups.size).toBe(0);
    }));
    test("ordinary completion and player stop unregister groups; ordinary decay stop remains intact", () => withGraph(async (system, context) => {
        const sequence = system.playWavSequence([file], ChannelType.Effect);
        const loop = system.playWavLoop([file], ChannelType.Effect, 1, 0, undefined, 1, false, false, 1);
        await flush();
        expect((system as any).activeAudioGroups.size).toBe(2);
        // An ended event can arrive exactly at the calculated end time.
        context.currentTime = 1;
        for (const source of [...context.sources]) source.end();
        expect(sequence.isPlaying()).toBe(false);
        expect(loop.isPlaying()).toBe(false);
        expect((system as any).activeAudioGroups.size).toBe(0);
        const decay = system.playWavLoop([file, file, file], ChannelType.Effect, 1, 0, undefined, 1, true, true);
        await flush();
        const before = context.sources.length;
        decay.stop();
        expect(decay.isPlaying()).toBe(false);
        expect(context.sources).toHaveLength(before + 1); // ordinary stop schedules a tail
        expect((system as any).activeAudioGroups.size).toBe(0);
        system.dispose();
        expect(context.sources).toHaveLength(before + 1);
    }));
});
