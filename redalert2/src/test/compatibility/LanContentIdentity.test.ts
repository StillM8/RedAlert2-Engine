import { describe, expect, test } from "bun:test";
import { LanRoomSession } from "@/network/lan/LanRoomSession";
import { AiDifficulty } from "@/game/gameopts/GameOpts";
import { LAN_CUSTOM_AI_BLOCK_REASON } from "@/game/gameopts/LanAiPolicy";
import { authoredLanFile,createLanMapFixture } from "../helpers/LanMapRoom";
import { blockedExitIdentityBefore, blockedExitIdentityAfter } from "../helpers/BlockedInfantryExitIdentity";
import { powerWeaponIdentityAfter, powerWeaponIncompatibleIdentities } from "../helpers/PowerWeaponIdentity";
import { temporalWarpPowerIdentityAfter, temporalWarpPowerIncompatibleIdentities } from "../helpers/TemporalWarpPowerIdentity";
import { aresSimpleDeployDirIdentityAfter, aresSimpleDeployDirIncompatibleIdentities } from "../helpers/AresSimpleDeployDirIdentity";
import { b87BulkIdentityCases } from "../helpers/B87BulkCompatibilityIdentity";
import { b88BulkIdentityCases } from "../helpers/B88BulkCompatibilityIdentity";
import { b89BulkIdentityCases } from "../helpers/B89BulkCompatibilityIdentity";
import { b90BulkIdentityCases } from "../helpers/B90BulkCompatibilityIdentity";
import { aresCrewLeaveRubbleIdentityCases } from "../helpers/AresCrewLeaveRubbleIdentity";
import { b90MergedIdentityCases } from "../helpers/B90MergedCompatibilityIdentity";
import { b91BulkIdentityCases } from "../helpers/B91BulkCompatibilityIdentity";
import { ordinaryPaidUnderwaterIdentityCases } from "../helpers/OrdinaryPaidUnderwaterIdentity";
import { b91UnderwaterUnionIdentityCases } from "../helpers/B91UnderwaterUnionIdentity";
import { b91ShipPaidUnionIdentityCases } from "../helpers/B91ShipPaidUnionIdentity";
import { ordinaryAiConyardPackIdentityCases } from "../helpers/OrdinaryAiConyardPackIdentity";
import { stockTeamTransportIdentityCases } from "../helpers/StockTeamTransportIdentity";
import { stockTeamInfantryDeployIdentityCases } from "../helpers/StockTeamInfantryDeployIdentity";
import { stockTeamWaypointLoopIdentityCases } from "../helpers/StockTeamWaypointLoopIdentity";
import { stockTeamTimedGuardIdentityCases } from "../helpers/StockTeamTimedGuardIdentity";
import { b95CrateShipUnionIdentityCases } from "../helpers/B95CrateShipUnionIdentity";

function createMeshSession(initialRoom = true) {
    let inRoom = initialRoom;
    const appMessageHandlers = new Set<(entry: any, source: any) => void>();
    const snapshotHandlers = new Set<(snapshot: any, source: any) => void>();
    return {
        getSelf: () => ({ id: "self", name: "Self" }),
        getSnapshot: () => ({ isInRoom: inRoom, members: [{ id: "self", name: "Self", isSelf: true, status: "connected" }] }),
        ensureLocalRoom: () => ((inRoom = true), { isInRoom: true, self: { id: "self", name: "Self" }, members: [{ id: "self", name: "Self", isSelf: true, status: "connected" }] }),
        broadcastAppMessage: (payload: any) => { appMessageHandlers.forEach((handler) => handler({ from: { id: "self", name: "Self" }, payload, timestamp: Date.now() }, {})); },
        sendAppMessage: () => undefined,
        onSnapshotChange: {
            subscribe: (handler: any) => { snapshotHandlers.add(handler); return { dispose: () => snapshotHandlers.delete(handler) }; },
            unsubscribe: (handler: any) => { snapshotHandlers.delete(handler); },
        },
        onAppMessage: {
            subscribe: (handler: any) => { appMessageHandlers.add(handler); return { dispose: () => appMessageHandlers.delete(handler) }; },
            unsubscribe: (handler: any) => { appMessageHandlers.delete(handler); },
        },
        _appMessageHandlers: appMessageHandlers,
        _snapshotHandlers: snapshotHandlers,
    };
}

