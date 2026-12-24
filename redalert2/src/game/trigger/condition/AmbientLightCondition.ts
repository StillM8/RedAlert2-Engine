import { StatefulTriggerCondition } from "@/game/trigger/TriggerCondition";

export class AmbientLightCondition extends StatefulTriggerCondition {
    private previousAmbient?: number;

    constructor(
        event: any,
        trigger: any,
        private readonly direction: "below" | "above",
    ) {
        super(event, trigger);
        this.threshold = Number(event.params[1]) / 100;
    }

    private readonly threshold: number;

    captureProgress() { return { previousAmbient: this.previousAmbient ?? null }; }

    prepareProgressRestore(value: unknown): () => void {
        const { previousAmbient } = this.progressFields(value, "previousAmbient");
        if (previousAmbient !== null && (typeof previousAmbient !== "number" || !Number.isFinite(previousAmbient))) {
            return this.invalidProgress();
        }
        const ambient = typeof previousAmbient === "number" ? previousAmbient : undefined;
        return () => { this.previousAmbient = ambient; };
    }

    check(context: any, events: any[]): boolean {
        const previousAmbient = this.previousAmbient;
        const currentAmbient = context.mapLightingTrait.getAmbient().ambient;
        this.previousAmbient = currentAmbient;
        return previousAmbient !== undefined &&
            previousAmbient !== currentAmbient &&
            (this.direction === "above"
                ? currentAmbient >= this.threshold && previousAmbient < this.threshold
                : currentAmbient <= this.threshold && previousAmbient > this.threshold);
    }
}
