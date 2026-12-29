import { isPhobosPassableTerrainMove } from "@/extensions/phobos/TerrainAccess";
import { Order } from "@/game/order/Order";
import { OrderType } from "@/game/order/OrderType";
import { PointerType } from "@/engine/type/PointerType";
import { resolveAresCursorPointerTypeOr } from "@/extensions/ares/AresCursors";
import { UndeployIntoTask } from "@/game/gameobject/task/morph/UndeployIntoTask";
import { MoveTask } from "@/game/gameobject/task/move/MoveTask";
import { OrderFeedbackType } from "@/game/order/OrderFeedbackType";
import { RallyPointChangeEvent } from "@/game/event/RallyPointChangeEvent";
import { MovementZone } from "@/game/type/MovementZone";
import { SpeedType } from "@/game/type/SpeedType";
import { AttackTask } from "@/game/gameobject/task/AttackTask";
import { BuildStatus } from "@/game/gameobject/Building";
import { WaitForBuildUpTask } from "@/game/gameobject/task/WaitForBuildUpTask";
import { MoveToBlockTask } from "@/game/gameobject/task/move/MoveToBlockTask";
import { LandType } from "@/game/type/LandType";
import { FactoryType } from "@/game/rules/TechnoRules";
import { AttackMoveTask } from "@/game/gameobject/task/move/AttackMoveTask";
import { AttackMoveTargetTask } from "@/game/gameobject/task/move/AttackMoveTargetTask";
import { MoveTargetTask } from "@/game/gameobject/task/move/MoveTargetTask";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
export class MoveOrder extends Order {
    private game: any;
    private map: any;
    private unitSelection: any;
    private forceMove: boolean;
    public targetOptional: boolean = false;
    public feedbackType: OrderFeedbackType = OrderFeedbackType.Move;
    constructor(game: any, map: any, unitSelection: any, forceMove: boolean = false) {
        super(forceMove ? OrderType.ForceMove : OrderType.Move);
        this.game = game;
        this.map = map;
        this.unitSelection = unitSelection;
        this.forceMove = forceMove;
    }
    captureState(): Record<string, unknown> {
        return { forceMove: this.forceMove };
    }
    restoreState(state: unknown): void {
        if (!state || typeof state !== "object" || typeof (state as any).forceMove !== "boolean") {
            throw new Error("Invalid move order state");
        }
        this.forceMove = (state as any).forceMove;
    }
    /** Extended #169, bug fix 17: reject a player's attempt to place a
     * shipyard rally on land, not move it to a nearby coastal tile.
     * Internal factory initialization and AI orders are not player clicks. */
    private rejectsNavalRally(): boolean {
        return this.game.rules?.npatchEdition === "extended-169" &&
            this.sourceObject.isBuilding() && this.sourceObject.owner?.isAi === false &&
            this.sourceObject.factoryTrait?.type === FactoryType.NavalUnitType &&
            !!this.sourceObject.rallyTrait?.getRallyPoint() &&
            this.target.tile.landType !== LandType.Water;
    }
    /** Phobos 0.4.0.2 TechnoClass_CanPlayerMove_NoManualMove.
     * Reject the human's direct ordinary ground move, not locomotion itself.
     * Attack pursuit, script/AI movement, and factory exit/rally tasks are
     * not this manual move command. Aircraft/naval/undeploying buildings
     * and nonordinary locomotor combinations are not qualified here. */
    rejectsPhobosManualMove(): boolean {
        const source = this.sourceObject;
        return this.game.rules?.phobosEdition === "0.4.0.2" &&
            source.rules?.phobosNoManualMove === true &&
            source.owner?.isAi === false &&
            (source.isInfantry() || source.isVehicle()) &&
            source.zone === ZoneType.Ground && !source.rules?.consideredAircraft &&
            !source.rules?.naval &&
            source.rules?.movementZone !== MovementZone.Fly &&
            source.rules?.movementZone !== MovementZone.Subterranean;
    }
    /** A sale's uncancellable pack task is not an undeploy mission. Do not
     * queue a repack behind it. A real ongoing repack can still redirect its
     * existing movement task (ordinary right-click destination changes). */
    rejectsNpatchSaleRepack(): boolean {
        const source = this.sourceObject;
        return this.game.rules?.npatchEdition === "extended-169" &&
            source.isBuilding() && !!source.rules.undeploysInto &&
            source.buildStatus === BuildStatus.BuildDown &&
            !source.unitOrderTrait.getTasks().some(task => task instanceof UndeployIntoTask && !task.isCancelling());
    }
    getPointerType(isMini: boolean): PointerType {
        if (this.rejectsPhobosManualMove() || this.rejectsNavalRally() || this.rejectsNpatchSaleRepack()) {
            return isMini ? PointerType.NoActionMini :
                resolveAresCursorPointerTypeOr(this.sourceObject.rules?.aresAntaresType?.cursor?.noMove, PointerType.NoMove);
        }
        const allowed = this.isAllowed();
        const passableTerrain = isPhobosPassableTerrainMove(this.sourceObject, this.target.obj);
        let canMove = allowed;
        if (!canMove ||
            this.forceMove ||
            passableTerrain ||
            this.sourceObject.isBuilding() ||
            this.game.mapShroudTrait
                .getPlayerShroud(this.sourceObject.owner)
                ?.isShrouded(this.target.tile, this.target.obj?.tileElevation)) {
            const hasBridge = !!this.target.getBridgeFor(this.sourceObject);
            const speedType = this.sourceObject.rules.speedType;
            const isInfantry = this.sourceObject.isInfantry();
            const isFlying = this.sourceObject.rules.movementZone === MovementZone.Fly;
            const hasTerrainDisguise = this.map
                .getObjectsOnTile(this.target.tile)
                .some((obj: any) => (obj.isInfantry() || obj.isVehicle()) &&
                obj.disguiseTrait?.hasTerrainDisguise());
            if (isFlying) {
                canMove = this.sourceObject.rules.airportBound ||
                    this.target.tile.landType === LandType.Cliff ||
                    (this.map.terrain.getPassableSpeed(this.target.tile, SpeedType.Amphibious, false, hasBridge) > 0 && !hasTerrainDisguise);
            }
            else {
                canMove = this.map.terrain.getPassableSpeed(this.target.tile, speedType, isInfantry, hasBridge) > 0 &&
                    !hasTerrainDisguise &&
                    !(this.target.obj?.isTechno() &&
                        !this.game.areFriendly(this.target.obj, this.sourceObject));
            }
        }
        // The selected terrain cursor still cannot bypass an ordinary
        // order eligibility veto (e.g. disabled movement or shroud).
        if (passableTerrain && !allowed) canMove = false;
        if (isMini) {
            return canMove ? PointerType.MoveMini : PointerType.NoActionMini;
        }
        else {
            // Ares' Cursor.Move / Cursor.NoMove let a type show its own
            // cursor for the move action. Without them the vanilla move
            // cursors are used.
            const cursor = this.sourceObject.rules?.aresAntaresType?.cursor;
            const moveType = resolveAresCursorPointerTypeOr(cursor?.move, PointerType.Move);
            const noMoveType = resolveAresCursorPointerTypeOr(cursor?.noMove, PointerType.NoMove);
            return canMove ? moveType : noMoveType;
        }
    }
    isValid(): boolean {
        if (this.sourceObject.isBuilding() &&
            (!this.sourceObject.rules.undeploysInto ||
                (this.sourceObject.rules.constructionYard &&
                    !(this.game.phobosCampaignRedeploy?.enabled??this.game.gameOpts.mcvRepacks))) &&
            !this.sourceObject.rallyTrait?.getRallyPoint()) {
            return false;
        }
        if (this.forceMove) {
            return true;
        }
        if (!this.target.obj || isPhobosPassableTerrainMove(this.sourceObject, this.target.obj)) {
            return true;
        }
        if ((this.target.obj.isOverlay() || this.target.obj.isBuilding()) &&
            this.target.obj.rules.wall) {
            return true;
        }
        if (this.target.obj.isTechno() &&
            this.target.obj.owner === this.sourceObject.owner &&
            this.unitSelection.isSelected(this.target.obj)) {
            return true;
        }
        if ((this.target.obj.isInfantry() || this.target.obj.isVehicle()) &&
            !!this.target.obj.disguiseTrait?.hasTerrainDisguise()) {
            return true;
        }
        if (this.target.obj.isTechno() &&
            !this.game.areFriendly(this.target.obj, this.sourceObject)) {
            return true;
        }
        return false;
    }
    isAllowed(): boolean {
        if (this.rejectsPhobosManualMove() || this.rejectsNavalRally() || this.rejectsNpatchSaleRepack()) return false;
        if (this.sourceObject.isUnit() &&
            this.sourceObject.moveTrait.isDisabled()) {
            return false;
        }
        const isShrouded = this.game.mapShroudTrait
            .getPlayerShroud(this.sourceObject.owner)
            ?.isShrouded(this.target.tile, this.target.obj?.tileElevation);
        if (isShrouded) {
            return this.sourceObject.rules.moveToShroud;
        }
        if (!this.forceMove &&
            this.target.obj?.isTechno() &&
            this.target.obj.owner === this.sourceObject.owner &&
            this.unitSelection.isSelected(this.target.obj)) {
            return false;
        }
        return true;
    }
    process(): any[] | undefined {
        const sourceObject = this.sourceObject;
        if (sourceObject.isBuilding() && sourceObject.rallyTrait?.getRallyPoint()) {
            return undefined;
        }
        const closeEnoughTiles = this.game.rules.general.closeEnough;
        if (sourceObject.isBuilding() && sourceObject.rules.undeploysInto) {
            return [
                new UndeployIntoTask(this.game),
                new MoveTask(this.game, this.target.tile, !!this.target.getBridgeFor(this.sourceObject), { closeEnoughTiles, forceMove: this.forceMove })
            ];
        }
        if (sourceObject.isUnit()) {
            if (this.isEnemyBuildingBlock()) {
                return [new MoveToBlockTask(this.game, this.target.obj)];
            }
            if (this.isFollowMove()) {
                return [new MoveTargetTask(this.game, this.target.obj)];
            }
            return [
                new MoveTask(this.game, this.target.tile, !!this.target.getBridgeFor(this.sourceObject), { closeEnoughTiles, forceMove: this.forceMove })
            ];
        }
        return undefined;
    }
    private isEnemyBuildingBlock(): boolean {
        return this.forceMove &&
            this.sourceObject.isVehicle() &&
            !this.sourceObject.rules.consideredAircraft &&
            this.target.obj?.isBuilding() &&
            !this.game.areFriendly(this.sourceObject, this.target.obj);
    }
    private isFollowMove(): boolean {
        return this.forceMove &&
            this.target.obj?.isInfantry() &&
            this.sourceObject.isVehicle() &&
            !this.sourceObject.rules.consideredAircraft &&
            !this.target.obj.moveTrait.isIdle();
    }
    onAdd(tasks: any[], isQueued: boolean): boolean {
        const isUndeployableBuilding = this.sourceObject.isBuilding() &&
            this.sourceObject.rules.undeploysInto;
        if (isUndeployableBuilding &&
            this.sourceObject.buildStatus === BuildStatus.BuildUp) {
            const waitTask = this.sourceObject.unitOrderTrait
                .getTasks()
                .find((task: any) => task instanceof WaitForBuildUpTask);
            waitTask?.setCancellable(true);
            return true;
        }
        if (!isUndeployableBuilding &&
            this.sourceObject.isBuilding() &&
            this.sourceObject.rallyTrait?.getRallyPoint()) {
            this.sourceObject.rallyTrait.changeRallyPoint(this.target.tile, this.sourceObject, this.game);
            this.game.events.dispatch(new RallyPointChangeEvent(this.sourceObject));
            return false;
        }
        if (!this.isEnemyBuildingBlock() &&
            !this.isFollowMove() &&
            !isQueued &&
            this.isValid() &&
            this.isAllowed()) {
            this.sourceObject.attackTrait?.cancelOpportunityFire();
            const existingMoveTask = tasks.find((task: any) => task.constructor === MoveTask && !task.isCancelling());
            if (existingMoveTask) {
                existingMoveTask.setForceMove(this.forceMove);
                existingMoveTask.updateTarget(this.target.tile, !!this.target.getBridgeFor(this.sourceObject));
                if (existingMoveTask.children.length &&
                    existingMoveTask.children[0] instanceof AttackTask) {
                    existingMoveTask.children[0].cancel();
                }
                tasks.splice(tasks.indexOf(existingMoveTask) + 1);
                this.sourceObject.unitOrderTrait.clearOrders();
                return false;
            }
            if (this.sourceObject.isUnit() &&
                this.sourceObject.rules.movementZone === MovementZone.Fly) {
                const attackTask = tasks.find((task: any) => [AttackTask, AttackMoveTask, AttackMoveTargetTask]
                    .includes(task.constructor) && !task.isCancelling());
                if (attackTask && attackTask.forceCancel(this.sourceObject)) {
                    tasks.splice(tasks.indexOf(attackTask), 1);
                }
            }
        }
        return true;
    }
}