function createRoomSession(contentIdentity: string, initialRoom=true) {
    const mesh = createMeshSession(initialRoom);
    const room = new LanRoomSession(
        mesh as any,
        { getById: () => ({ mpDialogSettings: { mustAlly: false } }) } as any,
        { load: async () => { throw new Error("no map"); } } as any,
        contentIdentity,
    );
    return { room, mesh };
}

describe("LAN content identity validation", () => {
    test("host advertises its content identity in the room state", () => {
        const { room, mesh } = createRoomSession("identity-a");
        room.startHosting({
            gameOpts: {
                gameMode: 0,
                gameSpeed: 4,
                credits: 10000,
                unitCount: 0,
                shortGame: false,
                superWeapons: true,
                buildOffAlly: false,
                mcvRepacks: false,
                cratesAppear: false,
                hostTeams: false,
                destroyableBridges: true,
                multiEngineer: false,
                noDogEngiKills: false,
                mapName: "test.map",
                mapTitle: "Test",
                mapDigest: "0",
                mapSizeBytes: 0,
                maxSlots: 2,
                mapOfficial: true,
                humanPlayers: [{ name: "Self", countryId: 0, colorId: 0, startPos: 0, teamId: 0 }],
                aiPlayers: [],
            },
            slotsInfo: [{ type: 0 }, { type: 0 }],
        });
        const snapshot = room.getSnapshot();
        expect(snapshot.roomState?.contentIdentity).toBe("identity-a");
    });

    test("rejects a state sync with mismatched content identity", () => {
        const { room, mesh } = createRoomSession("identity-a");
        room.startHosting({
            gameOpts: {
                gameMode: 0,
                gameSpeed: 4,
                credits: 10000,
                unitCount: 0,
                shortGame: false,
                superWeapons: true,
                buildOffAlly: false,
                mcvRepacks: false,
                cratesAppear: false,
                hostTeams: false,
                destroyableBridges: true,
                multiEngineer: false,
                noDogEngiKills: false,
                mapName: "test.map",
                mapTitle: "Test",
                mapDigest: "0",
                mapSizeBytes: 0,
                maxSlots: 2,
                mapOfficial: true,
                humanPlayers: [{ name: "Self", countryId: 0, colorId: 0, startPos: 0, teamId: 0 }],
                aiPlayers: [],
            },
            slotsInfo: [{ type: 0 }, { type: 0 }],
        });
        // Simulate a mismatched state sync from another peer
        const originalState = room.getSnapshot().roomState!;
        const mismatched = {
            ...originalState,
            contentIdentity: "identity-b",
        };
        (room as any).handleStateSync(
            { id: "peer", name: "Peer" },
            { type: "state-sync", state: mismatched },
        );
        // The room should retain its original identity
        expect(room.getSnapshot().roomState?.contentIdentity).toBe("identity-a");
    });

    test("rejects a start-game descriptor with mismatched content identity", () => {
        const { room } = createRoomSession("identity-a");
        const launches: any[] = [];
        room.onLaunch.subscribe((_source, descriptor) => launches.push(descriptor));
        (room as any).handleStartGame(
            { id: "peer", name: "Peer" },
            {
                type: "start-game",
                descriptor: {
                    contentIdentity: "identity-b",
                    gameId: "g1",
                    timestamp: Date.now(),
                    hostPeerId: "peer",
                    localPeerId: "peer",
                    localPlayerName: "Peer",
                    gameOpts: {},
                    humanAssignments: [],
                    mapTransferStateByPeerId: {},
                    returnRoute: { screenType: 0 },
                },
            },
        );
        expect(launches).toHaveLength(0);
    });

    test("accepts a matching content identity from the verified room host", async () => {
        const room = createLanMapFixture();
        try {
            room.initial(authoredLanFile("test.map","same"));room.connect();await room.flush();
            const launches:any[]=[];
            room.guest.onLaunch.subscribe(descriptor=>launches.push(descriptor));
            const descriptor=room.host.startGame({screenType:0});
            await room.flush();
            expect(launches).toHaveLength(1);
            expect(launches[0].contentIdentity).toBe(descriptor.contentIdentity);
            expect(launches[0].mapSelectionId).toBe(descriptor.mapSelectionId);
        } finally { room.dispose(); }
    });
});


