import { ChannelType } from "./ChannelType";
import { CompositeDisposable } from "../../util/disposable/CompositeDisposable";
import { InternalPlaybackHandle } from "./InternalPlaybackHandle";
import { AudioLoop } from "./AudioLoop";
import { AudioSequence } from "./AudioSequence";
const SILENT_MP3 = "data:audio/mpeg;base64,/+MYxAAAAANIAUAAAASEEB/jwOFM/0MM/90b/+RhST//w4NFwOjf///PZu////9lns5GFDv//l9GlUIEEIAAAgIg8Ir/JGq3/+MYxDsLIj5QMYcoAP0dv9HIjUcH//yYSg+CIbkGP//8w0bLVjUP///3Z0x5QCAv/yLjwtGKTEFNRTMuOTeqqqqqqqqqqqqq/+MYxEkNmdJkUYc4AKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq";
interface Mixer {
    onVolumeChange: {
        subscribe(handler: (channel: ChannelType, mixer: Mixer) => void): void;
        unsubscribe(handler: (channel: ChannelType, mixer: Mixer) => void): void;
    };
    getVolume(channel: ChannelType): number;
    isMuted(channel: ChannelType): boolean;
    setMuted(channel: ChannelType, muted: boolean): void;
}
interface AudioFile {
    getData(): ArrayBuffer | Uint8Array;
    asFile(): File;
}
interface MusicState {
    source: MediaElementAudioSourceNode;
    playing: boolean;
    release?: () => void;
}
export class AudioSystem {
    private mixer: Mixer;
    private audioContext?: AudioContext;
    private channels = new Map<ChannelType, GainNode>();
    private audioBufferCache = new Map<AudioFile, AudioBuffer>();
    private pendingAudioBuffers = new Map<AudioFile, Promise<AudioBuffer>>();
    private disposables = new CompositeDisposable();
    private soundsPlaying = new Map<AudioBufferSourceNode, InternalPlaybackHandle>();
    private activeAudioGroups = new Set<AudioLoop | AudioSequence>();
    private musicState?: MusicState;
    private resumePromise?: Promise<void>;
    constructor(mixer: Mixer) {
        this.mixer = mixer;
    }
    private handleVolumeChange = (channel: ChannelType, mixer: Mixer): void => {
        this.getChannel(channel).gain.value = mixer.isMuted(channel)
            ? 0
            : mixer.getVolume(channel);
    };
    isInitialized(): boolean {
        return !!this.audioContext;
    }
    isSuspended(): boolean {
        return this.audioContext?.state !== "running";
    }
    initialize(): void {
        if (this.isInitialized())
            return;
        this.audioContext = new AudioContext();
        this.mixer.onVolumeChange.subscribe(this.handleVolumeChange);
        this.disposables.add(() => this.mixer.onVolumeChange.unsubscribe(this.handleVolumeChange));
        this.createChannels(this.audioContext, this.mixer);
    }
    async resume(): Promise<void> {
        if (!this.audioContext) {
            throw new Error("Can't resume audio system because it is not initialized");
        }
        if (this.audioContext.state === 'running') {
            return;
        }
        if (this.audioContext.state === 'closed') {
            throw new Error("Can't resume audio system because its AudioContext is closed");
        }
        if (!this.resumePromise) {
            const audioContext = this.audioContext;
            let resumePromise: Promise<void>;
            resumePromise = audioContext.resume()
                .then(() => console.log('[AudioSystem] AudioContext resumed successfully'))
                .finally(() => {
                    if (this.resumePromise === resumePromise) {
                        this.resumePromise = undefined;
                    }
                });
            this.resumePromise = resumePromise;
        }
        await this.resumePromise;
    }
    private requestResume(): void {
        if (this.isSuspended()) {
            // Autoplay policy may reject this until a user gesture. Playback
            // remains scheduled and the shell/UI can still perform its
            // explicit gesture-bound resume; this best-effort request also
            // covers contexts suspended after the initial menu boot.
            void this.resume().catch(() => { });
        }
    }
    dispose(): void {
        this.stopMusic();
        this.musicState = undefined;
        this.disposables.dispose();
        if (this.audioContext) {
            const ctx = this.audioContext;
            this.cancelAudioGroups();
            this.soundsPlaying.forEach((handle) => handle.stop());
            if (ctx.state !== 'closed') {
                try {
                    void ctx.close().catch(() => { });
                }
                catch {
                }
            }
            this.soundsPlaying.clear();
            this.audioBufferCache.clear();
            this.pendingAudioBuffers.clear();
            this.channels.clear();
            this.resumePromise = undefined;
            this.audioContext = undefined;
        }
    }
    private createChannels(audioContext: AudioContext, mixer: Mixer): void {
        const channelTypes = Object.keys(ChannelType)
            .map(Number)
            .filter((num) => !Number.isNaN(num));
        channelTypes.forEach((channelType) => {
            const gainNode = audioContext.createGain();
            gainNode.gain.value = mixer.getVolume(channelType);
            this.channels.set(channelType, gainNode);
        });
        const masterChannel = this.getChannel(ChannelType.Master);
        channelTypes.forEach((channelType) => {
            const channel = this.getChannel(channelType);
            if (channelType === ChannelType.Master) {
                channel.connect(audioContext.destination);
            }
            else if (channelType === ChannelType.Effect) {
                const compressor = audioContext.createDynamicsCompressor();
                channel.connect(compressor).connect(masterChannel);
            }
            else {
                channel.connect(masterChannel);
            }
        });
    }
    private getChannel(channelType: ChannelType): GainNode {
        if (!this.channels.has(channelType)) {
            throw new Error(`Sound channel "${channelType}" doesn't exist`);
        }
        return this.channels.get(channelType)!;
    }
    setMuted(muted: boolean): void {
        this.mixer.setMuted(ChannelType.Master, muted);
    }
    playWavFile(file: AudioFile, channel: ChannelType, volume: number = 1, pan: number = 0, delayMs: number = 0, rate: number = 1, loop: boolean = false): InternalPlaybackHandle {
        if (!this.isInitialized()) {
            throw new Error("Can't play audio file because audio system is not initialized");
        }
        this.requestResume();
        const startTime = this.audioContext!.currentTime + delayMs / 1000;
        this.removeSuspendedSounds();
        return this.playWavFileAtTime(file, channel, startTime, volume, pan, rate, loop);
    }
    private cancelAudioGroups(): void {
        this.activeAudioGroups.forEach((group) => group.cancel());
        this.activeAudioGroups.clear();
    }
    private removeSuspendedSounds(): void {
        if (this.isSuspended()) {
            this.cancelAudioGroups();
            this.soundsPlaying.forEach((handle) => handle.stop());
        }
    }
    playWavLoop(files: AudioFile[], channel: ChannelType, volume: number = 1, pan: number = 0, delayMs?: {
        min: number;
        max: number;
    }, rate: number = 1, attack: boolean = false, decay: boolean = false, loops: number = Number.POSITIVE_INFINITY): AudioLoop {
        if (!this.isInitialized()) {
            throw new Error("Can't play audio sequence because audio system is not initialized");
        }
        this.requestResume();
        const audioContext = this.audioContext!;
        this.removeSuspendedSounds();
        const audioLoop = new AudioLoop(audioContext, volume, pan, rate, delayMs, attack, decay, loops, (buffer, startTime, vol, p, r) => {
            const handle = new InternalPlaybackHandle();
            return {
                handle,
                source: this.playAudioBuffer(handle, buffer, channel, vol, p, startTime, r, false),
            };
        }, () => this.activeAudioGroups.delete(audioLoop));
        this.activeAudioGroups.add(audioLoop);
        Promise.all(files.map((file) => this.decodeFile(file, audioContext)))
            .then((buffers) => {
            if (!audioLoop.isPlaying()) return;
            if (this.audioContext === audioContext && audioContext.state !== "closed") audioLoop.setBuffers(buffers);
            else audioLoop.cancel();
        })
            .catch((error) => { audioLoop.cancel(); console.error(error); });
        audioLoop.start(audioContext.currentTime);
        return audioLoop;
    }
    playWavSequence(files: AudioFile[], channel: ChannelType, volume: number = 1, pan: number = 0, delayMs: number = 0, rate: number = 1): AudioSequence {
        if (!this.isInitialized()) {
            throw new Error("Can't play audio sequence because audio system is not initialized");
        }
        this.requestResume();
        const audioContext = this.audioContext!;
        this.removeSuspendedSounds();
        const audioSequence = new AudioSequence(audioContext, volume, pan, rate, delayMs, (buffer, startTime, vol, p, r) => {
            const handle = new InternalPlaybackHandle();
            return {
                handle,
                source: this.playAudioBuffer(handle, buffer, channel, vol, p, startTime, r, false),
            };
        }, () => this.activeAudioGroups.delete(audioSequence));
        this.activeAudioGroups.add(audioSequence);
        Promise.all(files.map((file) => this.decodeFile(file, audioContext)))
            .then((buffers) => {
            if (!audioSequence.isPlaying()) return;
            if (this.audioContext === audioContext && audioContext.state !== "closed") audioSequence.setBuffers(buffers);
            else audioSequence.cancel();
        })
            .catch((error) => { audioSequence.cancel(); console.error(error); });
        audioSequence.start(audioContext.currentTime);
        return audioSequence;
    }
    private async decodeFile(file: AudioFile, audioContext: AudioContext): Promise<AudioBuffer> {
        const cached = this.audioBufferCache.get(file);
        if (cached) return cached;
        const pending = this.pendingAudioBuffers.get(file);
        if (pending) return pending;
        const data = file.getData();
        // decodeAudioData may detach its input. Keep the file's own storage
        // intact so cache eviction/reinitialization can decode it again.
        const arrayBuffer = (data instanceof ArrayBuffer ? new Uint8Array(data) : data).slice().buffer;
        const decoding = audioContext.decodeAudioData(arrayBuffer).then((buffer) => {
            if (this.audioContext === audioContext && audioContext.state !== "closed") {
                if (this.audioBufferCache.size >= 100) {
                    this.audioBufferCache.delete(this.audioBufferCache.keys().next().value);
                }
                this.audioBufferCache.set(file, buffer);
            }
            return buffer;
        });
        this.pendingAudioBuffers.set(file, decoding);
        try {
            return await decoding;
        }
        finally {
            if (this.pendingAudioBuffers.get(file) === decoding) this.pendingAudioBuffers.delete(file);
        }
    }
    private playWavFileAtTime(file: AudioFile, channel: ChannelType, startTime: number, volume: number = 1, pan: number = 0, rate: number = 1, loop: boolean = false): InternalPlaybackHandle {
        if (!this.isInitialized()) {
            throw new Error("Can't play audio file because audio system is not initialized");
        }
        const audioContext = this.audioContext!;
        const handle = new InternalPlaybackHandle();
        const cachedBuffer = this.audioBufferCache.get(file);
        if (cachedBuffer) {
            this.playAudioBuffer(handle, cachedBuffer, channel, volume, pan, startTime, rate, loop);
        }
        else {
            void this.decodeFile(file, audioContext).then((buffer) => {
                if (!handle.stopRequested && this.audioContext === audioContext && audioContext.state !== "closed") {
                    this.playAudioBuffer(handle, buffer, channel, volume, pan, startTime, rate, loop);
                }
                else handle.finish();
            }).catch((error) => { handle.finish(); console.error("Failed to decode wav file", error); });
        }
        return handle;
    }
    private playAudioBuffer(handle: InternalPlaybackHandle, buffer: AudioBuffer, channel: ChannelType, volume: number, pan: number, startTime: number, rate: number, loop: boolean): AudioBufferSourceNode {
        const audioContext = this.audioContext!;
        const gainNode = audioContext.createGain();
        gainNode.gain.value = volume;
        const panNode = audioContext.createStereoPanner();
        panNode.pan.value = pan;
        const sourceNode = audioContext.createBufferSource();
        sourceNode.buffer = buffer;
        sourceNode.playbackRate.value = rate;
        sourceNode.loop = loop;
        const ended = () => handle.finish();
        const release = () => {
            sourceNode.removeEventListener("ended", ended);
            this.soundsPlaying.delete(sourceNode);
            // Release every edge we own, rather than leaving the browser to
            // collect panner/gain graphs while repeated short effects play.
            for (const node of [sourceNode, panNode, gainNode]) {
                try { node.disconnect(); }
                catch (error) { console.error(error); }
            }
        };
        handle.setNodes(sourceNode, gainNode, panNode, release);
        if (handle.stopRequested) return sourceNode;
        try {
            sourceNode.connect(panNode).connect(gainNode).connect(this.getChannel(channel));
            sourceNode.addEventListener("ended", ended, { once: true });
            this.soundsPlaying.set(sourceNode, handle);
            sourceNode.start(startTime);
        }
        catch (error) {
            handle.finish();
            throw error;
        }
        return sourceNode;
    }
    async initMusicLoop(): Promise<void> {
        if (!this.isInitialized()) {
            throw new Error("Can't initialize music loop because audio system is not initialized");
        }
        await this.resume();
        if (!this.musicState) {
            this.initMusicNode();
        }
    }
    async playMusicFile(file: Pick<AudioFile, "asFile">, repeat: boolean, onEnded?: () => void): Promise<void> {
        if (!this.isInitialized()) {
            throw new Error("Can't play audio file because audio system is not initialized");
        }
        this.removeSuspendedSounds();
        this.stopMusic();
        const musicState = this.musicState ?? this.initMusicNode();
        const audioElement = musicState.source.mediaElement;
        audioElement.loop = repeat;
        const objectUrl = URL.createObjectURL(file.asFile());
        const release = () => {
            if (musicState.release !== release) return;
            musicState.release = undefined;
            musicState.playing = false;
            audioElement.removeEventListener("ended", ended);
            audioElement.removeEventListener("error", release);
            URL.revokeObjectURL(objectUrl);
        };
        const ended = () => { release(); onEnded?.(); };
        musicState.release = release;
        audioElement.addEventListener("ended", ended);
        audioElement.addEventListener("error", release);
        try {
            audioElement.src = objectUrl;
            await audioElement.play();
            if (musicState.release === release) musicState.playing = true;
        } catch (error) {
            release();
            throw error;
        }
    }
    private initMusicNode(): MusicState {
        const audioContext = this.audioContext!;
        const gainNode = audioContext.createGain();
        gainNode.gain.value = 1;
        const panNode = audioContext.createStereoPanner();
        panNode.pan.value = 0;
        const audioElement = document.createElement("audio");
        audioElement.src = SILENT_MP3;
        audioElement.loop = true;
        const sourceNode = audioContext.createMediaElementSource(audioElement);
        this.musicState = { source: sourceNode, playing: false };
        sourceNode
            .connect(panNode)
            .connect(gainNode)
            .connect(this.getChannel(ChannelType.Music));
        return this.musicState;
    }
    stopMusic(): void {
        const state = this.musicState;
        if (!state?.release) return;
        state.release();
        state.source.mediaElement.pause();
        state.source.mediaElement.src = SILENT_MP3;
    }
}
