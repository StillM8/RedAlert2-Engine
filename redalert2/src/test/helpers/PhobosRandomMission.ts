import { integerMission } from "./PhobosIntegerMission";
import { EventType } from "@/game/event/EventType";
import { SoundHandler } from "@/gui/screen/game/SoundHandler";
import { MessageList } from "@/gui/screen/game/component/hud/viewmodel/MessageList";
import { Strings } from "@/data/Strings";
import type { Replay } from "@/network/gamestate/Replay";

export function randomMission(resume?:Replay, token="phobos-0.4.0.2") {
    const run=integerMission(token,resume,s=>s.replace(/^ALTERNATE=1,504,.+$/m,
        "ALTERNATE=5,502,0,7,-19,-11,1,0,A,503,0,7,1,0,0,0,A,503,0,7,0,0,0,0,A,502,0,999,1,100,0,0,A,503,0,999,0,0,0,0,A"));
    const log=new MessageList(10,5,undefined);
    const labelTrap=Object.fromEntries(Array.from({length:19},(_,i)=>[String(-i-1),"incorrect CSF translation"]));
    const hud=new SoundHandler(run.game,{}, {},{}, {}, log,new Strings(labelTrap),run.local);
    const subscription=run.game.events.subscribe(EventType.TriggerText, message=>(hud as any).handleGameEvent(message));
    return {...run, messages:()=>log.getAll().map(m=>m.text), dispose:()=>{subscription();run.dispose();}};
}