test("room binds finalized content while inactive, never changes the identity of an advertised session", () => {
    const {room}=createRoomSession("shell",false);
    const modes={getById:()=>({mpDialogSettings:{mustAlly:false}})} as any;
    try {
        expect(room.bindPreparedContent("effective",modes)).toBe(true);
        const file=authoredLanFile("prepared.map","same");
        const opts={gameMode:0,gameSpeed:4,credits:10000,unitCount:0,shortGame:false,superWeapons:true,
            buildOffAlly:false,mcvRepacks:false,cratesAppear:false,hostTeams:false,destroyableBridges:true,multiEngineer:false,
            noDogEngiKills:false,mapName:file.filename,mapTitle:"Test",mapDigest:"0",mapSizeBytes:file.getSize(),maxSlots:2,
            mapOfficial:true,humanPlayers:[{name:"Self",countryId:0,colorId:0,startPos:0,teamId:0}],aiPlayers:[]};
        room.startHosting({gameOpts:opts,slotsInfo:[{type:0},{type:0}]});
        expect(room.getSnapshot().roomState?.contentIdentity).toBe("effective");
        expect(room.bindPreparedContent("effective",modes)).toBe(false);
        expect(()=>room.bindPreparedContent("other",modes)).toThrow(/LAN content changed/);
        expect(room.getSnapshot().roomState?.contentIdentity).toBe("effective");
    }finally{room.dispose();}
});

test("two otherwise matching local rooms cannot launch with different finalized identities",async()=>{
    for(const matching of [true,false]){
        const f=createLanMapFixture(["effective-a",matching?"effective-a":"effective-b"]);
        try{
            const file=authoredLanFile("prepared.map","same");
            f.cache[1].set(file.filename,file);f.initial(file,true);f.connect();await f.flush();
            const launches:any[]=[];f.host.onLaunch.subscribe(d=>launches.push(d));f.guest.onLaunch.subscribe(d=>launches.push(d));
            expect(f.host.getSnapshot().canStart).toBe(matching);
            expect(f.guest.getSnapshot().roomState?.contentIdentity).toBe(matching?"effective-a":undefined);
            if(matching){f.host.startGame({screenType:0});await f.flush();expect(launches).toHaveLength(2);
                expect(launches.every(d=>d.contentIdentity==="effective-a")).toBe(true);}
            else expect(launches).toHaveLength(0);
        }finally{f.dispose();}
    }
});

test("the ordinary blocked infantry retry identity fences otherwise matching local rooms",async()=>{
    for(const matching of [true,false]){
        const f=createLanMapFixture([blockedExitIdentityAfter,matching?blockedExitIdentityAfter:blockedExitIdentityBefore]);
        try{
            const file=authoredLanFile("prepared.map","same");
            f.cache[1].set(file.filename,file);f.initial(file,true);f.connect();await f.flush();
            const launches:any[]=[];f.host.onLaunch.subscribe(d=>launches.push(d));f.guest.onLaunch.subscribe(d=>launches.push(d));
            expect(f.host.getSnapshot().canStart).toBe(matching);
            expect(f.guest.getSnapshot().roomState?.contentIdentity).toBe(matching?blockedExitIdentityAfter:undefined);
            if(matching){f.host.startGame({screenType:0});await f.flush();expect(launches).toHaveLength(2);
                expect(launches.every(d=>d.contentIdentity===blockedExitIdentityAfter)).toBe(true);}
            else expect(launches).toHaveLength(0);
        }finally{f.dispose();}
    }
});


