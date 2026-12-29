import type {OrdinaryPaidDepotDelivery,OrdinaryPaidDepotDock} from "../task/OrdinaryPaidDepotRepairType";
import { NotifyUnspawn } from "@/game/gameobject/trait/interface/NotifyUnspawn";
import { NotifyOwnerChange } from "@/game/gameobject/trait/interface/NotifyOwnerChange";
import { NotifyTeleport } from "@/game/gameobject/trait/interface/NotifyTeleport";
export class DockableTrait {
    public dock?: any;
    public reservedDock?: any;
    // Replay-only receipts. They are minted at the existing paid ground
    // release and real explicit dock, never by restoring generic membership.
    private ordinaryPaidDepotDelivery?:OrdinaryPaidDepotDelivery;
    private ordinaryPaidDepotDock?:OrdinaryPaidDepotDock;
    recordOrdinaryPaidDepotDelivery(actor:any,receipt:any):void {
        if(!this.ordinaryPaidDepotDelivery&&receipt?.version===1&&receipt.member===actor.id){
            this.ordinaryPaidDepotDelivery=Object.freeze({version:1,actor:actor.id,owner:actor.owner.playerListIndex,
                factory:receipt.factory,price:receipt.price,tick:receipt.tick,rally:Object.freeze({...receipt.rally})});
        }
    }
    getOrdinaryPaidDepotDelivery():OrdinaryPaidDepotDelivery|undefined{return this.ordinaryPaidDepotDelivery;}
    recordOrdinaryPaidDepotDock(receipt:OrdinaryPaidDepotDock):void{this.ordinaryPaidDepotDock=receipt;}
    getOrdinaryPaidDepotDock():OrdinaryPaidDepotDock|undefined{return this.ordinaryPaidDepotDock;}
    clearOrdinaryPaidDepotDock():void{this.ordinaryPaidDepotDock=undefined;}
    private clearOrdinaryPaidDepotReceipts():void{this.ordinaryPaidDepotDelivery=undefined;this.ordinaryPaidDepotDock=undefined;}
    /** Ordinary player sale of the unit itself, not a sale of its dock. */
    canSellAtDock(unit: any): boolean {
        if (!this.dock?.dockTrait?.occupiesDockTile(unit) || unit.rules.unsellable) return false;
        return this.dock.rules.aresBuilding?.unitSell ?? this.dock.rules.unitSell;
    }
    [NotifyUnspawn.onUnspawn](target: any): void {
        this.clearOrdinaryPaidDepotReceipts();
        this.undock(target);
        this.reservedDock?.dockTrait.unreserveDockForUnit(target);
    }
    [NotifyOwnerChange.onChange](target: any): void {
        this.clearOrdinaryPaidDepotReceipts();
        if (target.owner !== this.dock?.owner) {
            this.undock(target);
        }
        if (target.owner !== this.reservedDock?.owner) {
            this.reservedDock?.dockTrait.unreserveDockForUnit(target);
        }
    }
    [NotifyTeleport.onBeforeTeleport](target: any, context: any, tile: any, keepDock: boolean): void {
        this.clearOrdinaryPaidDepotReceipts();
        if (!keepDock) {
            this.undock(target);
        }
    }
    undock(target: any): void {
        if (this.dock && !this.dock.isDisposed) {
            this.dock.dockTrait.undockUnit(target);
        }
    }
    dispose(): void {
        this.clearOrdinaryPaidDepotReceipts();
        this.dock = undefined;
        this.reservedDock = undefined;
    }
}
