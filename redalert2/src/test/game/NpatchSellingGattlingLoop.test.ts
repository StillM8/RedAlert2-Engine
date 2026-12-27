import {expect,test} from "bun:test";
import {runSellingGattlingLoop} from "@/test/helpers/NpatchSellingGattlingLoop";
import {BuildStatus} from "@/game/gameobject/BuildStatus";
import {GameEventBus} from "@/game/GameEventBus";
import {WeaponFireEvent} from "@/game/event/WeaponFireEvent";
import {BuildStatusChangeEvent} from "@/game/event/BuildStatusChangeEvent";
import {SoundControl} from "@/engine/sound/SoundSpecs";
import {SoundHandler} from "@/gui/screen/game/SoundHandler";

test("actual #169 gattling building stops its own symbolic firing loop on owner sale, before removal",async()=>{
    const a=await runSellingGattlingLoop();
    expect(a.initial.hostActive).toHaveLength(1);
    expect(a.foreign.hostActive).toEqual(a.initial.hostActive);
    expect(a.statusEvents[0]).toMatchObject({owner:"Blue",host:BuildStatus.BuildDown,spawned:true,hostActive:[]});
    expect(a.buildDown).toMatchObject({host:BuildStatus.BuildDown,spawned:true,disabled:true,hostActive:[]});
    expect(a.afterPoll.hostActive).toEqual([]);
    expect(a.sales[0]).toMatchObject({owner:"Blue",spawned:false,hostActive:[]});
    expect(a.sold.credits).toBe(a.initial.credits+100);
    expect(a.hostShotAfter).toEqual([]);
    expect(a.hostStops).toBe(1);
    expect(a.otherStops).toBe(0);
    expect(a.initial.otherActive).toEqual(a.final.otherActive);
});
test("stock gattling and #169 ordinary building retain normal polling and never stop another building's loop",async()=>{
    for(const [edition,mode] of [["none","gattling"],["extended-169","ordinary"]] as const){
        const a=await runSellingGattlingLoop(edition,mode);
        expect(a.statusEvents[0].hostActive).toEqual(a.initial.hostActive);
        expect(a.buildDown.hostActive).toEqual(a.initial.hostActive);
        expect(a.afterPoll.hostActive).toEqual([]);
        expect(a.sales[0]).toMatchObject({owner:"Blue",spawned:false,hostActive:[]});
        expect(a.hostStops).toBe(1);
        expect(a.otherStops).toBe(0);
        expect(a.final.otherActive).toEqual(a.initial.otherActive);
        expect(a.hostShotAfter).toEqual([]);
    }
});
test("a nonloop firing report has no handle to stop during genuine sale",async()=>{
    const a=await runSellingGattlingLoop("extended-169","one-shot");
    expect(a.trace.some(t=>t.name==="ProbeReport"&&t.kind==="start"&&!t.loop)).toBe(true);
    expect(a.initial.hostActive).toEqual([]);
    expect(a.statusEvents[0].hostActive).toEqual([]);
    expect(a.hostStops).toBe(0);
    expect(a.final.otherActive).toEqual(a.initial.otherActive);
    expect(a.otherStops).toBe(0);
});

// Separate event-level robustness control; the sale qualification above is
// real gameplay. Re-delivery must not call stop twice or consume another loop.
test("duplicate build-down notifications retire an existing #169 loop exactly once",()=>{
    const events=new GameEventBus(),owner={name:"Blue"};
    const building={rules:{isGattling:true},isBuilding:()=>true,owner,position:{worldPosition:{x:1,y:0,z:1}}};
    const weapon={rules:{report:["ProbeLoop"]},warhead:{rules:{electricAssault:false}}};
    let stops=0,playing=true;
    const handle={isPlaying:()=>playing,stop(){stops++;playing=false;}};
    const sound=new SoundHandler({rules:{npatchEdition:"extended-169"}},{playEffect:()=>handle},{},{getSoundSpec:()=>({control:new Set([SoundControl.Loop])})},events,{},{},owner);
    sound.init();
    try{
        events.dispatch(new WeaponFireEvent(weapon,building));
        const change=new BuildStatusChangeEvent(building,BuildStatus.BuildDown);
        events.dispatch(change);events.dispatch(change);
        expect(stops).toBe(1);expect(playing).toBe(false);
        sound.dispose();expect(stops).toBe(1);
    }finally{sound.dispose();}
});
