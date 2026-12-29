import { Action } from "./Action";
import { ActionType } from "./ActionType";
import { DataStream } from "@/data/DataStream";

// A solo campaign input, not the multiplayer SelectUnits order context.
export class CampaignSelectionAction extends Action {
    unitId = 0;
    constructor(private readonly game: any) { super(ActionType.CampaignSelection); }
    serialize(): Uint8Array {
        if (!Number.isSafeInteger(this.unitId) || this.unitId < 0 || this.unitId > 0xffffffff)
            throw new Error("Invalid campaign selection object ID");
        const stream = new DataStream(4);
        stream.dynamicSize = false;
        stream.writeUint32(this.unitId);
        return stream.toUint8Array();
    }
    unserialize(data: Uint8Array): void {
        if (data.byteLength !== 4) throw new Error("Invalid campaign selection operand");
        this.unitId = new DataStream(data).readUint32();
    }
    process(): void {
        if (this.game.campaignMode !== true || this.game.soloCampaignSelection !== true || !this.player || this.player !== this.game.getSoloCampaignHuman() ||
            !this.game.getWorld().hasObjectId(this.unitId)) return;
        this.game.dispatchCampaignSelection(this.game.getObjectById(this.unitId), this.player);
    }
    print(): string { return `Campaign selected unit ${this.unitId}`; }
}
