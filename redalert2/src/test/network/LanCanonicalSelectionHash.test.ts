import {expect,test} from "bun:test";
import {GameStatus} from "@/game/Game";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionType} from "@/game/action/ActionType";
import {UnitSelectionHandler} from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import {LanLockstepTurnManager} from "@/network/lan/LanLockstepTurnManager";
import {LanMatchSession} from "@/network/lan/LanMatchSession";
import type {LanLaunchDescriptor} from "@/network/lan/LanRoomSession";
import {Replay} from "@/network/gamestate/Replay";
import {ReplayRecorder} from "@/network/gamestate/ReplayRecorder";
import {ReplayTurnManager} from "@/network/gamestate/ReplayTurnManager";
import {replaySeedTimestamp} from "@/network/gamestate/ReplaySeedTimestamp";
import {EventDispatcher} from "@/util/event";
import {fnv32a} from "@/util/math";
import {LAN_CANONICAL_ORDER_HASH as policy,composeLanCanonicalHashIdentity} from "@/game/gameopts/LanCanonicalHashPolicy";
import {authoredCombatMap,authoredCombatGameOpts,createAuthoredCombatGame,createAuthoredCombatPlayer,observeAuthoredCombat} from "@/test/helpers/AuthoredLanCombat";
const gameId="author-made-lan-canonical-check",stamp=1798543331456,seconds=Math.floor(stamp/1000);
const names=["Blue","Amber"],peerIds=["p0","p1"];
const file=authoredCombatMap(),baseOpts=authoredCombatGameOpts(file),identity=composeLanCanonicalHashIdentity("authored-canonical");
function opts(marked:boolean){return {...structuredClone(baseOpts),...(marked?{lanCanonicalOrderHash:policy,lanSeedMillis:stamp}:{})};}
function assert(value:unknown,label:string):asserts value{if(!value)throw Error("Authored LAN canonical fixture HOLD: "+label);}
/** Exact ordinary old HUD-only scalar substitution, read-only; all original
 * Game.getHash components (including real PRNG/objects/players) retained. */
