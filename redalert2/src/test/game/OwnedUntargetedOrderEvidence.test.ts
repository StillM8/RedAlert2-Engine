import {test,expect} from "bun:test";
import {SelectUnitsAction} from "@/game/action/SelectUnitsAction";
import {OrderUnitsAction} from "@/game/action/OrderUnitsAction";
import {ActionType} from "@/game/action/ActionType";
import {OrderType} from "@/game/order/OrderType";
import {findOwnedUntargetedOrderTick} from "@/test/helpers/OwnedUntargetedOrderEvidence";

test("untargeted owned qualification binds exact current serialized actor and same-tick player command",()=>{
    const binding={playerId:1,minimumTick:20,actorId:1234,selectionAction:ActionType.SelectUnits,
        orderAction:ActionType.OrderUnits,order:OrderType.DeploySelected};
    const select=(ids:number[],tick=22,playerId=1)=>{
        const a=new SelectUnitsAction(undefined,undefined as any);a.unitIds=ids;
        return {tick,playerId,actionType:ActionType.SelectUnits,data:a.serialize()};
    };
    const order=(type=OrderType.DeploySelected,tick=22,playerId=1,target?:any)=>{
        const a=new OrderUnitsAction(undefined,undefined,undefined,undefined);a.orderType=type;a.target=target;
        return {tick,playerId,actionType:ActionType.OrderUnits,data:a.serialize()};
    };
    expect(findOwnedUntargetedOrderTick([select([1234]),order()],binding)).toBe(22);
    expect(findOwnedUntargetedOrderTick([select([1235]),order()],binding)).toBeUndefined();
    expect(findOwnedUntargetedOrderTick([select([1234,1235]),order()],binding)).toBeUndefined();
    expect(findOwnedUntargetedOrderTick([select([1234]),order(OrderType.DeploySelected,23)],binding)).toBeUndefined();
    expect(findOwnedUntargetedOrderTick([select([1234]),order(OrderType.DeploySelected,22,0)],binding)).toBeUndefined();
    expect(findOwnedUntargetedOrderTick([select([1234],22,0),order()],binding)).toBeUndefined();
    expect(findOwnedUntargetedOrderTick([select([1234],19),order(OrderType.DeploySelected,19)],binding)).toBeUndefined();
    expect(findOwnedUntargetedOrderTick([select([1234]),order(OrderType.Stop)],binding)).toBeUndefined();
    expect(findOwnedUntargetedOrderTick([select([1234]),select([1235]),order()],binding)).toBeUndefined();
    expect(findOwnedUntargetedOrderTick([select([1234]),order(OrderType.DeploySelected,22,1,{tile:{rx:15,ry:15},obj:{id:1234},getBridge:()=>undefined})],binding)).toBeUndefined();
});
