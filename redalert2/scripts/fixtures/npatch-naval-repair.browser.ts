import {runNavalRepair,startNavalRepair} from "@/test/helpers/NpatchNavalRepair";
import {OrderType} from "@/game/order/OrderType";
const w=window as any;
w.runNavalRepair=runNavalRepair;
w.runNavalRepairThenMove=()=>{
    const a=startNavalRepair({explicit:true});
    try{
        a.step(8);const before=a.read();a.issue();a.step(40);const refused=a.read();
        a.actions.orderUnits([a.vessel.id],OrderType.Move,21,24);for(let i=0;i<220&&a.read().tile.join(",")!=="21,24";i++)a.step();
        return {before,refused,arrived:a.read()};
    }finally{a.dispose();}
};
