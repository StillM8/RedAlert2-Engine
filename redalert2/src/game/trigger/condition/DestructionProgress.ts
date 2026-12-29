import { isProgressCount, StatefulTriggerCondition } from "@/game/trigger/TriggerCondition";

/** A death notification is transient; its satisfied objective remains true. */
export abstract class LatchedDestructionCondition extends StatefulTriggerCondition {
    protected allDestroyed = false;

    captureProgress() { return { allDestroyed: this.allDestroyed }; }

    prepareProgressRestore(value: unknown): () => void {
        const { allDestroyed } = this.progressFields(value, "allDestroyed");
        if (typeof allDestroyed !== "boolean") return this.invalidProgress();
        return () => { this.allDestroyed = allDestroyed; };
    }
}

export abstract class CountedDestructionCondition extends StatefulTriggerCondition {
    protected count = 0;

    captureProgress() { return { count: this.count }; }

    prepareProgressRestore(value: unknown): () => void {
        const { count } = this.progressFields(value, "count");
        if (!isProgressCount(count)) return this.invalidProgress();
        return () => { this.count = count; };
    }
}