function hashWithSelection(game:any,selection:number):number {
    const prng=game.prng.getHash();
    return fnv32a([prng&255,(prng>>>8)&255,(prng>>>16)&255,(prng>>>24)&255,game.currentTick,game.nextObjectId.value,game.countdownTimer.getHash(),
        ...game.world.getAllObjects().slice().sort((a:any,b:any)=>a.id-b.id).map((o:any)=>o.getHash()),...game.getAllPlayers().map((p:any)=>p.getHash()),
        game.alliances.getHash(),game.alliances.isFixedAlliance?.()===true?1:0,selection,
        game.aresAnimationDamageRuntime.getHash(),game.aresParticleRuntime.getHash(),game.aresParticleDamageRuntime.getHash(),game.aresLaserFenceRuntime.getHash(),
        game.aresMakeInfantryService.getHash(),game.aresSecretLabService?.getHash?.()??0,game.triggers?.getHash?.()??0,
        ...(game.phobosCampaignRedeploy?[game.phobosCampaignRedeploy.getHash()]:[]),game.teamRuntime?.getHash?.()??0,game.rules?.getObjectTechLevelOverrideHash?.()??0,
        ...game.traits.getAll().map((t:any)=>t.getHash?.()??0)]);
}
function makePair(marked:boolean){
    const gameOpts=opts(marked),peers=names.map((name,i)=>({name,id:peerIds[i]})),assignments=peers.map((p,i)=>({peerId:p.id,slotIndex:i,name:p.name}));
    const queue:any[]=[],wire:any[]=[];
    const transports=peers.map(self=>({getSelf:()=>self,getSnapshot:()=>({members:peers.map(p=>({...p,isSelf:p===self,status:p===self?"self":"connected"}))}),
        onSnapshotChange:new EventDispatcher<any,any>(),onAppMessage:new EventDispatcher<any,any>(),broadcastAppMessage(payload:any){
            for(const to of peers.filter(p=>p!==self)){const row={from:self,to,payload:structuredClone(payload)};queue.push(row);wire.push(row);}
        }}));
    const flush=()=>{for(let i=0;queue.length&&i<100;i++){const {from,to,payload}=queue.shift();const receiver=transports.find(m=>m.getSelf()===to)!;
        receiver.onAppMessage.dispatch(receiver,{from,payload,timestamp:1});}assert(queue.length===0,"transport loop drained");};
    const clients=peers.map((self,i)=>{
        const descriptor:LanLaunchDescriptor={kind:"lan",roomId:"authored",gameId,timestamp:stamp,mapSelectionId:"selection",hostPeerId:peerIds[0],localPeerId:self.id,localPlayerName:self.name,
            gameOpts,humanAssignments:assignments,mapTransferStateByPeerId:{},contentIdentity:marked?identity:"authored-canonical",returnRoute:{screenType:0}};
        const session=new LanMatchSession(transports[i] as any,descriptor),{game}=createAuthoredCombatGame(file,gameOpts,gameId,stamp);
        game.init(game.getPlayerByName(self.name));game.start();
        const player=createAuthoredCombatPlayer(game,self.name),run=observeAuthoredCombat(game),replay=new Replay();
        replay.gameOpts=structuredClone(gameOpts);replay.gameId=gameId;replay.gameTimestamp=seconds;replay.modHash=descriptor.contentIdentity;replay.engineVersion="fixture";
        const recorder=new ReplayRecorder(game,replay);
        const mgr=new LanLockstepTurnManager(game,player.player,player.queue,player.factory,session,undefined,undefined,recorder);mgr.init();
        const selector=new UnitSelectionHandler(undefined,undefined,player.player,game.getUnitSelection(),undefined,2);
        // Shipping selection handler -> real SelectUnits input. Same ordinary
        // action construction as CombatantUi's user-selection listener.
        selector.onUserSelectionChange.subscribe(()=>{const a=player.factory.create(ActionType.SelectUnits);a.player=player.player;
            a.unitIds=game.getUnitSelection().getSelectedUnits().map(o=>o.id);player.queue.push(a);});
        const select=(name:string)=>{const obj=player.player.getOwnedObjects().find(o=>o.name===name);assert(obj?.rules.selectable,"selectable authored own "+name);selector.selectSingleUnit(obj);};
        return {game,player,replay,recorder,mgr,session,select,run};
    });
    const step=()=>{const tick=clients[0].game.currentTick;assert(clients[1].game.currentTick===tick,"same preturn frontier");
        for(const c of clients)c.mgr.doGameTurn(0);flush();
        for(const c of clients)if(c.game.currentTick===tick)c.mgr.doGameTurn(0);flush();
        assert(clients.every(c=>c.game.currentTick===tick+1),"one ordinary paired commit");};
    return {clients,wire,step,flush,dispose(){for(const c of clients){c.player.dispose();c.mgr.dispose();c.game.dispose();}}};
}

test("ordinary distinct LAN HUD selection causes legacy hash divergence but marked all-player order contexts and commits stay identical",()=>{
    const old=makePair(false),modern=makePair(true);
    try{
        for(const f of [old,modern]){
            expect(f.clients[0].game.getHash()).toBe(f.clients[1].game.getHash());
            for(let tick=0;tick<4;tick++){
                if(tick===2)f.clients.forEach(c=>c.select("DEPOT"));
                f.step();
            }
            expect(f.clients[0].replay.actionRecords).toEqual(f.clients[1].replay.actionRecords);
            expect(f.clients[0].replay.actionRecords.map(r=>r.actionType)).toEqual([ActionType.SelectUnits,ActionType.SelectUnits]);
            const [a,b]=f.clients.map(c=>c.game),hud=[a,b].map(g=>g.getUnitSelection().getHash());
            expect(hud[0]).not.toBe(hud[1]);
            expect(hashWithSelection(a,0)).toBe(hashWithSelection(b,0));
            const localProjection=[a,b].map(g=>hashWithSelection(g,g.getUnitSelection().getHash()));
            expect(localProjection[0]).not.toBe(localProjection[1]);
            if(f===old){expect(a.getLanOrderSelectionHash()).toBeUndefined();expect([a.getHash(),b.getHash()]).toEqual(localProjection);}
            else{
                expect(a.getHash()).toBe(b.getHash());expect(a.getHash()).toBe(hashWithSelection(a,a.getLanOrderSelectionHash()!));
                expect(a.getLanOrderSelectionHash()).toBe(b.getLanOrderSelectionHash());
                expect(a.getLanOrderActionContext("match")?.getCanonicalSelectionState(a.getAllPlayers()))
                    .toEqual(b.getLanOrderActionContext("match")?.getCanonicalSelectionState(b.getAllPlayers()));
                expect(f.clients[0].player.factory.getRegisteredOrderActionContext()).toBe(a.getLanOrderActionContext("match"));
            }
        }
        // The canonical marker changes the checksum only, not the old world,
        // command or PRNG projections for the identical authored gameplay.
        expect(hashWithSelection(old.clients[0].game,0)).toBe(hashWithSelection(modern.clients[0].game,0));
    }finally{old.dispose();modern.dispose();}
},60000);

