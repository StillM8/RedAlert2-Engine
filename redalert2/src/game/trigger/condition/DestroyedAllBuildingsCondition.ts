import { stockCampaignBuildingsCleared, stockCampaignBuildingsClearedWitness, type StockCampaignBuildingsClearedWitness } from "@/game/rules/YrStockCampaignBuildingsClearedPolicy";
import { EventType } from "@/game/event/EventType";
import { resolveHousePlayer } from "@/game/trigger/HouseReference";
import { LatchedDestructionCondition } from "@/game/trigger/condition/DestructionProgress";

export class DestroyedAllBuildingsCondition extends LatchedDestructionCondition {
    private readonly houseReference: unknown;
    private standingWitness?: StockCampaignBuildingsClearedWitness;

    constructor(event: any, trigger: any) {
        super(event, trigger);
        this.houseReference = event.params[1];
    }

    init(context: any): void {
        super.init(context);
        this.standingWitness = !this.temporal
            ? stockCampaignBuildingsClearedWitness(context, this.trigger, this.event)
            : undefined;
    }

    usesStockStandingOwnership(): boolean { return this.standingWitness !== undefined; }

    prepareProgressRestore(value: unknown): () => void {
        if (this.standingWitness) {
            const { allDestroyed } = this.progressFields(value, "allDestroyed");
            // A standing predicate never stores the old transient-death latch.
            if (allDestroyed !== false) return this.invalidProgress();
        }
        return super.prepareProgressRestore(value);
    }

    check(context: any, events: any[]): boolean {
        if (this.standingWitness) return stockCampaignBuildingsCleared(context, this.standingWitness);
        if (this.allDestroyed) {
            return true;
        }
        const owner = resolveHousePlayer(context, this.houseReference);
        if (!owner) {
            return false;
        }
        this.allDestroyed = events.some((event) =>
            event.type === EventType.ObjectDestroy &&
            event.target.isBuilding() &&
            event.target.owner === owner &&
            owner.buildings.size === 0);
        return this.allDestroyed;
    }
}
