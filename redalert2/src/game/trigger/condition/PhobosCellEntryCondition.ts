import {TriggerEventType} from "@/data/map/trigger/TriggerEventType";
import type { Game } from "@/game/Game";
import {EventType} from "@/game/event/EventType";
import {TriggerCondition} from "@/game/trigger/TriggerCondition";
import {resolvePhobosHouseIndex} from "@/game/trigger/PhobosHouse";

/** IDs 604/605: type or type list and optional house filter on entry into the tagged cell. */
export class PhobosCellEntryCondition extends TriggerCondition {
    private readonly house:number;
    private readonly selector:string;
    private readonly listIndex:number|null;
    constructor(event:any,trigger:any) {
        super(event,trigger);
        const raw=String(event.params?.[1]??"").trim();
        this.house=/^-?\d+$/.test(raw)?Number(raw):NaN;
        this.selector=String(event.params?.[2]??"").trim().toLowerCase();
        this.listIndex=event.type===TriggerEventType.PhobosCellHasTechnoType ? null :
            /^\d+$/.test(this.selector) ? Number(this.selector) : NaN;
    }
    check(game:Game,events:any[]):any[] {
        if (!Number.isSafeInteger(this.house) || !this.selector) return [];
        const group=this.listIndex===null ? undefined : game.rules.phobosAITargetTypes[this.listIndex];
        if (this.listIndex!==null && !group?.length) return [];
        const desired=this.house<=-2 ? this.player : this.house<0 ? undefined :
            resolvePhobosHouseIndex(game.getAllPlayers(),this.house);
        // In the reference, an unresolved house pointer imposes no ownership
        // filter; a missing type/list cannot produce a match.
        const matches=new Set<any>();
        for(const e of events) {
            if(e.type!==EventType.EnterTile || !this.targets.includes(e.target) ||
                !e.source?.isTechno?.() || (desired && e.source.owner!==desired))continue;
            const type=e.source.name.toLowerCase();
            if(group ? group.includes(type) : type===this.selector) matches.add(e.target);
        }
        return [...matches];
    }
}
