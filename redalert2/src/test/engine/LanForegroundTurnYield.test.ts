import {expect,spyOn,test} from 'bun:test';
import {GameAnimationLoop} from '@/engine/GameAnimationLoop';
import {LanLockstepTurnManager} from '@/network/lan/LanLockstepTurnManager';
import {LanMatchSession} from '@/network/lan/LanMatchSession';
import type {LanLaunchDescriptor} from '@/network/lan/LanRoomSession';
import {Replay} from '@/network/gamestate/Replay';
import {ReplayRecorder} from '@/network/gamestate/ReplayRecorder';
import {ActionType} from '@/game/action/ActionType';
import {EventDispatcher} from '@/util/event';
import {authoredCombatMap,authoredCombatGameOpts,createAuthoredCombatGame,createAuthoredCombatPlayer} from '@/test/helpers/AuthoredLanCombat';

// A deterministic RAF/task boundary, not a rendering benchmark. Delivery is
// deliberately queued as a real asynchronous microtask; like browser socket
// callbacks it cannot run during the current synchronous RAF stack.
function manualClock(cost=1){
    const keys=['requestAnimationFrame','cancelAnimationFrame','document','setInterval','clearInterval'] as const;
    const original=keys.map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)] as const);
    const frames=new Map<number,(t:number)=>void>(),intervals=new Map<number,{fn:()=>void,ms:number}>(),listeners=new Set<()=>void>();
    let id=0,mono=0;
    const doc={hidden:false,addEventListener(name:string,fn:()=>void){if(name==='visibilitychange')listeners.add(fn);},
        removeEventListener(name:string,fn:()=>void){if(name==='visibilitychange')listeners.delete(fn);}};
    const put=(k:string,value:any)=>Object.defineProperty(globalThis,k,{configurable:true,writable:true,value});
    put('requestAnimationFrame',(fn:(t:number)=>void)=>{frames.set(++id,fn);return id;});
    put('cancelAnimationFrame',(n:number)=>frames.delete(n));
    put('document',doc);
    put('setInterval',(fn:()=>void,ms:number)=>{intervals.set(++id,{fn,ms});return id;});
    put('clearInterval',(n:number)=>intervals.delete(n));
    const clock=spyOn(performance,'now').mockImplementation(()=>{mono+=cost;return mono;});
    const frame=(loop:GameAnimationLoop,t:number)=>{
        mono=Math.max(mono,t);
        const n=(loop as any).rafId,fn=frames.get(n);
        expect(fn).toBeDefined();frames.delete(n);fn!(t);
    };
    const restore=()=>{clock.mockRestore();for(const [k,descriptor] of original){
        if(descriptor)Object.defineProperty(globalThis,k,descriptor);else delete (globalThis as any)[k];
    }};
    return {frames,intervals,listeners,frame,restore,visibility(hidden:boolean,t:number){mono=Math.max(mono,t);doc.hidden=hidden;listeners.forEach(fn=>fn());},
        background(t:number){mono=Math.max(mono,t);expect(intervals.size).toBe(1);intervals.values().next().value!.fn();}};
}
function passthroughRenderer(events:string[]){
    return {getStats:()=>null,update:()=>events.push('update-renderer'),render:()=>events.push('render'),flush:()=>events.push('flush')};
}
function pair(yieldOnNoProgress:boolean,budget=true,marked=false){
    const names=['Blue','Amber'],peers=names.map((name,i)=>({name,id:'p'+i})),file=authoredCombatMap();
    const seed=marked?1_234_567:1;
    const opts={...authoredCombatGameOpts(file),...(marked?{lanCanonicalOrderHash:'ordered-v1' as const,lanSeedMillis:seed}:{})};
    const assignments=peers.map((p,i)=>({peerId:p.id,slotIndex:i,name:p.name}));
    const sent:{from:string,to:string,payload:any}[]=[],delivered:typeof sent=[];
    let closed=false;
    const transports=peers.map(self=>{
        const onSnapshotChange=new EventDispatcher<any,any>(),onAppMessage=new EventDispatcher<any,any>();
        const t={getSelf:()=>self,getSnapshot:()=>({members:peers.map(p=>({...p,isSelf:p===self,status:p===self?'self':'connected'}))}),
            onSnapshotChange,onAppMessage,broadcastAppMessage(payload:unknown){
                for(const to of peers.filter(p=>p!==self)){
                    const row={from:self.id,to:to.id,payload:structuredClone(payload)};sent.push(row);
                    queueMicrotask(()=>{if(!closed){delivered.push(row);const receiver=transports.find(m=>m.getSelf().id===to.id)!;
                        receiver.onAppMessage.dispatch(receiver,{from:self,payload:row.payload,timestamp:1});}});
                }
            }};
        return t;
    });
    const clients=peers.map((self,i)=>{
        const session=new LanMatchSession(transports[i] as any,{kind:'lan',roomId:'room',gameId:'authored-turn-yield',timestamp:seed,mapSelectionId:'selection',
            hostPeerId:'p0',localPeerId:self.id,localPlayerName:self.name,gameOpts:opts,humanAssignments:assignments,
            mapTransferStateByPeerId:{},contentIdentity:'authored-turn-yield'+(marked?'|lan-order-selection-ordered-v1':''),returnRoute:{screenType:0}} as LanLaunchDescriptor);
        const {game}=createAuthoredCombatGame(file,opts,'authored-turn-yield',seed);
        game.init(game.getPlayerByName(self.name));game.start();
        const player=createAuthoredCombatPlayer(game,self.name),replay=new Replay();
        if(marked){replay.gameId='authored-turn-yield';replay.gameTimestamp=Math.floor(seed/1000);replay.gameOpts=structuredClone(opts);
            replay.modHash='authored-turn-yield|lan-order-selection-ordered-v1';}
        const manager=new LanLockstepTurnManager(game,player.player,player.queue,player.factory,session,undefined,undefined,new ReplayRecorder(game,replay));
        const attempts:{before:number,after:number,ok:boolean}[]=[],events:string[]=[],localSent:string[]=[],localReceived:string[]=[],lags:boolean[]=[],resolved:unknown[]=[];
        const read=session.tryConsumeTurn.bind(session);
        session.tryConsumeTurn=(t:number)=>{const row=read(t);if(row)resolved.push({...row,batches:row.batches.map(({receivedAt,...b})=>b)});return row;};
        manager.onActionsSent.subscribe(t=>localSent.push(t));manager.onActionsReceived.subscribe(t=>localReceived.push(t));manager.onLagStateChange.subscribe(b=>lags.push(b));manager.init();
        const measured={getTurnMillis:()=>manager.getTurnMillis(),setPassiveMode:(v:boolean)=>manager.setPassiveMode(v),setErrorState:()=>manager.setErrorState(),
            doGameTurn(t:number){const before=game.currentTick,ok=manager.doGameTurn(t);attempts.push({before,after:game.currentTick,ok});events.push(ok?'commit':'wait');return ok;}};
        const loop=new GameAnimationLoop(player.player,passthroughRenderer(events),{audioSystem:{setMuted:(v:boolean)=>events.push('mute:'+v)}},measured,
            {skipFrames:true,...(budget?{skipBudgetMillis:8}:{}),runSimulationInBackground:true,yieldOnNoProgress});
        return {game,player,replay,manager,session,loop,attempts,events,localSent,localReceived,lags,resolved};
    });
    const clock=manualClock();
    return {clients,sent,delivered,clock,frameBoth(t:number){clients.forEach(c=>clock.frame(c.loop,t));},
        start(){clients.forEach(c=>c.loop.start());},dispose(){closed=true;clients.forEach(c=>{c.loop.stop();c.player.dispose();c.manager.dispose();c.game.dispose();});clock.restore();}};
}

