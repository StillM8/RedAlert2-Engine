import { captureOrdinaryPaidBuildingTicket, ordinaryPaidBuildingTicketBeforeShift, rememberOrdinaryPaidBuilding } from "@/game/gameobject/task/OrdinaryPaidBuildingBuildup";
import { isBuildingUpgrade } from "@/game/gameobject/trait/AresBuildingUpgradeTrait";
import { Action } from './Action';
import { DataStream } from '@/data/DataStream';
import { BuildingPlaceEvent } from '../event/BuildingPlaceEvent';
import { ProductionQueue, QueueStatus, QueueType } from '../player/production/ProductionQueue';
import { TechnoRules, FactoryType } from '../rules/TechnoRules';
import { FactoryTrait, FactoryStatus, findOrdinaryCoastalYardExteriorBerth, isOrdinaryStockCoastalYardRules } from '../gameobject/trait/FactoryTrait';
import { ActionType } from './ActionType';
import { BuildingFailedPlaceEvent } from '../event/BuildingFailedPlaceEvent';
import { NotifyPlaceBuilding } from '../trait/interface/NotifyPlaceBuilding';
import { ObjectType } from '@/engine/type/ObjectType';
import { Game } from '../Game';
import { Tile } from '../map/Tile';
import { Player } from '@/game/Player';
import { GameObject } from '../gameobject/GameObject';
import { hasOrdinaryCoastalYardAiPolicy } from "@/game/gameopts/OrdinaryNavalAiPolicy";
export class PlaceBuildingAction extends Action {
    private game: Game;
    private buildingRules: TechnoRules;
    private tile: {
        x: number;
        y: number;
    };
    constructor(game: Game) {
        super(ActionType.PlaceBuilding);
        this.game = game;
    }
    unserialize(data: Uint8Array): void {
        const stream = new DataStream(data);
        this.buildingRules = this.game.rules.getTechnoByInternalId(stream.readUint32(), ObjectType.Building);
        this.tile = {
            x: stream.readUint16(),
            y: stream.readUint16()
        };
    }
    serialize(): Uint8Array {
        const stream = new DataStream(8);
        stream.writeUint32(this.buildingRules.index);
        stream.writeUint16(this.tile.x);
        stream.writeUint16(this.tile.y);
        return stream.toUint8Array();
    }
    print(): string {
        return `Place building ${this.buildingRules.name} at tile (${this.tile.x}, ${this.tile.y})`;
    }
    process(): void {
        const tile = this.game.map.tiles.getByMapCoords(this.tile.x, this.tile.y);
        if (tile) {
            const player = this.player;
            const building = this.tryPlaceBuilding(player, tile);
            if (building) {
                this.game.traits
                    .filter(NotifyPlaceBuilding)
                    .forEach(trait => {
                    trait[NotifyPlaceBuilding.onPlace](building, this.game);
                });
                this.game.events.dispatch(new BuildingPlaceEvent(building, tile, isBuildingUpgrade(this.buildingRules) ? this.buildingRules.name : undefined));
            }
            else {
                this.game.events.dispatch(new BuildingFailedPlaceEvent(this.buildingRules.name, player, tile));
            }
        }
        else {
            console.warn(`Tile ${this.tile.x},${this.tile.y} doesn't exist`);
        }
    }
    private tryPlaceBuilding(player: Player, tile: Tile): GameObject | undefined {
        const buildingRules = this.buildingRules;
        if (player.production) {
            const queue = player.production.getQueueForObject(buildingRules);
            if (queue.status === QueueStatus.Ready && queue.getFirst().rules === buildingRules) {
                const worker = this.game.getConstructionWorker(player);
                const paidPlacement = player.isAi === false;
                // The v2 AI placement request is pending until this actual
                // action. Recheck the current exterior berth and duplicate
                // ownership before paying off/consuming the existing ticket.
                // V1, unmarked, humans and other rules use the original path.
                if (queue.type === QueueType.Structures && player.isAi && hasOrdinaryCoastalYardAiPolicy(this.game.gameOpts) &&
                    isOrdinaryStockCoastalYardRules(buildingRules) &&
                    (player.getOwnedObjectsByType(ObjectType.Building,true).some((b:any)=>b.owner===player && !b.isDestroyed &&
                        !b.isDisposed && (["GAYARD","NAYARD"].includes(b.name) || b.rules?.factory===FactoryType.NavalUnitType)) ||
                     !findOrdinaryCoastalYardExteriorBerth(tile,this.game.art.getObject(buildingRules.name,ObjectType.Building),this.game.map))) {
                    return undefined;
                }
                if (player.production.isAvailableForProduction(buildingRules as any) &&
                    worker.canPlaceAt(buildingRules.name, tile, { normalizedTile: true, paidPlacement })) {
                    // Capture the paid ticket before placement can change live house pricing.
                    const paidPrice = queue.getFirst().creditsEach;
                    const upgrade = isBuildingUpgrade(buildingRules);
                    const receipt = captureOrdinaryPaidBuildingTicket(this.game, player, queue, buildingRules, upgrade, this);
                    const placed = upgrade ? [] : worker.placeAt(buildingRules.name, tile, true, paidPlacement);
                    const built = upgrade ? worker.installUpgrade(buildingRules.name, tile, paidPrice) : placed[0];
                    if (!built) return undefined;
                    if (!upgrade && paidPrice !== undefined) built.purchaseValue = paidPrice;
                    player.addUnitsBuilt(buildingRules as any, 1);
                    const shiftedReceipt = ordinaryPaidBuildingTicketBeforeShift(queue, receipt);
                    queue.shift(buildingRules as any, 1);
                    rememberOrdinaryPaidBuilding(this.game, player, queue, shiftedReceipt, placed, tile);
                    const factory = player.production.getPrimaryFactory(FactoryType.BuildingType);
                    if (factory) {
                        factory.factoryTrait.status = FactoryStatus.Delivering;
                    }
                    return built as any;
                }
            }
        }
        return undefined;
    }
}
