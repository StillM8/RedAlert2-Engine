import { GameSpeed } from "@/game/GameSpeed";
import { isProgressCount, StatefulTriggerCondition } from "@/game/trigger/TriggerCondition";

export class RandomDelayCondition extends StatefulTriggerCondition {
    private elapsedTicks = 0;
    private sampledPercent?: number;
    private timerTicks?: number;

    private setSample(percent: number | undefined): void {
        this.sampledPercent = percent;
        this.timerTicks = percent === undefined ? undefined :
            Math.floor((percent / 100) * Number(this.event.params[1])) * GameSpeed.BASE_TICKS_PER_SECOND;
    }

    check(context: any, events: any[]): boolean {
        if (this.sampledPercent === undefined) this.setSample(context.generateRandomInt(50, 150));
        return this.elapsedTicks++ >= this.timerTicks!;
    }

    // Store the actual sampled delay as the editor's percentage of the authored
    // duration. Recomputing its tick threshold is pure; never roll again on load.
    captureProgress() {
        return { elapsedTicks: this.elapsedTicks, sampledPercent: this.sampledPercent ?? null };
    }

    prepareProgressRestore(value: unknown): () => void {
        const { elapsedTicks, sampledPercent } = this.progressFields(value, "elapsedTicks", "sampledPercent");
        if (!isProgressCount(elapsedTicks) ||
            (sampledPercent !== null && (!isProgressCount(sampledPercent) || sampledPercent < 50 || sampledPercent > 150)) ||
            ((elapsedTicks === 0) !== (sampledPercent === null))) {
            return this.invalidProgress();
        }
        const percent = typeof sampledPercent === "number" ? sampledPercent : undefined;
        return () => {
            this.elapsedTicks = elapsedTicks;
            this.setSample(percent);
        };
    }

    reset(): void {
        this.setSample(undefined);
        this.elapsedTicks = 0;
    }
}
