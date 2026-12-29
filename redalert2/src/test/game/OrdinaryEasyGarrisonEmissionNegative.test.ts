import {test,expect} from "bun:test";
import {ActionType} from "@/game/action/ActionType";
import {OrderType} from "@/game/order/OrderType";
import {AiDifficulty} from "@/game/gameopts/GameOpts";
import {beginOrdinaryEasyGarrisonPair,observeOrdinaryEasyGarrisonPushedRef,recordOrdinaryEasyGarrisonPair,
    takeOrdinaryEasyGarrisonEmission,withOrdinaryEasyGarrisonEmission} from "@/game/gameobject/task/OrdinaryEasyGarrisonEmission";

/** Rejection-only private metadata identity tests. These intentionally
 * fabricated object refs are NEVER real queued actions, never processed by
 * a game/BotManager, never positive gameplay or provenance evidence.
 * Actual positive proof is exclusively the genuine Easy authored scenario. */
function negativeScope(){
    const api={},mission={},owner={isAi:true,aiDifficulty:AiDifficulty.Easy};
    const actor={id:4,owner},host={id:3},game={currentTick:905,
        world:{hasObjectId:(id:number)=>id===4||id===3,getObjectById:(id:number)=>id===4?actor:host}};
    const select=()=>({actionType:ActionType.SelectUnits,player:owner,unitIds:[actor.id]});
    const order=()=>({actionType:ActionType.OrderUnits,player:owner,orderType:OrderType.Occupy,queue:false,target:{obj:host}});
    function offer(s:ReturnType<typeof select>,o:ReturnType<typeof order>|undefined){
        withOrdinaryEasyGarrisonEmission(api,mission,905,[actor.id],host.id,()=>{
            beginOrdinaryEasyGarrisonPair(api,[actor.id],OrderType.Occupy,host.id,undefined,undefined);
            observeOrdinaryEasyGarrisonPushedRef(api,s,"select");
            if(o){
                observeOrdinaryEasyGarrisonPushedRef(api,o,"order");
                recordOrdinaryEasyGarrisonPair(api,game,s,o);
            }
        });
    }
    return {select,order,offer,api};
}
test("rejection-only emission metadata: repeated Occupy ref revokes earlier receipt and third offer never remints",()=>{
    const f=negativeScope(),o=f.order();
    f.offer(f.select(),o);
    f.offer(f.select(),o);
    expect(takeOrdinaryEasyGarrisonEmission(o)).toBeUndefined();
    f.offer(f.select(),o);
    expect(takeOrdinaryEasyGarrisonEmission(o)).toBeUndefined();
});
test("rejection-only emission metadata: duplicate Select ref revokes old and new pair identities",()=>{
    const f=negativeScope(),s=f.select(),old=f.order(),other=f.order(),third=f.order();
    f.offer(s,old);f.offer(s,other);
    expect(takeOrdinaryEasyGarrisonEmission(old)).toBeUndefined();
    expect(takeOrdinaryEasyGarrisonEmission(other)).toBeUndefined();
    f.offer(s,third);expect(takeOrdinaryEasyGarrisonEmission(third)).toBeUndefined();
});
test("rejection-only emission metadata: Select-only early repeat and unrelated reuse invalidate both refs",()=>{
    const f=negativeScope(),s=f.select(),o=f.order();
    f.offer(s,o);f.offer(s,undefined);
    expect(takeOrdinaryEasyGarrisonEmission(o)).toBeUndefined();
    const again=f.order();f.offer(s,again);expect(takeOrdinaryEasyGarrisonEmission(again)).toBeUndefined();
    const s2=f.select(),o2=f.order();f.offer(s2,o2);
    observeOrdinaryEasyGarrisonPushedRef({unrelated:true},o2,"order");
    expect(takeOrdinaryEasyGarrisonEmission(o2)).toBeUndefined();
});
test("rejection-only emission metadata: attempted consumption cannot make either reference reusable",()=>{
    const f=negativeScope(),s=f.select(),o=f.order();
    f.offer(s,o);void takeOrdinaryEasyGarrisonEmission(o); // discard; no synthetic positive assertion
    f.offer(f.select(),o);expect(takeOrdinaryEasyGarrisonEmission(o)).toBeUndefined();
    const other=f.order();f.offer(s,other);expect(takeOrdinaryEasyGarrisonEmission(other)).toBeUndefined();
});
