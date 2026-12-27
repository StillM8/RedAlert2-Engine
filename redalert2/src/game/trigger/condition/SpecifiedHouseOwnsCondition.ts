import { TriggerEventType } from "@/data/map/trigger/TriggerEventType";
import { ObjectType } from "@/engine/type/ObjectType";
import type { Game } from "@/game/Game";
import { resolvePhobosHouseIndex } from "@/game/trigger/PhobosHouse";
import { TriggerCondition } from "@/game/trigger/TriggerCondition";

const technoTypes = new Set([ObjectType.Aircraft, ObjectType.Building, ObjectType.Infantry, ObjectType.Vehicle]);

/** Phobos 601/602: country index (or reserved MP house), not trigger owner and not unit count. */
export class SpecifiedHouseOwnsCondition extends TriggerCondition {
    private readonly house: number;
    private readonly techno: string;
    private readonly negate: boolean;

    constructor(event: any, trigger: any) {
        super(event, trigger);
        const raw = String(event.params?.[1] ?? "").trim();
        this.house = /^\d+$/.test(raw) ? Number(raw) : NaN;
        this.techno = String(event.params?.[2] ?? "").trim().toLowerCase();
        this.negate = event.type === TriggerEventType.PhobosHouseLacksTechno;
    }

    check(game: Game): boolean {
        let owns = false;
        if (Number.isSafeInteger(this.house) && this.techno) {
            const players = game.getAllPlayers();
            const owner = resolvePhobosHouseIndex(players,this.house);
            // Ownership, not just world presence: loaded passengers are still owned.
            owns = owner?.getOwnedObjects(true).some(object =>
                !object.isDestroyed && !object.isDisposed && technoTypes.has(object.type) && object.name.toLowerCase() === this.techno) ?? false;
        }
        // Unlike Ares 82's count test, 602 is the inverse of 601, including unresolved references.
        return this.negate ? !owns : owns;
    }
}