test('LAN foreground catch-up yields on first pending async turn instead of retrying it in one callback',async()=>{
    const f=pair(true);
    try{
        f.start();f.frameBoth(1000);
        f.clients.forEach(c=>c.player.buy('RANGER'));
        // A delayed real peer's message is queued during the RAF stack and
        // absolutely cannot be consumed inside this same JS task.
        f.frameBoth(2000);
        const first=f.clients.map(c=>c.attempts.length);
        expect(f.sent).toHaveLength(2);expect(f.delivered).toHaveLength(0);
        expect(f.clients.map(c=>c.game.currentTick)).toEqual([0,0]);
        expect(f.clients.every(c=>c.attempts.every(a=>!a.ok&&a.before===0&&a.after===0))).toBe(true);
        expect(f.clients.every(c=>c.session.getSnapshot().pendingLocalTicks.join()==='0')).toBe(true);
        // Still waiting even after a very late RAF; no duplicate submission,
        // and no simulated turn or synchronous fake network arrival.
        const starts=f.clients.map(c=>(c.loop as any).startTime);
        f.frameBoth(12000);
        expect(f.clients.map((c,i)=>c.attempts.length-first[i])).toEqual([1,1]);
        expect(f.clients.map(c=>(c.loop as any).startTime)).toEqual(starts);
        expect(f.sent).toHaveLength(2);expect(f.delivered).toHaveLength(0);
        // When JavaScript yields, both authenticated fixture messages arrive.
        await Promise.resolve();
        expect(f.delivered).toHaveLength(2);
        expect(f.clients.every(c=>c.session.getSnapshot().batchPeerIdsByTick[0].length===2)).toBe(true);
        f.frameBoth(12025);
        expect(f.clients.map(c=>c.game.currentTick)).toEqual([1,1]);
        expect(f.clients[0].replay.actionRecords).toEqual(f.clients[1].replay.actionRecords);
        expect(f.clients[0].replay.actionRecords.map(a=>a.actionType)).toEqual([ActionType.UpdateQueue,ActionType.UpdateQueue]);
        expect(f.clients[0].game.getHash()).toBe(f.clients[1].game.getHash());
        for(const c of f.clients){
            expect(c.localSent).toHaveLength(1);expect(c.localReceived).toEqual(c.localSent);expect(c.lags).toEqual([true,false]);
            expect(c.events.slice(-3)).toEqual(['commit','update-renderer','render']);
            expect((c.loop as any).lastGameFrame).toBe(c.attempts.length); // no fabricated/skipped frame accounting
        }
        // Diagnostic assertion intentionally comes last: baseline must
        // actually reproduce same-tick no-progress work and normal recovery.
        console.log('foreground pending-turn attempts before asynchronous delivery',first);
        expect(first).toEqual([1,1]);
    }finally{f.dispose();}
},10000);

