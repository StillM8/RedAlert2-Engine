import { expect, test } from "bun:test";
import { ChannelType } from "@/engine/sound/ChannelType";
import { PointerType } from "@/engine/type/PointerType";
import { OrderFactory } from "@/game/order/OrderFactory";
import { OrderFeedbackType } from "@/game/order/OrderFeedbackType";
import { OrderType } from "@/game/order/OrderType";
import { SoundHandler } from "@/gui/screen/game/SoundHandler";
import { ActionFilter, DefaultActionHandler } from "@/gui/screen/game/worldInteraction/DefaultActionHandler";
import { UnitSelectionHandler } from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import { carryallSkirmish } from "../helpers/AresCarryallSkirmish";

const moveCue="AuthoredMoveCue", pickupCue="AuthoredPickupCue";
function bench(tags:string, edition:"none"|"0.4.0.2"="0.4.0.2", cargoOwner="Blue", cargoTags=""){
    const s=carryallSkirmish(`VoiceMove=${moveCue}\n${tags}`,cargoTags,cargoOwner,[],"VAN",edition);
    const sounds:{id:string,channel:ChannelType}[]=[];
    const events:{orderType:OrderType,feedbackType:OrderFeedbackType}[]=[];
    const selection=s.game.getUnitSelection();
    const selector=new UnitSelectionHandler(undefined,undefined,s.blue,selection,undefined,2);
    selector.selectSingleUnit(s.carrier);
    const mouse=DefaultActionHandler.factory({createTransientAnim(){}},selection,selector,s.blue,s.game.map,s.game,s.game.rules.audioVisual);
    // Each distinct command is a fresh feedback listener so wall-clock voice
    // debouncing cannot obscure its symbolic cue. No sound playback occurs.
    function feedback(unit:any,orderType:OrderType,feedbackType:OrderFeedbackType,target:any,listener=s.blue){
        const handler=new SoundHandler(s.game,{}, {},{play:(id:string,channel:ChannelType)=>sounds.push({id,channel})},s.game.events,{}, {},listener);
        handler.handleOrderPushed(unit,orderType,feedbackType,target);
    }
    mouse.onOrder.subscribe(({orderType,target,feedbackType,feedbackUnit})=>{
        events.push({orderType,feedbackType});
        feedback(feedbackUnit||s.carrier,orderType,feedbackType,target);
        if(target.obj) s.api.orderUnits([s.carrier.id],orderType,target.obj.id);
        else s.api.orderUnits([s.carrier.id],orderType,target.tile.rx,target.tile.ry);
    });
    function click(hover:any){
        const selected=selection.getSelectedUnits();
        mouse.update(hover,selected,false,{});
        const pointer=mouse.getPointerType(false);
        mouse.execute(hover,selected,ActionFilter.All,false,false,{});
        return pointer;
    }
    const clickPickup=()=>click({gameObject:s.cargo,tile:s.cargo.tile});
    const clickTile=(x:number,y:number)=>click({tile:s.game.map.tiles.getByMapCoords(x,y)});
    const target=()=>s.game.createTarget(s.cargo,s.cargo.tile);
    return {...s,sounds,events,feedback,clickPickup,clickTile,target};
}
const cue=(id:string)=>({id,channel:ChannelType.Effect});

