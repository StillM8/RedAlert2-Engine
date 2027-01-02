import { stockCampaignNavyCleared, stockCampaignNavyClearedWitness, type StockCampaignNavyClearedWitness } from "@/game/rules/YrStockCampaignNavyClearedPolicy";
import { ObjectType } from "@/engine/type/ObjectType";
import { EventType } from "@/game/event/EventType";
import { resolveHousePlayer } from "@/game/trigger/HouseReference";
import { LatchedDestructionCondition } from "@/game/trigger/condition/DestructionProgress";

export class DestroyedAllUnitsNavalCondition extends LatchedDestructionCondition {
    private readonly houseReference: unknown;
    private standingWitness?: StockCampaignNavyClearedWitness;

    constructor(event: any, trigger: any) {
        super(event, trigger);
        this.houseReference = event.params[1];
    }

    init(context: any): void {
        super.init(context);
        this.standingWitness = !this.temporal
            ? stockCampaignNavyClearedWitness(context, this.trigger, this.event)
            : undefined;
    }

    usesStockStandingOwnership(): boolean { return this.standingWitness !== undefined; }

    prepareProgressRestore(value: unknown): () => void {
        if (this.standingWitness) {
            const { allDestroyed } = this.progressFields(value, "allDestroyed");
            if (allDestroyed !== false) return this.invalidProgress();
        }
        return super.prepareProgressRestore(value);
    }

    check(context: any, events: any[]): boolean {
        if (this.standingWitness) return stockCampaignNavyCleared(context, this.standingWitness);
        if (this.allDestroyed) {
            return true;
        }
        const owner = resolveHousePlayer(context, this.houseReference);
        if (!owner) {
            return false;
        }
        this.allDestroyed = events.some((event) => {
            if (event.type !== EventType.ObjectDestroy ||
                !event.target.isVehicle() ||
                event.target.owner !== owner) {
                return false;
            }
            return owner.getOwnedObjectsByType(ObjectType.Vehicle, true)
                .every((unit: any) => !unit.rules.naval);
        });
        return this.allDestroyed;
    }
}
