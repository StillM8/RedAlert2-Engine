import { ChannelType } from "./ChannelType";
interface EvaSpec {
    sound: string;
    priority: number;
    queue?: boolean;
}
type EvaSequence = EvaSpec[];
interface EvaSpecs {
    getSpec(name: string): EvaSpec | undefined;
}
interface Sound {
    getWavFile(name: string): any;
    audioSystem: {
        playWavFile(file: any, channel: ChannelType): any;
    };
}
interface Renderer {
    onFrame: {
        subscribe(handler: (time: number) => void): void;
        unsubscribe(handler: (time: number) => void): void;
    };
}
export class Eva {
    private evaSpecs: EvaSpecs;
    private sound: Sound;
    private renderer: Renderer;
    private evaWaitingList: EvaSequence[] = [];
    private lastEvaEventBySpec = new Map<EvaSpec, number>();
    private currentEvaPlaying?: any;
    private currentSequence?: EvaSequence;
    constructor(evaSpecs: EvaSpecs, sound: Sound, renderer: Renderer) {
        this.evaSpecs = evaSpecs;
        this.sound = sound;
        this.renderer = renderer;
    }
    private handleFrame = (time: number): void => {
        if (this.currentEvaPlaying?.isPlaying()) {
            this.evaWaitingList = this.evaWaitingList.filter((sequence) =>
                sequence.some((eva) => eva.queue));
        }
        else {
            this.currentEvaPlaying = undefined;
            let nextEva = this.currentSequence?.shift();
            while (nextEva && time - (this.lastEvaEventBySpec.get(nextEva) || 0) < 5000) {
                nextEva = this.currentSequence?.shift();
            }
            if (!this.currentSequence?.length) {
                this.currentSequence = undefined;
            }
            if (!nextEva) {
                this.evaWaitingList.sort((a, b) => b[0].priority - a[0].priority);
                this.evaWaitingList = this.evaWaitingList.filter((sequence) =>
                    sequence.some((eva) => time - (this.lastEvaEventBySpec.get(eva) || 0) >= 5000));
                if (this.evaWaitingList.length) {
                    const nextSequence = this.evaWaitingList.shift()!;
                    nextEva = nextSequence.shift();
                    this.currentSequence = nextSequence.length ? nextSequence : undefined;
                }
            }
            if (nextEva) {
                const wavFile = this.sound.getWavFile(nextEva.sound);
                if (wavFile) {
                    this.currentEvaPlaying = this.sound.audioSystem.playWavFile(wavFile, ChannelType.Voice);
                    this.lastEvaEventBySpec.set(nextEva, time);
                }
            }
        }
    };
    init(): void {
        this.renderer.onFrame.subscribe(this.handleFrame);
    }
    dispose(): void {
        this.renderer.onFrame.unsubscribe(this.handleFrame);
        this.currentEvaPlaying?.stop();
    }
    play(name: string, queue: boolean = false): void {
        let spec = this.evaSpecs.getSpec(name);
        if (spec) {
            if (queue) {
                spec = { ...spec, queue: true };
            }
            this.evaWaitingList.push([spec]);
        }
        else {
            console.warn(`No EVA with name ${name} was found. Skipping.`);
        }
    }
    playSequence(names: readonly string[], queue = false): void {
        const sequence: EvaSequence = [];
        for (const name of names) {
            let spec = this.evaSpecs.getSpec(name);
            if (!spec) {
                console.warn(`No EVA with name ${name} was found. Skipping.`);
                continue;
            }
            if (queue) {
                spec = { ...spec, queue: true };
            }
            sequence.push(spec);
        }
        if (sequence.length) {
            this.evaWaitingList.push(sequence);
        }
    }
}
