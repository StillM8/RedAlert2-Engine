import { TriggerCondition } from "@/game/trigger/TriggerCondition";

export class TechTypeExistsCondition extends TriggerCondition {
    protected readonly minimum: number;
    protected readonly objectIndex: number;

    constructor(event: any, trigger: any) {
        super(event, trigger);
        this.minimum = Number(event.params[1]);
        this.objectIndex = Number(event.params[2]);
    }

    check(context: any, events: any[]): boolean {
        return this.count(context) >= this.minimum;
    }

    protected count(context: any, owner?: any): number {
        const rules = context.rules ?? context.game?.rules;
        if (!Number.isSafeInteger(this.objectIndex) || !rules?.getTechnoByIndex) {
            return 0;
        }
        try {
            const expectedType = rules.getTechnoByIndex(this.objectIndex);
            return this.objects(context).filter((object: any) =>
                object.rules === expectedType &&
                (owner === undefined || object.owner === owner)).length;
        }
        catch {
            // Trigger techno IDs are global. An unknown ID must not alias a
            // different category's ObjectRules.index.
            return 0;
        }
    }

    protected objects(context: any): any[] {
        const objects = context.getWorld?.()?.getAllObjects?.() ??
            context.world?.getAllObjects?.() ??
            [];
        if (objects.length) {
            return objects;
        }
        return (context.getAllPlayers?.() ?? context.playerList?.getAll?.() ?? [])
            .flatMap((player: any) => player.getOwnedObjects?.(true) ?? []);
    }
}