test("otherwise matching local rooms missing any power or weapon revision cannot launch",async()=>{
    for(const identity of [...powerWeaponIncompatibleIdentities,powerWeaponIdentityAfter]){
        const matching=identity===powerWeaponIdentityAfter;
        const f=createLanMapFixture([powerWeaponIdentityAfter,identity]);
        try{
            const file=authoredLanFile("prepared.map","same");
            f.cache[1].set(file.filename,file);f.initial(file,true);f.connect();await f.flush();
            const launches:any[]=[];f.host.onLaunch.subscribe(d=>launches.push(d));f.guest.onLaunch.subscribe(d=>launches.push(d));
            expect(f.host.getSnapshot().canStart).toBe(matching);
            expect(f.guest.getSnapshot().roomState?.contentIdentity).toBe(matching?powerWeaponIdentityAfter:undefined);
            if(matching){f.host.startGame({screenType:0});await f.flush();expect(launches).toHaveLength(2);
                expect(launches.every(d=>d.contentIdentity===powerWeaponIdentityAfter)).toBe(true);}
            else expect(launches).toHaveLength(0);
        }finally{f.dispose();}
    }
});

test("otherwise matching local rooms missing any power, weapon or temporal warp revision cannot launch",async()=>{
    for(const identity of [...temporalWarpPowerIncompatibleIdentities,temporalWarpPowerIdentityAfter]){
        const matching=identity===temporalWarpPowerIdentityAfter;
        const f=createLanMapFixture([temporalWarpPowerIdentityAfter,identity]);
        try{
            const file=authoredLanFile("prepared.map","same");
            f.cache[1].set(file.filename,file);f.initial(file,true);f.connect();await f.flush();
            const launches:any[]=[];f.host.onLaunch.subscribe(d=>launches.push(d));f.guest.onLaunch.subscribe(d=>launches.push(d));
            expect(f.host.getSnapshot().canStart).toBe(matching);
            expect(f.guest.getSnapshot().roomState?.contentIdentity).toBe(matching?temporalWarpPowerIdentityAfter:undefined);
            if(matching){f.host.startGame({screenType:0});await f.flush();expect(launches).toHaveLength(2);
                expect(launches.every(d=>d.contentIdentity===temporalWarpPowerIdentityAfter)).toBe(true);}
            else expect(launches).toHaveLength(0);
        }finally{f.dispose();}
    }
});

test("otherwise matching local rooms missing Ares simple tracked deploy direction revision cannot launch",async()=>{
    for(const identity of [...aresSimpleDeployDirIncompatibleIdentities,aresSimpleDeployDirIdentityAfter]){
        const matching=identity===aresSimpleDeployDirIdentityAfter;
        const f=createLanMapFixture([aresSimpleDeployDirIdentityAfter,identity]);
        try{
            const file=authoredLanFile("prepared.map","same");
            f.cache[1].set(file.filename,file);f.initial(file,true);f.connect();await f.flush();
            const launches:any[]=[];f.host.onLaunch.subscribe(d=>launches.push(d));f.guest.onLaunch.subscribe(d=>launches.push(d));
            expect(f.host.getSnapshot().canStart).toBe(matching);
            expect(f.guest.getSnapshot().roomState?.contentIdentity).toBe(matching?aresSimpleDeployDirIdentityAfter:undefined);
            if(matching){f.host.startGame({screenType:0});await f.flush();expect(launches).toHaveLength(2);
                expect(launches.every(d=>d.contentIdentity===aresSimpleDeployDirIdentityAfter)).toBe(true);}
            else expect(launches).toHaveLength(0);
        }finally{f.dispose();}
    }
});

