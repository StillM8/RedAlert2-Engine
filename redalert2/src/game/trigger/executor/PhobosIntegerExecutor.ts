import type { Game } from "@/game/Game";
import { int32 } from "@/extensions/phobos/MissionVariables";
import { TriggerTextEvent } from "@/game/event/TriggerTextEvent";
import { TriggerExecutor } from "../TriggerExecutor";

export class PhobosIntegerExecutor extends TriggerExecutor {
    execute(context: Game): void {
        const values=context.triggers.phobosVariables;
        if(!values)return;
        const {type,params}=this.action;
        if(type===502) {
            const id=int32(params[1]),lo=int32(params[2]),hi=int32(params[3]),scope=int32(params[4]);
            if(id===undefined||lo===undefined||hi===undefined||scope===undefined||lo>hi) return;
            // Missing variables consume no random draw. Use the existing,
            // snapshot-owned simulation RNG, never UI time or Math.random.
            if(values.read(scope!==0,id)!==undefined) values.write(scope!==0,id,context.generateRandomInt(lo,hi));
        } else if(type===503) {
            const scope=int32(params[2]), v=scope===undefined ? undefined : values.read(scope!==0,params[1]);
            if(v!==undefined) context.events.dispatch(new TriggerTextEvent("",v));
        } else {
            values.apply(type,params);
        }
    }
}