test('opted-in LAN still yields in the unbudgeted foreground path',async()=>{
    const f=pair(true,false);
    try{f.start();f.frameBoth(1000);f.frameBoth(2000);
        const counts=f.clients.map(c=>c.attempts.length);
        expect(f.delivered).toHaveLength(0);
        await Promise.resolve();f.frameBoth(2025);
        expect(f.clients.map(c=>c.game.currentTick)).toEqual([1,1]);
        expect(counts).toEqual([1,1]);
    }finally{f.dispose();}
},10000);

test('LAN yield and old scheduling deliver identical marked authoritative turns, ordered command context, paid history, and normal replay checkpoints',async()=>{
    async function run(enabled:boolean){
        const f=pair(enabled,true,true);let timestamp=1000;const hashes:number[]=[];
        try{
            f.start();f.frameBoth(timestamp);
            for(let tick=0;tick<301;tick++){
                expect(f.clients.map(c=>c.game.currentTick)).toEqual([tick,tick]);
                if(tick===2)f.clients.forEach(c=>c.player.buy('RANGER'));
                if(tick===100)f.clients.forEach(c=>c.player.stop('RANGER'));
                // Exact same deterministic input batches; no delivery in the
                // pending RAF, one ordinary arrival and one next-frame commit.
                f.frameBoth(timestamp+=100);
                expect(f.clients.map(c=>c.game.currentTick)).toEqual([tick,tick]);
                await Promise.resolve();
                f.frameBoth(timestamp+=25);
                expect(f.clients.map(c=>c.game.currentTick)).toEqual([tick+1,tick+1]);
                const a=f.clients[0].game.getHash(),b=f.clients[1].game.getHash();expect(a).toBe(b);hashes.push(a);
            }
            const worlds=f.clients.map(c=>({resolved:c.resolved,records:c.replay.actionRecords,checkpoints:c.replay.hashCheckpoints,
                sent:c.localSent,received:c.localReceived,lags:c.lags,credits:namesForProof.map(n=>c.game.getPlayerByName(n).credits),
                paid:namesForProof.map(n=>c.game.getPlayerByName(n).getOwnedObjects(true).filter((o:any)=>o.name==='RANGER'&&!o.isDestroyed).length),
                final:c.game.getHash(),canonical:c.game.getLanOrderSelectionHash(),
                orderContext:c.game.getLanOrderActionContext('match').getCanonicalSelectionState(c.game.getAllPlayers())}));
            for(const w of worlds){expect(w.sent).toHaveLength(301);expect(w.received).toEqual(w.sent);expect(w.resolved).toHaveLength(301);
                expect(w.credits).toEqual([1900,1900]);expect(w.paid).toEqual([1,1]);expect(w.checkpoints.map(c=>c.tick)).toEqual([0,300]);
                expect(w.records.map(a=>a.actionType)).toEqual([ActionType.UpdateQueue,ActionType.UpdateQueue,ActionType.SelectUnits,ActionType.OrderUnits,ActionType.SelectUnits,ActionType.OrderUnits]);
                expect(w.orderContext.filter(([,ids]:[number,number[]])=>ids.length).length).toBe(2);expect(Number.isInteger(w.canonical)).toBe(true);}
            expect(worlds[0].resolved).toEqual(worlds[1].resolved);expect(worlds[0].records).toEqual(worlds[1].records);expect(worlds[0].checkpoints).toEqual(worlds[1].checkpoints);
            console.log('LAN committed check',enabled,JSON.stringify({checkpoints:worlds[0].checkpoints,final:worlds[0].final,canonical:worlds[0].canonical,attempts:f.clients.map(c=>c.attempts.length)}));
            return {worlds,hashes,wire:f.sent,delivered:f.delivered};
        }finally{f.dispose();}
    }
    const namesForProof=['Blue','Amber'];
    const legacy=await run(false),opted=await run(true);
    expect(opted).toEqual(legacy);
},60000); // Four authored worlds and all 301 paired hashes; wall allowance only.

