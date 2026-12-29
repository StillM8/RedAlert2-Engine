export class InternalPlaybackHandle {
    private playing: boolean = true;
    private isLoop: boolean = false;
    public stopRequested: boolean = false;
    private sourceNode?: AudioBufferSourceNode;
    private gainNode?: GainNode;
    private panNode?: StereoPannerNode;
    private volumeRequested?: number;
    private panRequested?: number;
    private releaseGraph?: () => void;
    setNodes(sourceNode: AudioBufferSourceNode, gainNode: GainNode, panNode: StereoPannerNode, releaseGraph: () => void): void {
        this.sourceNode = sourceNode;
        this.gainNode = gainNode;
        this.panNode = panNode;
        this.releaseGraph = releaseGraph;
        if (this.stopRequested) {
            // The source has not yet started in this case.
            this.finish();
        }
        else {
            if (this.volumeRequested !== undefined) {
                gainNode.gain.value = this.volumeRequested;
            }
            if (this.panRequested !== undefined) {
                panNode.pan.value = this.panRequested;
            }
        }
    }
    isPlaying(): boolean {
        return this.playing;
    }
    finish(): void {
        this.playing = false;
        const release = this.releaseGraph;
        this.releaseGraph = undefined;
        this.sourceNode = undefined;
        this.gainNode = undefined;
        this.panNode = undefined;
        release?.();
    }
    stop(): void {
        this.stopRequested = true;
        try {
            this.sourceNode?.stop();
        }
        catch (error) {
            console.error(error);
        }
        finally {
            this.finish();
        }
    }
    setVolume(volume: number): void {
        if (this.gainNode) {
            this.gainNode.gain.value = volume;
        }
        else {
            this.volumeRequested = volume;
        }
    }
    setPan(pan: number): void {
        if (this.panNode) {
            this.panNode.pan.value = pan;
        }
        else {
            this.panRequested = pan;
        }
    }
}
