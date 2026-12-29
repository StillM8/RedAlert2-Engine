import {expect,test} from "bun:test";
import {ActionType} from "@/game/action/ActionType";
import {UpdateQueueAction,UpdateType} from "@/game/action/UpdateQueueAction";
import {ObjectType} from "@/engine/type/ObjectType";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {Replay} from "@/network/gamestate/Replay";
import {ReplayRecorder} from "@/network/gamestate/ReplayRecorder";
import {findOwnedQueueAdmissionTick} from "@/test/helpers/OwnedQueueAdmissionEvidence";

test("exact ordinary replay queue admission distinguishes local player, techno index/type, queue, operation, quantity and tick",()=>{
    const local={playerListIndex:1},other={playerListIndex:2};
    const g={getPlayerNumber:(p:any)=>p.playerListIndex};
    const rule={name:"AUTHORED_FACTORY",type:ObjectType.Building,index:513};
    const action=(p:any=local,item:any=rule,queue=QueueType.Structures,op=UpdateType.Add,quantity=1)=>{
        const a=new UpdateQueueAction(g as any);a.player=p as any;
        Object.assign(a,{item,queueType:queue,updateType:op,quantity});return a;
    };
    const replay=new Replay(),recorder=new ReplayRecorder(g,replay);
    recorder.recordActions(10,[action(),action(other),action(local,{...rule,index:514}),action(local,{...rule,type:ObjectType.Infantry}),
        action(local,rule,QueueType.Armory),action(local,rule,QueueType.Structures,UpdateType.Cancel),
        action(local,rule,QueueType.Structures,UpdateType.Add,2),action(local,rule,QueueType.Structures,UpdateType.Resume)]);
    recorder.recordActions(23,[action()]);
    const fields={playerId:1,minimumTick:11,actionType:ActionType.UpdateQueue,queueType:QueueType.Structures,updateType:UpdateType.Add,
        technoIndex:513,objectType:ObjectType.Building,quantity:1};
    const r=replay.actionRecords;
    expect(findOwnedQueueAdmissionTick(r,fields)).toBe(23);
    expect(findOwnedQueueAdmissionTick(r.slice(0,8),fields)).toBeUndefined();
    expect(findOwnedQueueAdmissionTick(r.slice(0,1),{...fields,minimumTick:0})).toBe(10);
    for(const wrong of r.slice(1,8))expect(findOwnedQueueAdmissionTick([wrong],{...fields,minimumTick:0})).toBeUndefined();
    expect(findOwnedQueueAdmissionTick([{...r[8],tick:NaN}],fields)).toBeUndefined();
    expect(findOwnedQueueAdmissionTick([{...r[8],actionType:ActionType.SelectUnits}],fields)).toBeUndefined();
    expect(findOwnedQueueAdmissionTick([{...r[8],data:r[8].data.subarray(0,8)}],fields)).toBeUndefined();
    expect(findOwnedQueueAdmissionTick([{...r[8],data:Uint8Array.from([...r[8].data,0])}],fields)).toBeUndefined();
    // A legitimate nonzero byte-offset is not a reason to read neighboring data.
    const padded=new Uint8Array(11);padded.set(r[8].data,1);
    expect(findOwnedQueueAdmissionTick([{...r[8],data:padded.subarray(1,10)}],fields)).toBe(23);
});
