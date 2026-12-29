import { GameSpeed } from "@/game/GameSpeed";
import { isProgressCount, StatefulTriggerCondition } from "@/game/trigger/TriggerCondition";
export class ElapsedTimeCondition extends StatefulTriggerCondition {
    private elapsedTicks: number;
    private timerTicks: number;
    constructor(event: any, trigger: any) {
        super(event, trigger);
        this.elapsedTicks = 0;
        this.timerTicks = Number(this.event.params[1]) * GameSpeed.BASE_TICKS_PER_SECOND;
    }
    check(context: any, events: any[]): boolean {
        return this.elapsedTicks++ >= this.timerTicks;
    }
    captureProgress() { return { elapsedTicks: this.elapsedTicks }; }

    prepareProgressRestore(value: unknown): () => void {
        const { elapsedTicks } = this.progressFields(value, "elapsedTicks");
        if (!isProgressCount(elapsedTicks)) return this.invalidProgress();
        return () => { this.elapsedTicks = elapsedTicks; };
    }

    reset(): void {
        this.elapsedTicks = 0;
    }
}