test("marked actual ordinary paid LAN history through 301 commits and global terminal replays with independent HUD inspection and exact seed",async()=>{
    const f=makePair(true),hashes:number[]=[];
    try{
        const initial=f.clients.map(c=>({hash:c.game.getHash(),prng:c.game.prng.getHash(),timestamp:c.game.startTimestamp,
            positions:c.game.world.getAllObjects().map(o=>[o.id,o.name,o.tile.rx,o.tile.ry])}));expect(initial[0]).toEqual(initial[1]);
        for(let tick=0;tick<301;tick++){
            if(tick===2)f.clients.forEach(c=>c.select("DEPOT"));
            if(tick===6)f.clients.forEach(c=>c.player.buy("RANGER"));
            if(tick===160)f.clients.forEach((c,i)=>{c.select("RANGER");c.player.move("RANGER",i===0?21:28,i===0?21:21);});
            f.step();const [a,b]=f.clients.map(c=>c.game);expect(a.getHash()).toBe(b.getHash());hashes.push(a.getHash());
        }
        expect(f.clients[0].replay.hashCheckpoints.map(cp=>cp.tick)).toEqual([0,300]);
        expect(f.clients[0].replay.hashCheckpoints).toEqual(f.clients[1].replay.hashCheckpoints);
        expect(f.clients[0].replay.actionRecords).toEqual(f.clients[1].replay.actionRecords);
        expect(f.clients[0].game.getUnitSelection().getHash()).not.toBe(f.clients[1].game.getUnitSelection().getHash());
        for(const c of f.clients)expect(c.run.read().births.filter((b:any)=>b.name==="RANGER"&&b.price===100)).toHaveLength(2);
        // Ordinary ObserveGame on guest: actual globally-ended worlds, no fake status.
        const guest=f.clients[1],action=guest.player.factory.create(ActionType.ObserveGame);action.player=guest.player.player;guest.player.queue.push(action);
        for(let i=0;i<30&&f.clients.some(c=>c.game.status!==GameStatus.Ended);i++){
            f.step();const [a,b]=f.clients.map(c=>c.game);expect(a.getHash()).toBe(b.getHash());hashes.push(a.getHash());
        }
        const [host,spectator]=f.clients;expect(host.game.status).toBe(GameStatus.Ended);expect(spectator.game.status).toBe(GameStatus.Ended);
        const frontier=host.game.currentTick,terminalHash=host.game.getHash();
        const waitA=host.session.waitForTerminalPeers(frontier,terminalHash,500),waitB=spectator.session.waitForTerminalPeers(frontier,spectator.game.getHash(),500);f.flush();
        expect(await waitA).toBe(true);expect(await waitB).toBe(true);
        for(const c of [host,spectator]){
            c.recorder.recordCommittedLanTerminal(frontier);c.recorder.recordCommittedLanTerminal(frontier);
            c.replay.finish(frontier);expect(c.replay.hashCheckpoints.map(cp=>cp.tick)).toEqual([0,300,frontier]);
            expect(c.replay.hashCheckpoints.at(-1)?.hash).toBe(terminalHash);
        }
        const replay=new Replay();replay.unserialize(host.replay.serialize());
        expect(replay.gameOpts.lanCanonicalOrderHash).toBe(policy);expect(replay.gameOpts.lanSeedMillis).toBe(stamp);
        expect(replay.gameTimestamp).toBe(seconds);expect(replaySeedTimestamp(replay.gameId,replay.gameTimestamp,replay.gameOpts)).toBe(stamp);
        const {game}=createAuthoredCombatGame(file,replay.gameOpts,replay.gameId,replaySeedTimestamp(replay.gameId,replay.gameTimestamp,replay.gameOpts));
        const factory=new ActionFactory();new ActionFactoryReg().register(factory,game,undefined,game.getLanOrderActionContext("match"));
        game.init(undefined);game.start();const viewer=new ReplayTurnManager(game,replay,factory);viewer.init();
        try{
            expect(game.getHash()).toBe(initial[0].hash);expect(game.prng.getHash()).toBe(initial[0].prng);expect(game.startTimestamp).toBe(stamp);
            for(let tick=0;tick<frontier;tick++){
                if(tick===4){const subject=game.getPlayerByName("Amber").getOwnedObjects().find(o=>o.name==="DEPOT");
                    new UnitSelectionHandler(undefined,undefined,undefined,game.getUnitSelection(),undefined,2).selectSingleUnit(subject);}
                expect(viewer.doGameTurn(0)).toBe(true);expect(game.getHash()).toBe(hashes[tick]);
            }
            expect(viewer.doGameTurn(0)).toBe(false);expect(viewer.isFinished()).toBe(true);expect(game.getHash()).toBe(terminalHash);
            expect(game.getLanOrderActionContext("match")?.getCanonicalSelectionState(game.getAllPlayers())).toEqual(host.game.getLanOrderActionContext("match")?.getCanonicalSelectionState(host.game.getAllPlayers()));
            const bad=new Replay();bad.unserialize(host.replay.serialize());bad.actionRecords.unshift({tick:0,playerId:0,actionType:255,data:new Uint8Array()});
            const invalid=createAuthoredCombatGame(file,bad.gameOpts,bad.gameId,stamp).game;
            const invalidFactory=new ActionFactory();new ActionFactoryReg().register(invalidFactory,invalid,undefined,invalid.getLanOrderActionContext("match"));
            invalid.init(undefined);invalid.start();
            const rejected=new ReplayTurnManager(invalid,bad,invalidFactory);rejected.init();
            try{
                expect(()=>rejected.doGameTurn(0)).toThrow("Canonical LAN replay action failed at tick 0");
                expect(invalid.currentTick).toBe(0);expect(rejected.getErrorState()).toBe(true);
            }finally{rejected.dispose();invalid.dispose();}
        }finally{viewer.dispose();game.dispose();}
    }finally{f.dispose();}
},60000);

