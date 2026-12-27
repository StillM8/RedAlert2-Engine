import {startBranchingCampaign} from "./BranchingCampaign";
import {OrderType} from "@/game/order/OrderType";
export function cellMission(event:number,param:string,house:number,triggerOwner="Lead"){
    const map=(s:string)=>s.replace("[Triggers]",`[Triggers]\nENTER=${triggerOwner},<none>,Specific entry,0,1,1,1,0`)
        .replace("[Tags]","[Tags]\nENTRYTAG=0,Gate,ENTER").replace("[Events]",`[Events]\nENTER=1,${event},2,${house},${param}`)
        .replace("[Actions]","[Actions]\nENTER=1,56,0,22,0,0,0,0,0")
        .replace("[VariableNames]","[VariableNames]\n22=Entered,0")+`\n[CellTags]
22021=ENTRYTAG
[AITargetTypes]
first=DEPOT,VAN
units=VaN,mEcHaNiC
`;
    const run=startBranchingCampaign(undefined,undefined,1,map);
    const courier=run.game.world.getAllObjects().find(o=>o.name==="MECHANIC"&&o.tile.ry===22)!;
    const read=()=>[run.game.currentTick,courier.tile.rx,courier.tile.ry,!!run.game.triggers.getLocalVariable("22")] as const;
    return {read, step:run.step, dispose:run.dispose, move:(x:number,y:number)=>run.actions.orderUnits([courier.id],OrderType.Move,x,y)};
}
