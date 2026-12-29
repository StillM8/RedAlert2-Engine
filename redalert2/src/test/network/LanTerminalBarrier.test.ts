import {expect,test} from 'bun:test';
import {LanMatchSession} from '@/network/lan/LanMatchSession';
import type {LanLaunchDescriptor} from '@/network/lan/LanRoomSession';
import {EventDispatcher} from '@/util/event';

const tick=618, next=tick+1, hash=0xfdc0c123;
// Arrival timestamps are transport-local observational metadata, not input.
const canonical=(turn:any)=>({...turn,batches:turn.batches.map(({receivedAt,...batch}:any)=>batch)});
function fixture(count=2){
    const assignments=Array.from({length:count},(_,i)=>({peerId:'p'+i,slotIndex:i,name:'P'+i}));
    const peers=assignments.map(a=>({id:a.peerId,name:a.name}));
    let connected=new Set(peers.map(p=>p.id));
    const sent:{from:string,to:string,payload:any}[]=[];
    const messages:typeof sent=[];
    const leaves:string[]=[];
    const mesh=peers.map(self=>{
        const events={onSnapshotChange:new EventDispatcher<any,any>(),onAppMessage:new EventDispatcher<any,any>()};
        const snapshot=()=>({members:peers.filter(p=>p.id===self.id||connected.has(p.id)).map(p=>({...p,isSelf:p.id===self.id,status:p.id===self.id?'self':'connected'}))});
        const transport={...events,getSelf:()=>self,getSnapshot:snapshot,
            broadcastAppMessage(payload:any){for(const to of peers.filter(p=>p.id!==self.id&&connected.has(p.id))){
                const row={from:self.id,to:to.id,payload:structuredClone(payload)};sent.push(row);messages.push(row);
            }},
            emit(){events.onSnapshotChange.dispatch(transport,snapshot());},
            leaveRoom(){leaves.push(self.id);connected.delete(self.id);mesh.forEach(m=>m.emit());}
        };return transport;
    });
    const sessions=mesh.map((m,i)=>new LanMatchSession(m as any,{
        kind:'lan',roomId:'room',gameId:'game',timestamp:1,mapSelectionId:'selection',hostPeerId:peers[0].id,
        localPeerId:peers[i].id,localPlayerName:peers[i].name,gameOpts:{} as any,humanAssignments:assignments,mapTransferStateByPeerId:{},
        contentIdentity:'authored-content',returnRoute:{screenType:0}
    } as LanLaunchDescriptor));
    const deliver=(from:string,to:string,payload:any)=>{
        const receiver=mesh.find(m=>m.getSelf().id===to)!;
        receiver.onAppMessage.dispatch(receiver,{from:peers.find(p=>p.id===from)??{id:from,name:'Unknown'},payload,timestamp:1});
    };
    const flush=()=>{for(let i=0;messages.length&&i<100;i++){const m=messages.shift()!;if(connected.has(m.to))deliver(m.from,m.to,m.payload);}expect(messages).toHaveLength(0);};
    const marker=(from:string,t=next,h=hash)=>({type:'lan-game-terminal',gameId:'game',fromPeerId:from,tick:t,hash:h});
    const begin=(t=tick)=>{sessions.forEach((m,i)=>m.submitLocalTurn(t,new Uint8Array([i])));flush();};
    return {sessions,mesh,connected:()=>[...connected],sent,leaves,deliver,flush,marker,begin,dispose:()=>sessions.forEach(s=>s.dispose())};
}
test('normal global terminal waits while another peer has not consumed the same already-buffered turn',async()=>{
    const f=fixture();const [host,guest]=f.sessions;
    try{
        f.begin();
        const first=host.tryConsumeTurn(tick)!;expect(first.batches.map(b=>b.peerId)).toEqual(['p0','p1']);expect(first.dropPeerIds).toEqual([]);
        // Host has committed its end turn. Guest has submitted it but has not consumed it.
        let agreed:boolean|undefined;
        const delayed=host.waitForTerminalPeers(next,hash,500).then(ok=>{agreed=ok;host.leaveRoom();return ok;});
        f.flush();
        await Promise.resolve();
        expect(agreed).toBeUndefined();expect(f.leaves).toEqual([]);expect(guest.getSnapshot().suspectedDropPeerIds).toEqual([]);
        expect(guest.getSnapshot().activePeerIds).toEqual(['p0','p1']);
        expect(guest.getSnapshot().batchPeerIdsByTick[tick]).toEqual(['p0','p1']);
        const second=guest.tryConsumeTurn(tick)!;
        expect(second.dropPeerIds).toEqual([]);expect(canonical(second)).toEqual(canonical(first));
        // Guest already received the host acknowledgement before it committed.
        const confirmed=guest.waitForTerminalPeers(next,hash,500);f.flush();
        expect(await confirmed).toBe(true);expect(await delayed).toBe(true);
        expect(f.leaves).toEqual(['p0']);expect(f.sent.filter(m=>m.payload.type==='lan-game-terminal')).toHaveLength(2);
        // Same local frontier is idempotent; it cannot emit a second marker.
        expect(await guest.waitForTerminalPeers(next,hash,500)).toBe(true);
        expect(f.sent.filter(m=>m.payload.type==='lan-game-terminal')).toHaveLength(2);
        guest.leaveRoom();expect(f.connected()).toEqual([]);
    }finally{f.dispose();}
});
test('bounded departure after an accepted terminal marker preserves only the exact complete buffered final turn',async()=>{
    for(const leavingIndex of [0,1]){
        const f=fixture();const leaving=f.sessions[leavingIndex],slow=f.sessions[1-leavingIndex];
        try{
            f.begin();const first=leaving.tryConsumeTurn(tick)!;
            const announced=leaving.waitForTerminalPeers(next,hash,20);f.flush();
            // Simulate a backgrounded peer that cannot reach its terminal
            // callback before the deadline. The departure cannot rewrite real
            // inputs the lagging peer already holds for that exact frontier.
            expect(await announced).toBe(false);leaving.leaveRoom();f.flush();
            expect(slow.getSnapshot().suspectedDropPeerIds).toEqual(['p'+leavingIndex]);
            const second=slow.tryConsumeTurn(tick)!;
            expect(canonical(second)).toEqual(canonical(first));
            expect(second.dropPeerIds).toEqual([]);
            // A malicious/incorrect marker cannot indefinitely protect a real
            // departed peer if this client does not actually end that turn.
            slow.submitLocalTurn(next,new Uint8Array([9]));f.flush();
            const nextTurn=slow.tryConsumeTurn(next)!;
            expect(nextTurn.dropPeerIds).toEqual(['p'+leavingIndex]);
            expect(nextTurn.batches.map(b=>b.peerId)).toEqual(['p'+(1-leavingIndex)]);
        }finally{f.dispose();}
    }
});
test('terminal marker without a complete real buffer does not suppress a genuine active-game drop',()=>{
    const f=fixture();const [host,guest]=f.sessions;
    try{
        guest.submitLocalTurn(tick,new Uint8Array([1]));f.flush();
        // No host input for this turn: the marker must not fabricate it.
        f.deliver('p0','p1',f.marker('p0'));host.leaveRoom();f.flush();
        const result=guest.tryConsumeTurn(tick)!;
        expect(result.dropPeerIds).toEqual(['p0']);expect(result.batches.map(r=>r.peerId)).toEqual(['p1']);
    }finally{f.dispose();}
});
test('a marker for an older or future frontier cannot protect this complete turn from a real departure',()=>{
    for(const markerTick of [tick,next+1]){
        const f=fixture();const [host,guest]=f.sessions;
        try{
            f.begin();host.tryConsumeTurn(tick);f.deliver('p0','p1',f.marker('p0',markerTick));host.leaveRoom();f.flush();
            const r=guest.tryConsumeTurn(tick)!;
            expect(r.dropPeerIds).toEqual(['p0']);expect(r.batches.map(b=>b.peerId)).toEqual(['p1']);
        }finally{f.dispose();}
    }
});
test('same terminal tick with different hash is unconfirmed even if connected',async()=>{
    const f=fixture();const [host]=f.sessions;
    try{
        f.deliver('p1','p0',f.marker('p1',next,hash-1));
        expect(await host.waitForTerminalPeers(next,hash,15)).toBe(false);
        expect(f.leaves).toEqual([]);expect(host.getSnapshot().activePeerIds).toEqual(['p0','p1']);
    }finally{f.dispose();}
});
test('real immediate active-game departure still resolves an ordinary DropPlayer peer ID',()=>{
    const f=fixture();const [host,guest]=f.sessions;
    try{
        f.begin();expect(host.tryConsumeTurn(tick)?.dropPeerIds).toEqual([]);
        // Exactly the old premature terminal disconnect behavior, also the
        // required behavior for an actual immediate active-game departure.
        host.leaveRoom();f.flush();
        expect(guest.getSnapshot().suspectedDropPeerIds).toEqual(['p0']);
        const result=guest.tryConsumeTurn(tick)!;
        expect(result.dropPeerIds).toEqual(['p0']);expect(result.batches.map(r=>r.peerId)).toEqual(['p1']);
        expect(f.sent.filter(m=>m.payload.type==='lan-game-terminal')).toHaveLength(0);
    }finally{f.dispose();}
});
test('malformed, wrong-game, unassigned, impersonated and conflicting terminal markers do not confirm',async()=>{
    const f=fixture();const [host]=f.sessions;
    try{
        const good=f.marker('p1');
        const malformed=[{...good,gameId:'old'},{...good,tick:-1},{...good,tick:0.1},{...good,tick:Number.MAX_SAFE_INTEGER+1},{...good,tick:String(next)},
            {...good,hash:-1},{...good,hash:0x100000000},{...good,hash:NaN},{...good,hash:String(hash)}];
        for(const payload of malformed)f.deliver('p1','p0',payload);
        f.deliver('p1','p0',{...good,fromPeerId:'p0'});f.deliver('unknown','p0',f.marker('unknown'));
        let result:boolean|undefined;
        const pending=host.waitForTerminalPeers(next,hash,500).then(r=>{result=r;return r;});
        await Promise.resolve();expect(result).toBeUndefined();
        expect(host.getSnapshot().activePeerIds).toEqual(['p0','p1']);
        f.deliver('p1','p0',good);f.deliver('p1','p0',good);f.deliver('p1','p0',{...good,tick:next+1});
        expect(await pending).toBe(true);
        expect(await host.waitForTerminalPeers(next+1,hash,500)).toBe(false);
    }finally{f.dispose();}
});
test('mismatched terminal frontier, actual missing peer and bounded timeout never fabricate agreement',async()=>{
    const f=fixture();const [host,guest]=f.sessions;
    try{
        const marker=f.marker('p1',next+1,hash);
        f.deliver('p1','p0',marker);
        const pending=host.waitForTerminalPeers(next,hash,20);
        // Peer disappearance does not count as its terminal acknowledgement.
        guest.leaveRoom();f.flush();
        expect(await pending).toBe(false);
        expect(host.getSnapshot().suspectedDropPeerIds).toEqual(['p1']);
        expect(host.getSnapshot().activePeerIds).toEqual(['p0','p1']);
        host.leaveRoom();expect(f.connected()).toEqual([]);
    }finally{f.dispose();}
});
test('disposal cancels terminal wait and prevents stale room timers or re-announcement',async()=>{
    const f=fixture();const [host]=f.sessions;
    try{
        const pending=host.waitForTerminalPeers(next,hash,5000);host.dispose();
        expect(await pending).toBe(false);
        expect(await host.waitForTerminalPeers(next,hash)).toBe(false);
        expect(f.sent.filter(m=>m.payload.type==='lan-game-terminal')).toHaveLength(1);
        expect(f.leaves).toEqual([]);
    }finally{f.dispose();}
});
test('three-player midgame local-only departure still leaves the surviving opponents in lockstep',()=>{
    const f=fixture(3);const [local,first,second]=f.sessions;
    try{
        // A locally ended nonobserver in a larger continuing match takes
        // the existing immediate leave path, not global acknowledgement.
        local.leaveRoom();f.flush();
        first.submitLocalTurn(tick,new Uint8Array([1]));second.submitLocalTurn(tick,new Uint8Array([2]));f.flush();
        const a=first.tryConsumeTurn(tick)!,b=second.tryConsumeTurn(tick)!;
        expect(canonical(a)).toEqual(canonical(b));expect(a.dropPeerIds).toEqual(['p0']);expect(a.batches.map(x=>x.peerId)).toEqual(['p1','p2']);
        expect(first.getSnapshot().activePeerIds).toEqual(['p1','p2']);expect(second.getSnapshot().activePeerIds).toEqual(['p1','p2']);
        expect(f.sent.filter(m=>m.payload.type==='lan-game-terminal')).toHaveLength(0);
    }finally{f.dispose();}
});
