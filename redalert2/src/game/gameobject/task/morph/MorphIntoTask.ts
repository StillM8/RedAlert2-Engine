import { Task } from "@/game/gameobject/task/system/Task";
import { ObjectType } from "@/engine/type/ObjectType";
import { Building, BuildStatus } from "@/game/gameobject/Building";
import { MoveTask } from "@/game/gameobject/task/move/MoveTask";
import { ObjectMorphEvent } from "@/game/event/ObjectMorphEvent";
import { BuildingPlaceEvent } from "@/game/event/BuildingPlaceEvent";
import { TurnTask } from "@/game/gameobject/task/TurnTask";
import { PackBuildingTask } from "@/game/gameobject/task/morph/PackBuildingTask";
export class MorphIntoTask extends Task {
    protected game: any;
    protected morphInto: any;
    constructor(game: any) {
        super();
        this.game = game;
    }
    /**
     * Ares treats an active deploy/undeploy morph like an unloading mission:
     * EMP is recorded, but the transformation finishes before deactivation.
     */
    isAresEmpUnloading(): boolean {
        return true;
    }
    onStart(unit: any): void {
        if (!this.morphInto)
            throw new Error("morphInto not set");
        if (unit.isBuilding() &&
            unit.buildStatus !== BuildStatus.BuildDown &&
            this.morphInto.type !== ObjectType.Building) {
            this.children.push(new PackBuildingTask(this.game));
        }
        if (unit.isVehicle() &&
            this.morphInto.type === ObjectType.Building) {
            // Ares' DeployDir gives the direction the type faces when it
            // deploys: 0 is north, 7 is north-west, scaled to the engine's
            // degree-based facing. Without the key the vehicle turns south
            // (180), which is the behaviour vanilla ships.
            const deployDir = unit.rules?.aresAntaresType?.deployDir;
            const facing = typeof deployDir === "number" && Number.isFinite(deployDir)
                ? (deployDir * 45) % 360
                : 180;
            this.children.push(new TurnTask(facing));
        }
    }
    onTick(unit: any): boolean {
        if (!this.morphInto)
            throw new Error("morphInto not set");
        const selection = this.game.getUnitSelection();
        const isSelected = selection.isSelected(unit);
        const controlGroup = selection.getOrCreateSelectionModel(unit).getControlGroupNumber();
        const morphTarget = this.morphInto;
        let newObject: any;
        if (morphTarget.type === ObjectType.Building) {
            if (unit.isVehicle() &&
                unit.parasiteableTrait?.isInfested() &&
                !unit.parasiteableTrait.beingBoarded) {
                return true;
            }
            const tile = unit.tile;
            const constructionWorker = this.game.getConstructionWorker(unit.owner);
            if (!constructionWorker.canPlaceAt(this.morphInto.name, tile, {
                ignoreAdjacent: true,
                ignoreObjects: [unit]
            })) {
                return true;
            }
            this.game.unspawnObject(unit);
            unit.dispose();
            [newObject] = constructionWorker.placeAt(this.morphInto.name, tile);
            newObject.healthTrait.health = unit.healthTrait.health;
            // Antares copies the remaining EMP duration from the form that is
            // leaving to the form that is taking its place, so a building
            // sold while disabled leaves the vehicle disabled.
            newObject.empTrait?.inheritFrom(unit.empTrait);
            // Deploying plays the same slam as sidebar placement (retail).
            this.game.events.dispatch(new BuildingPlaceEvent(newObject));
        }
        else {
            const moveTasks = unit.unitOrderTrait.getTasks()
                .filter((task: any) => task instanceof MoveTask);
            this.game.unspawnObject(unit);
            unit.dispose();
            newObject = this.game.createUnitForPlayer(this.morphInto, unit.owner);
            newObject.direction = 180;
            newObject.healthTrait.health = unit.healthTrait.health;
            // Antares copies the remaining EMP duration from the form that is
            // leaving to the form that is taking its place.
            newObject.empTrait?.inheritFrom(unit.empTrait);
            const foundationCenter = unit.art.foundationCenter;
            this.game.spawnObject(newObject, this.game.map.tiles.getByMapCoords(unit.tile.rx + foundationCenter.x, unit.tile.ry + foundationCenter.y));
            moveTasks.forEach((task: any) => newObject.unitOrderTrait.addTask(task));
        }
        newObject.purchaseValue = unit.purchaseValue;
        unit.replacedBy = newObject;
        if (isSelected) {
            selection.addToSelection(newObject);
        }
        if (controlGroup !== undefined) {
            selection.addUnitsToGroup(controlGroup, [newObject], false);
        }
        this.game.events.dispatch(new ObjectMorphEvent(unit, newObject));
        return true;
    }
}
