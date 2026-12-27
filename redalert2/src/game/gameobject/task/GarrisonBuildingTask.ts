import { BuildingGarrisonEvent } from "@/game/event/BuildingGarrisonEvent";
import { EnterBuildingTask } from "@/game/gameobject/task/EnterBuildingTask";
export class GarrisonBuildingTask extends EnterBuildingTask {
    onTick(unit: any): boolean {
        const finished = super.onTick(unit);
        // An accepted garrison entry transfers the infantry into limbo. It
        // will no longer tick its order queue there, so finish this entry
        // task now instead of leaving a frozen, non-restorable approach.
        return finished || (!unit.isSpawned &&
            this.target.garrisonTrait?.getOccupantsInEntryOrder().includes(unit));
    }
    isAllowed(e: any): boolean {
        const garrison = this.target.garrisonTrait;
        return (!this.target.isDestroyed &&
            !!garrison &&
            garrison.canAcceptOccupant(e, this.game));
    }
    onEnter(e: any): void {
        this.game.limboObject(e, {
            selected: false,
            controlGroup: this.game
                .getUnitSelection()
                .getOrCreateSelectionModel(e)
                .getControlGroupNumber(),
            containerEntry: true,
        });
        const garrison = this.target.garrisonTrait;
        // Retail neutral structures and Ares Bunker.Raidable both use
        // temporary ownership: the entering infantry's owner controls the
        // building until the final occupant leaves, then it reverts.
        const claimTemporary = garrison.getOccupantCount() === 0 &&
            (this.target.owner.isNeutral ||
                (this.target.rules.aresUrbanCombat?.bunkerRaidable === true &&
                    !this.game.areFriendly(e, this.target)));
        if (claimTemporary) {
            e.owner.buildingsCaptured++;
            garrison.beginTemporaryOccupation(e.owner, this.game);
            this.game.events.dispatch(new BuildingGarrisonEvent(this.target));
        }
        garrison.addOccupant(e, this.game);
    }
}