test("canonical command contexts distinguish player slot, original order, role, and real ordered selections without creating empty entries",()=>{
    const f=makePair(true);
    try{
        const [a,b]=f.clients.map(c=>c.game);
        const ctx=a.getLanOrderActionContext("match")!,raw=(ctx as any).unitSelectionByPlayer;
        expect(raw.size).toBe(0);expect(ctx.getCanonicalSelectionState(a.getAllPlayers()).every(([,ids])=>ids.length===0)).toBe(true);
        a.getHash();expect(raw.size).toBe(0);
        const set=(game:any,factory:ActionFactory,playerName:string,reverse=false)=>{
            const p=game.getPlayerByName(playerName),ids=p.getOwnedObjects().filter(o=>o.rules.selectable).slice(0,2).map(o=>o.id);
            assert(ids.length===2,"two selectable authored actors");const action=factory.create(ActionType.SelectUnits);action.player=p;action.unitIds=reverse?ids.reverse():ids;action.process();
        };
        set(a,f.clients[0].player.factory,"Blue");set(b,f.clients[1].player.factory,"Blue",true);
        expect(a.getHash()).not.toBe(b.getHash());expect(hashWithSelection(a,0)).toBe(hashWithSelection(b,0));
        set(b,f.clients[1].player.factory,"Blue");expect(a.getHash()).toBe(b.getHash());
        set(b,f.clients[1].player.factory,"Amber");expect(a.getHash()).not.toBe(b.getHash());set(a,f.clients[0].player.factory,"Amber");expect(a.getHash()).toBe(b.getHash());
        const botFactory=new ActionFactory();new ActionFactoryReg().register(botFactory,a,undefined,a.getLanOrderActionContext("bot"));
        set(a,botFactory,"Blue");expect(a.getHash()).not.toBe(b.getHash());
    }finally{f.dispose();}
});
