import {expect,test} from "bun:test";
import {SoloPlayTurnManager, type SoloResumeData} from "@/network/gamestate/SoloPlayTurnManager";

// A checkpoint belongs before this tick's commands, not after the turn.
function fixture(hashes: {tick:number;hash:number}[]|undefined, snapshots=true) {
    const calls:string[]=[];
    const human={};let value=15;
    const game:any={currentTick:0,campaignMode:true,soloCampaignSelection:true,localPlayer:human,
        getSoloCampaignHuman:()=>human,getPlayer:()=>human,getHash(){calls.push("hash:"+this.currentTick);return value;},
        update(){calls.push("advance:"+this.currentTick++);value++;}};
    const resume:SoloResumeData={untilTick:3,
        records:[{tick:1,playerId:0,actionType:16,data:new Uint8Array()}],
        actionFactory:{create:()=>({unserialize(){},process(){calls.push("command");value+=20;}})},
        hashCheckpoints:hashes,...(snapshots?{worldState:{},extensionState:{},
        restoreWorldState(){calls.push("world");},restoreExtensionState(){calls.push("extension");}}:{})};
    const manager=new SoloPlayTurnManager(game,human,{dequeueAll:()=>[]},undefined,undefined,resume);
    return {manager,game,calls};
}
test.each([true,false])("campaign catch-up validates before commands and preserves recorded-only/snapshot path (%s)",snapshots=>{
    const {manager,calls}=fixture([{tick:1,hash:16},{tick:2,hash:37}],snapshots);
    while(manager.isResuming())manager.doGameTurn(0);
    expect(calls).toEqual(["advance:0","hash:1","command","advance:1","hash:2","advance:2",...(snapshots?["world","extension"]:[])]);
});
test("mismatch at recorded historical boundary stops before commands, next update and strict snapshot application",()=>{
    const {manager,game,calls}=fixture([{tick:1,hash:36}]);
    manager.doGameTurn(0);expect(()=>manager.doGameTurn(0)).toThrow(/tick 1/);
    expect(calls).toEqual(["advance:0","hash:1"]);expect(game.currentTick).toBe(1);
    expect(manager.getErrorState()).toBe(true);expect(manager.doGameTurn(0)).toBe(false);
});
test("legacy absent checkpoint does not require any historical hash calculation",()=>{
    const {manager,calls}=fixture(undefined);while(manager.isResuming())manager.doGameTurn(0);
    expect(calls).toEqual(["advance:0","command","advance:1","advance:2","world","extension"]);
});
test("end-frontier sample checks the restored boundary and no later turn; future or conflicting evidence is refused",()=>{
    const {manager,calls}=fixture([{tick:3,hash:38}]);while(manager.isResuming())manager.doGameTurn(0);
    expect(calls.slice(-3)).toEqual(["world","extension","hash:3"]);
    expect(()=>fixture([{tick:4,hash:39}])).toThrow(/checkpoint at tick 4/);
    expect(()=>fixture([{tick:1,hash:16},{tick:1,hash:36}])).toThrow(/checkpoint at tick 1/);
});
test("zero-frontier record-only checksum is checked without running an extra game tick",()=>{
    let checks=0;
    const game:any={campaignMode:true,soloCampaignSelection:true,currentTick:0,getHash(){checks++;return 99;}};
    const manager=new SoloPlayTurnManager(game,{}, {dequeueAll:()=>[]},undefined,undefined,{
        untilTick:0,records:[],actionFactory:{},hashCheckpoints:[{tick:0,hash:99}]});
    expect(manager.isResuming()).toBe(true);expect(manager.doGameTurn(0)).toBe(true);
    expect(manager.isResuming()).toBe(false);expect(checks).toBe(1);expect(game.currentTick).toBe(0);
});
test("noncampaign solo resume retains its previous policy",()=>{
    const game:any={campaignMode:false,currentTick:0,update(){this.currentTick++;},getHash(){throw Error("unexpected");}};
    const manager=new SoloPlayTurnManager(game,{}, {dequeueAll:()=>[]},undefined,undefined,
        {untilTick:2,records:[],actionFactory:{},hashCheckpoints:[{tick:1,hash:123}]});
    while(manager.isResuming())manager.doGameTurn(0);
    expect(game.currentTick).toBe(2);expect(manager.getErrorState()).toBe(false);
});