test("otherwise matching local rooms missing B87 behavior revisions cannot launch",async()=>{
    for(const { current, incompatible } of b87BulkIdentityCases) for(const identity of [...incompatible,current]){
        const matching=identity===current;
        const f=createLanMapFixture([current,identity]);
        try{
            const file=authoredLanFile("prepared.map","same");
            f.cache[1].set(file.filename,file);f.initial(file,true);f.connect();await f.flush();
            const launches:any[]=[];f.host.onLaunch.subscribe(d=>launches.push(d));f.guest.onLaunch.subscribe(d=>launches.push(d));
            expect(f.host.getSnapshot().canStart).toBe(matching);
            expect(f.guest.getSnapshot().roomState?.contentIdentity).toBe(matching?current:undefined);
            if(matching){f.host.startGame({screenType:0});await f.flush();expect(launches).toHaveLength(2);
                expect(launches.every(d=>d.contentIdentity===current)).toBe(true);}
            else expect(launches).toHaveLength(0);
        }finally{f.dispose();}
    }
});

test("otherwise matching local rooms missing B88 behavior revisions cannot launch",async()=>{
    for(const { current, incompatible } of b88BulkIdentityCases) for(const identity of [...incompatible,current]){
        const matching=identity===current;
        const f=createLanMapFixture([current,identity]);
        try{
            const file=authoredLanFile("prepared.map","same");
            f.cache[1].set(file.filename,file);f.initial(file,true);f.connect();await f.flush();
            const launches:any[]=[];f.host.onLaunch.subscribe(d=>launches.push(d));f.guest.onLaunch.subscribe(d=>launches.push(d));
            expect(f.host.getSnapshot().canStart).toBe(matching);
            expect(f.guest.getSnapshot().roomState?.contentIdentity).toBe(matching?current:undefined);
            if(matching){f.host.startGame({screenType:0});await f.flush();expect(launches).toHaveLength(2);
                expect(launches.every(d=>d.contentIdentity===current)).toBe(true);}
            else expect(launches).toHaveLength(0);
        }finally{f.dispose();}
    }
});

test("otherwise matching local rooms with the old or omitted Ares crew rubble scope cannot launch",async()=>{
    for(const { current, incompatible } of aresCrewLeaveRubbleIdentityCases) for(const identity of [...incompatible,current]){
        const matching=identity===current;
        const f=createLanMapFixture([current,identity]);
        try{
            const file=authoredLanFile("prepared.map","same");
            f.cache[1].set(file.filename,file);f.initial(file,true);f.connect();await f.flush();
            const launches:any[]=[];f.host.onLaunch.subscribe(d=>launches.push(d));f.guest.onLaunch.subscribe(d=>launches.push(d));
            expect(f.host.getSnapshot().canStart).toBe(matching);
            expect(f.guest.getSnapshot().roomState?.contentIdentity).toBe(matching?current:undefined);
            if(matching){f.host.startGame({screenType:0});await f.flush();expect(launches).toHaveLength(2);
                expect(launches.every(d=>d.contentIdentity===current)).toBe(true);}
            else expect(launches).toHaveLength(0);
        }finally{f.dispose();}
    }
});


test("otherwise matching local rooms with either pre-merge stream or omitted merged marker cannot launch",async()=>{
    for(const { current, incompatible } of b90MergedIdentityCases) for(const identity of [...incompatible,current]){
        const matching=identity===current;
        const f=createLanMapFixture([current,identity]);
        try{
            const file=authoredLanFile("prepared.map","same");
            f.cache[1].set(file.filename,file);f.initial(file,true);f.connect();await f.flush();
            const launches:any[]=[];f.host.onLaunch.subscribe(d=>launches.push(d));f.guest.onLaunch.subscribe(d=>launches.push(d));
            expect(f.host.getSnapshot().canStart).toBe(matching);
            expect(f.guest.getSnapshot().roomState?.contentIdentity).toBe(matching?current:undefined);
            if(matching){f.host.startGame({screenType:0});await f.flush();expect(launches).toHaveLength(2);
                expect(launches.every(d=>d.contentIdentity===current)).toBe(true);}
            else expect(launches).toHaveLength(0);
        }finally{f.dispose();}
    }
});

