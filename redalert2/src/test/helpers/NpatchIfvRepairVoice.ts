import { startOrganicRepair } from "./NpatchOrganicRepair";
import { ActionFilter, DefaultActionHandler } from "@/gui/screen/game/worldInteraction/DefaultActionHandler";
import { CombatantUi } from "@/gui/screen/game/CombatantUi";
import { SoundHandler } from "@/gui/screen/game/SoundHandler";
import { OrderType } from "@/game/order/OrderType";
import { PointerType } from "@/engine/type/PointerType";

export type IfvVoiceCase="native"|"stock"|"per-type"|"custom-authored"|"custom-global"|"missing"|"ordinary"|"gun"|"organic"|"force"|"non-engineer";
export function runIfvRepairVoice(kind:IfvVoiceCase="native"){
    const g=startOrganicRepair({edition:kind==="stock"?"none":"extended-169",ordinary:kind==="ordinary",repairEngineer:kind!=="non-engineer",
        voiceFixture:{nativeIfv:kind!=="custom-authored"&&kind!=="custom-global",
            global:kind==="missing"?undefined:"GlobalRepair",perType:kind==="per-type"||kind==="custom-authored"?"TypeRepair":undefined}});
    try {
        const {game,host,plate,queue,factory,actions}=g,local=host.owner;
        if(kind==="gun"){
            actions.orderUnits([host.id],OrderType.Deploy,host.id);
            g.wait(()=>host.transportTrait.units.length===0&&host.primaryWeapon?.name==="STANDARD","Actual unload did not restore gun");
            g.step(30);
        }
        const target=kind==="organic"?g.unit("HUSK"):kind==="gun"?game.getPlayerByName("Amber").getOwnedObjects().find(o=>o.name==="HUSK"):plate;
        const selection=game.getUnitSelection();selection.addToSelection(host);
        const handler=DefaultActionHandler.factory({createTransientAnim(){}},selection,{getSelectedUnits:()=>selection.getSelectedUnits()},local,game.map,game,{});
        const sounds:string[]=[],orders:number[]=[],wins:number[]=[];
        const audio=new SoundHandler(game,{},{},{play:(id:string)=>sounds.push(id)},{},{},{},local);
        const ui=new CombatantUi(game,local,true,queue,factory,{},{},{},audio,{},{},{},{},{},{},{},{},{},{},{},{},{},{});
        handler.onOrder.subscribe(({orderType,target,feedbackUnit,feedbackType})=>{
            orders.push(orderType);wins.push(feedbackUnit?.id);
            (ui as any).pushOrder(orderType,target,feedbackType,feedbackUnit);
        });
        const hover={tile:target.tile,gameObject:target};
        const mods=kind==="force"?{ctrlKey:true}:{};
        handler.update(hover,[host],false,mods);
        const pointer=handler.getPointerType(false);
        const accepted=handler.execute(hover,[host],ActionFilter.NoSelect,false,false,mods);
        const before=target.healthTrait.getHitPoints(),shotStart=g.shots.length,hashes:number[]=[];
        for(let i=0;i<90;i++){g.step();hashes.push(game.getHash());}
        return {kind,accepted,orders,sounds,repairCursor:pointer===PointerType.RepairMove,
            winningActor:wins.length===1&&wins[0]===host.id,before,after:target.healthTrait.getHitPoints(),
            gun:host.primaryWeapon?.name,shots:g.shots.slice(shotStart),booked:g.booked,
            occupants:host.transportTrait?.units.length??0,hashes};
    }finally{g.dispose();}
}