test('all-success normal catch-up obeys identical budget/frame accounting with option off and on',()=>{
    function simulate(enabled:boolean){
        const clock=manualClock(5),events:string[]=[],commits:number[]=[];
        const fake={getTurnMillis:()=>10,doGameTurn(t:number){commits.push(t);return true;},setErrorState(){}};
        const loop=new GameAnimationLoop({isObserver:false},passthroughRenderer(events),{audioSystem:{setMuted(){}}},fake,{skipFrames:true,skipBudgetMillis:8,yieldOnNoProgress:enabled});
        try{loop.start();clock.frame(loop,1000);clock.frame(loop,3000);
            const first={count:commits.length,frames:(loop as any).lastGameFrame,start:(loop as any).startTime};
            clock.frame(loop,3010);
            return {first,count:commits.length,frames:(loop as any).lastGameFrame,events};
        }finally{loop.stop();clock.restore();}
    }
    const legacy=simulate(false),opted=simulate(true);
    expect(legacy.first.count).toBe(20);expect(legacy.first.frames).toBe(20);expect(legacy.first.start).toBe(1000);
    expect(legacy.count).toBe(40);expect(legacy.frames).toBe(40);expect(opted).toEqual(legacy);
});

test('visibility/background cadence remains unchanged with foreground opt-in',()=>{
    function simulate(enabled:boolean){
        const clock=manualClock(),events:string[]=[],attempts:number[]=[];
        const fake={getTurnMillis:()=>30,doGameTurn(t:number){attempts.push(t);return false;},setPassiveMode(v:boolean){events.push('passive:'+v);},setErrorState(){}};
        const loop=new GameAnimationLoop({isObserver:false},passthroughRenderer(events),{audioSystem:{setMuted(v:boolean){events.push('mute:'+v);}}},fake,
            {skipFrames:true,skipBudgetMillis:8,runSimulationInBackground:true,yieldOnNoProgress:enabled});
        try{loop.start();clock.frame(loop,1000);
            clock.visibility(true,1100);expect(clock.frames.size).toBe(0);expect(clock.intervals.size).toBe(1);expect(clock.intervals.values().next().value!.ms).toBe(1000);
            clock.background(2100);const count=attempts.length;
            clock.background(3100);expect(attempts.length-count).toBe(1); // established waiting cadence
            clock.visibility(false,3200);expect(clock.intervals.size).toBe(0);expect(clock.frames.size).toBe(1);
            expect((loop as any).startTime).toBeUndefined();expect((loop as any).lastGameFrame).toBe(0);
            return {attempts,events};
        }finally{loop.stop();clock.restore();}
    }
    const baseline=simulate(false),opted=simulate(true);
    expect(baseline.attempts.length).toBeGreaterThan(2);
    expect(baseline.events.filter(e=>e.startsWith('passive:'))).toEqual(['passive:true','passive:false']);
    expect(opted).toEqual(baseline);
});

test('omitted option preserves default foreground catch-up/wait cadence and LAN errors yield without repeating callbacks',()=>{
    function simulate(enabled:boolean|undefined,throws:boolean){
        const clock=manualClock(),events:string[]=[];let attempts=0,errored=false;
        const fake={getTurnMillis:()=>25,doGameTurn(){attempts++;events.push('attempt');if(throws&&!errored)throw Error('turn failure');return false;},
            setErrorState(){errored=true;events.push('set-error');}};
        const loop=new GameAnimationLoop({isObserver:false},passthroughRenderer(events),{audioSystem:{setMuted(){}}},fake,
            {skipFrames:true,skipBudgetMillis:8,...(enabled!==undefined?{yieldOnNoProgress:enabled}:{}),
                onError(e){events.push('error:'+e.message);}});
        try{
            loop.start();clock.frame(loop,1000);clock.frame(loop,2000);
            const first=attempts;
            expect((loop as any).lastGameFrame).toBe(first);
            expect(events.slice(-2)).toEqual(['update-renderer','render']);
            expect(clock.frames.size).toBe(1);
            clock.frame(loop,2025);expect(attempts).toBe(first+1);
            return {first,attempts,errors:events.filter(v=>v==='set-error'||v.startsWith('error:'))};
        }finally{loop.stop();clock.restore();}
    }
    const ordinary=simulate(undefined,false);
    expect(ordinary.first).toBe(40);expect(simulate(false,false)).toEqual(ordinary);
    const error=simulate(true,true);expect(error.first).toBe(1);expect(error.errors).toEqual(['set-error','error:turn failure']);
});