test("otherwise matching local rooms missing B89 behavior revisions cannot launch",async()=>{
    for(const { current, incompatible } of b89BulkIdentityCases) for(const identity of [...incompatible,current]){
        const matching=identity===current;
        const f=createLanMapFixture([current,identity]);
        try{
            const file=authoredLanFile("prepared.map","same");
            f.cache[1].set(file.filename,file);f.initial(file,true);f.connect();await f.flush();
            const launches:any[]=[];f.host.onLaunch.subscribe(d=>launches.push(d));f.guest.onLaunch.subscribe(d=>launches.push(d));
            expect(f.host.getSnapshot().canStart).toBe(matching);
            expect(f.guest.getSnapshot().roomState?.contentIdentity).toBe(matching?current:undefined);
            if(matching){f.host.startGame({screenType:0});await f.flush();expect(launches).toHaveLength(2);
                expect(launches.every(d=>d.contentIdentity===current)).toBe(true);}
            else expect(launches).toHaveLength(0);
        }finally{f.dispose();}
    }
});

test("otherwise matching local rooms missing B90 behavior revisions cannot launch",async()=>{
    for(const { current, incompatible } of b90BulkIdentityCases) for(const identity of [...incompatible,current]){
        const matching=identity===current;
        const f=createLanMapFixture([current,identity]);
        try{
            const file=authoredLanFile("prepared.map","same");
            f.cache[1].set(file.filename,file);f.initial(file,true);f.connect();await f.flush();
            const launches:any[]=[];f.host.onLaunch.subscribe(d=>launches.push(d));f.guest.onLaunch.subscribe(d=>launches.push(d));
            expect(f.host.getSnapshot().canStart).toBe(matching);
            expect(f.guest.getSnapshot().roomState?.contentIdentity).toBe(matching?current:undefined);
            if(matching){f.host.startGame({screenType:0});await f.flush();expect(launches).toHaveLength(2);
                expect(launches.every(d=>d.contentIdentity===current)).toBe(true);}
            else expect(launches).toHaveLength(0);
        }finally{f.dispose();}
    }
});

test("otherwise matching local rooms with the older or omitted ordinary paid naval placement revision cannot launch",async()=>{
    for(const { current, incompatible } of ordinaryPaidUnderwaterIdentityCases) for(const identity of [...incompatible,current]){
        const matching=identity===current;
        const f=createLanMapFixture([current,identity]);
        try{
            const file=authoredLanFile("prepared.map","same");
            f.cache[1].set(file.filename,file);f.initial(file,true);f.connect();await f.flush();
            const launches:any[]=[];f.host.onLaunch.subscribe(d=>launches.push(d));f.guest.onLaunch.subscribe(d=>launches.push(d));
            expect(f.host.getSnapshot().canStart).toBe(matching);
            expect(f.guest.getSnapshot().roomState?.contentIdentity).toBe(matching?current:undefined);
            if(matching){f.host.startGame({screenType:0});await f.flush();expect(launches).toHaveLength(2);
                expect(launches.every(d=>d.contentIdentity===current)).toBe(true);}
            else expect(launches).toHaveLength(0);
        }finally{f.dispose();}
    }
});