test("selected Phobos pickup cue follows real hover click, delivery and ordinary move",()=>{
    const s=bench(`VoicePickup=${pickupCue}`);
    try{
        expect(s.game.rules.phobosEdition).toBe("0.4.0.2");
        expect(s.clickPickup()).toBe(PointerType.Move);
        expect(s.events).toEqual([{orderType:OrderType.Carryall,feedbackType:OrderFeedbackType.Move}]);
        expect(s.sounds).toEqual([cue(pickupCue)]);
        s.until(()=>s.carrier.carryallTrait.cargo===s.cargo);
        expect(s.carrier.carryallTrait.cargo).toBe(s.cargo);
        expect(s.clickTile(24,24)).toBe(PointerType.Move);
        expect(s.events.at(-1)).toEqual({orderType:OrderType.Carryall,feedbackType:OrderFeedbackType.Move});
        expect(s.sounds).toEqual([cue(pickupCue),cue(moveCue)]);
        s.until(()=>s.cargo.isSpawned);
        expect(s.cargo.isSpawned).toBe(true);
        expect([s.cargo.tile.rx,s.cargo.tile.ry]).toEqual([24,24]);
        expect(s.carrier.carryallTrait.cargo).toBeUndefined();
        s.clickTile(23,23);
        expect(s.events.at(-1)).toEqual({orderType:OrderType.Move,feedbackType:OrderFeedbackType.Move});
        expect(s.sounds).toEqual([cue(pickupCue),cue(moveCue),cue(moveCue)]);
    }finally{s.close();}
});

test("selected Phobos absent or blank pickup cue retains move acknowledgment",()=>{
    for(const tags of ["","VoicePickup=","VoicePickup=   "]){
        const s=bench(tags);
        try{
            expect(s.carrier.rules.phobosVoicePickup).toBeUndefined();
            expect(s.clickPickup()).toBe(PointerType.Move);
            expect(s.sounds).toEqual([cue(moveCue)]);
            s.until(()=>s.carrier.carryallTrait.cargo===s.cargo);
            expect(s.carrier.carryallTrait.cargo).toBe(s.cargo);
        }finally{s.close();}
    }
});

test("stock carryall ignores authored Phobos pickup cue on actual pickup",()=>{
    const s=bench(`VoicePickup=${pickupCue}`,"none");
    try{
        expect(s.game.rules.phobosEdition).toBe("none");
        expect(s.clickPickup()).toBe(PointerType.Move);
        expect(s.sounds).toEqual([cue(moveCue)]);
        s.until(()=>s.carrier.carryallTrait.cargo===s.cargo);
        expect(s.carrier.carryallTrait.cargo).toBe(s.cargo);
    }finally{s.close();}
});

test("enemy and disallowed actual carryall targets never receive pickup acknowledgment",()=>{
    for(const [owner,tags] of [["Amber",""],["Blue","Carryall.Allowed=no"]]){
        const s=bench(`VoicePickup=${pickupCue}`,"0.4.0.2",owner,tags);
        try{
            const order=new OrderFactory(s.game,s.game.map).create(OrderType.Carryall).set(s.carrier,s.target());
            expect(order.isAllowed()).toBe(false);
            s.clickPickup();
            expect(s.sounds).not.toContainEqual(cue(pickupCue));
            // Even a stale/misrouted Move-feedback event must not override.
            s.sounds.length=0;
            s.feedback(s.carrier,OrderType.Carryall,OrderFeedbackType.Move,s.target());
            expect(s.sounds).toEqual([cue(moveCue)]);
            s.step();expect(s.carrier.carryallTrait.cargo).toBeUndefined();
        }finally{s.close();}
    }
});

test("noncarryall aircraft and nonlocal listeners retain existing move feedback",()=>{
    const plain=bench(`Carryall=no\nVoicePickup=${pickupCue}`);
    try{
        expect(plain.carrier.carryallTrait).toBeUndefined();
        expect(plain.carrier.rules.phobosVoicePickup).toBeUndefined();
        plain.clickTile(23,23);
        expect(plain.events.at(-1)).toEqual({orderType:OrderType.Move,feedbackType:OrderFeedbackType.Move});
        expect(plain.sounds).toEqual([cue(moveCue)]);
    }finally{plain.close();}
    const s=bench(`VoicePickup=${pickupCue}`);
    try{
        expect(new OrderFactory(s.game,s.game.map).create(OrderType.Carryall).set(s.carrier,s.target()).isAllowed()).toBe(true);
        s.feedback(s.carrier,OrderType.Carryall,OrderFeedbackType.Move,s.target(),s.game.getPlayerByName("Amber"));
        expect(s.sounds).toEqual([cue(moveCue)]);
    }finally{s.close();}
});
