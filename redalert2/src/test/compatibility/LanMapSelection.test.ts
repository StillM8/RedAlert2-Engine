import { expect,test } from "bun:test";
import { MapDigest } from "@/engine/MapDigest";
import { authoredLanFile,createLanMapFixture } from "../helpers/LanMapRoom";
const digest=(f:any)=>f?MapDigest.compute(f):undefined;
test("connected LAN guests receive the new exact custom map and keep their configured slot and AI",async()=>{
    const f=createLanMapFixture();
    try{
        const a=authoredLanFile("a.map","first",true),b=authoredLanFile("b.map","second",true);
        f.initial(a);f.connect();await f.flush();
        expect(f.host.getSnapshot().canStart).toBe(true);expect(digest(f.guest.getResolvedCustomMapFile())).toBe(digest(a));
        const guest=f.guest.getSnapshot().roomState!.humanAssignments.find(p=>p.peerId==="guest")!;
        await f.guest.requestSlotConfig(guest.slotIndex,{countryId:1,colorId:3,startPos:1,teamId:0});await f.flush();
        f.setBot();await f.flush();await f.guest.setReady(true);await f.flush();
        f.change(b);
        expect(f.host.getSnapshot().canStart).toBe(false);
        await f.flush();
        const next=f.host.getSnapshot().roomState!;
        expect(next.gameOpts.humanPlayers[1]).toMatchObject({name:"Amber",countryId:1,colorId:3,startPos:1,teamId:0});
        expect(next.gameOpts.aiPlayers[2]?.difficulty).toBeDefined();expect(next.gameOpts.credits).toBe(4500);
        expect(f.guest.getSnapshot().roomState!.gameOpts.mapName).toBe("b.map");
        expect(digest(f.guest.getResolvedCustomMapFile())).toBe(digest(b));expect(f.host.getSnapshot().canStart).toBe(true);
        const launches:any[]=[];f.guest.onLaunch.subscribe(d=>launches.push(d));
        const host=f.host.startGame({screenType:0});await f.flush();
        expect(launches).toHaveLength(1);expect(host.gameOpts.mapDigest).toBe(digest(b));expect(launches[0].gameOpts.mapDigest).toBe(digest(b));
    }finally{f.dispose();}
});
test("official LAN maps require actual matching guest bytes before Start",async()=>{
    for(const variant of [undefined,"wrong","exact"]){
        const f=createLanMapFixture();
        try{
            const a=authoredLanFile("official.map","exact");
            if(variant)f.cache[1].set(a.filename,authoredLanFile(a.filename,variant));
            f.initial(a,true);f.connect();await f.flush();
            expect(f.host.getSnapshot().canStart).toBe(variant==="exact");
            expect(f.guest.getSnapshot().localMapFileReady).toBe(variant==="exact");
        }finally{f.dispose();}
    }
});
test("late completed transfer from earlier A is not completion for A selected again",async()=>{
    const f=createLanMapFixture();
    try{
        const a=authoredLanFile("a.map","A",true),b=authoredLanFile("b.map","B",true);
        f.initial(a);f.connect();await f.flush(e=>e.payload.type==="map-complete");
        const old=f.messages.find(e=>e.payload.type==="map-complete");
        expect(old).toBeDefined();expect(f.host.getSnapshot().canStart).toBe(false);
        f.change(b);await f.flush(e=>e.payload.type==="map-complete");
        f.change(a);await f.flush(e=>e.payload.type==="map-complete");
        f.deliver(old);
        expect(f.host.getSnapshot().canStart).toBe(false);
        await f.flush();
        expect(f.host.getSnapshot().canStart).toBe(true);
        expect(digest(f.guest.getResolvedCustomMapFile())).toBe(digest(a));
    }finally{f.dispose();}
});
test("late chunk and forged Start from previous selection cannot corrupt selected bytes",async()=>{
    const f=createLanMapFixture();
    try{
        const a=authoredLanFile("a.map","A",true),b=authoredLanFile("b.map","B",true);
        f.initial(a);f.connect();await f.flush(e=>e.payload.type==="map-chunk");
        const stale=f.messages.filter(e=>e.payload.type==="map-chunk");
        expect(stale.length).toBeGreaterThan(1);
        f.change(b);await f.flush(e=>stale.includes(e));
        expect(f.host.getSnapshot().canStart).toBe(true);
        for(const old of stale)f.deliver(old);
        expect(digest(f.guest.getResolvedCustomMapFile())).toBe(digest(b));
        const launched:any[]=[];f.guest.onLaunch.subscribe(d=>launched.push(d));
        const state=f.host.getSnapshot().roomState!,descriptor={kind:"lan",roomId:"loopback",gameId:"stale",hostPeerId:"host",
            timestamp:Date.now(),localPeerId:"guest",localPlayerName:"Amber",gameOpts:{...state.gameOpts,mapName:a.filename,mapDigest:digest(a)},
            mapSelectionId:stale[0].payload.mapSelectionId,contentIdentity:state.contentIdentity,humanAssignments:state.humanAssignments,mapTransferStateByPeerId:{},returnRoute:{screenType:0}};
        f.deliver({to:"guest",from:{id:"host",name:"Blue"},payload:{type:"start-game",descriptor},timestamp:Date.now()});
        expect(launched).toHaveLength(0);
    }finally{f.dispose();}
});
test("a reconnected member needs a fresh acknowledgement, even for cached verified official bytes",async()=>{
    const f=createLanMapFixture();
    try{
        const a=authoredLanFile("official.map","exact");
        f.cache[1].set(a.filename,a);
        f.initial(a,true);f.connect();await f.flush();
        expect(f.host.getSnapshot().canStart).toBe(true);
        f.reconnectStatus("connecting");await f.flush();
        expect(f.host.getSnapshot().canStart).toBe(false);
        f.reconnectStatus("connected");await f.flush(e=>e.payload.type==="map-complete");
        expect(f.host.getSnapshot().canStart).toBe(false);
        await f.flush();expect(f.host.getSnapshot().canStart).toBe(true);
    }finally{f.dispose();}
});