test("otherwise matching local rooms with either parent or an omitted combined compatibility marker cannot launch",async()=>{
    for(const { current, incompatible } of [...b91UnderwaterUnionIdentityCases, ...b91ShipPaidUnionIdentityCases, ...b95CrateShipUnionIdentityCases, ...ordinaryAiConyardPackIdentityCases, ...stockTeamTransportIdentityCases, ...stockTeamInfantryDeployIdentityCases, ...stockTeamWaypointLoopIdentityCases, ...stockTeamTimedGuardIdentityCases]) for(const identity of [...incompatible,current]){
        const matching=identity===current;
        const f=createLanMapFixture([current,identity]);
        try{
            const file=authoredLanFile("prepared.map","same");
            f.cache[1].set(file.filename,file);f.initial(file,true);f.connect();await f.flush();
            const launches:any[]=[];f.host.onLaunch.subscribe(d=>launches.push(d));f.guest.onLaunch.subscribe(d=>launches.push(d));
            expect(f.host.getSnapshot().canStart).toBe(matching);
            expect(f.guest.getSnapshot().roomState?.contentIdentity).toBe(matching?current:undefined);
            if(matching){f.host.startGame({screenType:0});await f.flush();expect(launches).toHaveLength(2);
                expect(launches.every(d=>d.contentIdentity===current)).toBe(true);}
            else expect(launches).toHaveLength(0);
        }finally{f.dispose();}
    }
});

test("otherwise matching local rooms missing B91 behavior revisions cannot launch",async()=>{
    for(const { current, incompatible } of b91BulkIdentityCases) for(const identity of [...incompatible,current]){
        const matching=identity===current;
        const f=createLanMapFixture([current,identity]);
        try{
            const file=authoredLanFile("prepared.map","same");
            f.cache[1].set(file.filename,file);f.initial(file,true);f.connect();await f.flush();
            const launches:any[]=[];f.host.onLaunch.subscribe(d=>launches.push(d));f.guest.onLaunch.subscribe(d=>launches.push(d));
            expect(f.host.getSnapshot().canStart).toBe(matching);
            expect(f.guest.getSnapshot().roomState?.contentIdentity).toBe(matching?current:undefined);
            if(matching){f.host.startGame({screenType:0});await f.flush();expect(launches).toHaveLength(2);
                expect(launches.every(d=>d.contentIdentity===current)).toBe(true);}
            else expect(launches).toHaveLength(0);
        }finally{f.dispose();}
    }
});

// The real local host generates a normal descriptor. Substitute unsupported
// AI settings only in copies delivered over the existing authored room
// fixture, never execute or load any uploaded bot.
test("matching local room rejects custom AI launch descriptors before guest match admission",async()=>{
    const f=createLanMapFixture();
    try{
        f.initial(authoredLanFile("authored.map","same"));f.connect();await f.flush();f.setBot();await f.flush();
        const launches:any[]=[],logs:any[]=[];
        f.guest.onLaunch.subscribe(d=>launches.push(d));f.guest.onLog.subscribe(d=>logs.push(d));
        const descriptor=f.host.startGame({screenType:0});
        const sent=f.messages.find(e=>e.payload.type==="start-game")!;
        expect(sent).toBeDefined();
        for(const variant of [
            {difficulty:AiDifficulty.Custom},
            {difficulty:AiDifficulty.Custom,customBotId:"never-load-this"},
            {difficulty:AiDifficulty.Normal,customBotId:""},
            {difficulty:AiDifficulty.Normal,customBotId:null},
        ]){
            const changed=structuredClone(descriptor);
            changed.gameOpts.aiPlayers[2]={...changed.gameOpts.aiPlayers[2]!,...variant} as any;
            f.deliver({...sent,payload:{type:"start-game",descriptor:changed}});
            expect(launches).toHaveLength(0);
            expect(f.guest.getSnapshot().launchDescriptor).toBeUndefined();
            expect(logs.at(-1)?.text).toBe(LAN_CUSTOM_AI_BLOCK_REASON);
        }
        await f.flush();
        expect(launches).toHaveLength(1);
        expect(launches[0].gameOpts.aiPlayers[2].difficulty).toBe(AiDifficulty.Normal);
    }finally{f.dispose();}
});
