import { TriggerCondition } from "@/game/trigger/TriggerCondition";

export class TechTypeExistsCondition extends TriggerCondition {
    protected readonly minimum: number;
    private readonly reference: string | number | undefined;
    private cachedRules: object | undefined;
    private cachedType: any;

    constructor(event: any, trigger: any) {
        super(event, trigger);
        this.minimum = Number(event.params[1]);
        const raw = event.params[2];
        const text = typeof raw === "string" ? raw.trim() : "";
        this.reference = typeof raw === "number" ? raw : /^[+-]?\d+$/.test(text) ? Number(text) : text || undefined;
    }

    check(context: any, events: any[]): boolean {
        const count = this.count(context);
        return count !== undefined && count >= this.minimum;
    }

    private resolveType(rules: any): any {
        if (!rules || this.reference === undefined) return undefined;
        if (rules === this.cachedRules) return this.cachedType;
        this.cachedRules = rules;
        this.cachedType = undefined;
        if (typeof this.reference === "number") {
            // Numeric references use the global TechnoType index, never a type-local index.
            if (Number.isSafeInteger(this.reference) && this.reference >= 0) {
                try { this.cachedType = rules.getTechnoByIndex?.(this.reference); } catch { /* Unknown index. */ }
            }
        } else {
            // FinalAlert maps also encode the rule's actual internal ID in this slot.
            // Only techno categories count: terrain/animations of the same name cannot substitute.
            const name = this.reference.toLowerCase();
            let found: any;
            for (const registry of [rules.buildingRules, rules.infantryRules, rules.vehicleRules, rules.aircraftRules]) {
                for (const [id, candidate] of registry ?? []) {
                    if (typeof id !== "string" || id.toLowerCase() !== name) continue;
                    if (found !== undefined && found !== candidate) return undefined;
                    found = candidate;
                }
            }
            this.cachedType = found;
        }
        return this.cachedType;
    }

    protected count(context: any, owner?: any): number | undefined {
        const expected = this.resolveType(context.rules ?? context.game?.rules);
        // Unknown/ambiguous types are not proof that a known object was lost.
        // In particular, do not arm a mission failure from an unresolved name.
        if (!expected) return undefined;
        return this.objects(context).filter((object: any) =>
            object.rules === expected && (owner === undefined || object.owner === owner)).length;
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
