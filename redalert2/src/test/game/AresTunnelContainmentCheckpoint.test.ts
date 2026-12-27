import {expect,test} from "bun:test";
import {hiddenAreaBattle} from "../helpers/AresTunnelContainmentBattle";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";

const clone=<T,>(value:T):T=>JSON.parse(JSON.stringify(value));
for(const [label,iron,force,stock,damage] of [
    ["force override allows","no","yes",false,40],
    ["force override denies","yes","no",false,0],
    ["stock ignores both authored tags","yes","yes",true,0],
] as const)test(label+": protected tunnel, actual area damage, conventional hidden cargo and cold continuation",()=>{
    const cfg={iron,force,stock,area:true,delay:true,duration:300};
    const a=hiddenAreaBattle(cfg);let b:typeof a|undefined;
    try{
        a.enter();a.board();
        const held=a.cargoRead();
        expect(held.cargo).toMatchObject({own:true,spawned:false,present:false,occupied:false,marker:"sharednetwork",hp:500,tile:[24,22]});
        expect(held.rider).toMatchObject({own:true,spawned:false,present:false,occupied:false,marker:null,hp:100,tile:[25,23]});
        expect(held.roster.networks).toEqual([{name:"sharednetwork",passengers:[held.cargo.id]}]);
        expect(held.ordinary.heldUnitIds).toEqual([held.rider.id]);
        a.protectFort("force");a.hit(1);a.until(()=>a.read().inFlight.length>0);
        const save=new Replay();save.unserialize(a.snapshot());
        b=hiddenAreaBattle(cfg,save);b.step(a.read().tick);
        expect(b.read()).toEqual(a.read());expect(b.cargoRead()).toEqual(a.cargoRead());
        expect(captureWorldState(b.game)).toEqual(captureWorldState(a.game));
        expect(captureExtensionState(b.game)).toEqual(captureExtensionState(a.game));
        let compared=0;
        const advance=(n:number)=>{for(let i=0;i<n;i++){
            a.step();b!.step();expect(b!.read()).toEqual(a.read());expect(b!.cargoRead()).toEqual(a.cargoRead());compared++;
        }};
        advance(55);
        expect(a.read().hp).toEqual([460,500-damage,460]);
        expect(a.read().active[1]).toBe(true);expect(a.events.impacts).toHaveLength(1);
        const after=a.cargoRead();expect(after.cargo).toEqual(held.cargo);expect(after.rider).toEqual(held.rider);
        expect(after.carrier.hp).toBe(460);
        a.eject();b.eject();a.unload();b.unload();
        expect(b.cargoRead()).toEqual(a.cargoRead());
        const visible=a.cargoRead();
        expect(visible.cargo).toMatchObject({id:held.cargo.id,own:true,marker:null,spawned:true,present:true,occupied:true,hp:500});
        expect(visible.rider).toMatchObject({id:held.rider.id,own:true,marker:null,spawned:true,present:true,occupied:true,hp:100});
        expect(visible.roster.networks).toEqual([]);expect(visible.ordinary.heldUnitIds).toEqual([]);
        a.hit(1);b.hit(1);advance(70);
        expect(a.events.impacts).toHaveLength(2);expect(a.read().hp).toEqual([420,500-2*damage,420]);
        expect(a.cargoRead().cargo.hp).toBe(460);expect(a.cargoRead().carrier.hp).toBe(420);expect(a.read().active[1]).toBe(true);
        expect(captureWorldState(b.game)).toEqual(captureWorldState(a.game));
        expect(captureExtensionState(b.game)).toEqual(captureExtensionState(a.game));
        console.log(JSON.stringify({label,gateHP:a.read().hp[1],heldFirst:[held.cargo.hp,held.rider.hp],releasedCargoHP:a.cargoRead().cargo.hp,carrierHP:a.cargoRead().carrier.hp,pairedTicks:compared,impacts:a.events.impacts}));
    }finally{a.dispose();b?.dispose();}
},30000);

test("actual registered occupant: dual omission, queue-only evasion, and carryall/transport double containment refuse before mutation including cold replay",()=>{
    const cfg={lift:true,area:true,force:"yes",delay:true,duration:300};
    const a=hiddenAreaBattle(cfg);let b:typeof a|undefined;
    try{
        a.enter();a.board();a.protectFort("force");a.hit(1);a.until(()=>a.read().inFlight.length>0);
        const clean=captureWorldState(a.game),held=a.cargoRead(),hash=a.game.getHash(),ext=captureExtensionState(a.game);
        const omit=(s:any)=>{
            delete s.limboObjects.find((x:any)=>x.id===held.cargo.id).limbo.tunnelType;
            const p=s.players.find((x:any)=>x.index===a.local.playerListIndex);
            p.traits.find((t:any)=>t.key==="ares-tunnel-networks").state.networks=[];
        };
        const ordinary=(s:any)=>s.objects.find((o:any)=>o.id===held.carrier.id).traits.find((t:any)=>t.key==="TransportTrait").state;
        const lift=(s:any)=>s.objects.find((o:any)=>o.name==="SKYLIFT").traits.find((t:any)=>t.key==="ares-carryall-hold").state;
        const controls: [string,(s:any)=>void,RegExp][]=[
            ["both records omitted",omit,/missing marker and roster/],
            ["both omitted + forged load queue",s=>{omit(s);ordinary(s).loadQueueUnitIds.push(held.cargo.id);},/missing marker and roster/],
            ["roster trait removed entirely",s=>{omit(s);const p=s.players.find((x:any)=>x.index===a.local.playerListIndex);p.traits=p.traits.filter((t:any)=>t.key!=="ares-tunnel-networks");},/missing marker and roster/],
            ["hidden tunnel also in boarding queue",s=>{ordinary(s).loadQueueUnitIds.push(held.cargo.id);},/also held/],
            ["hidden tunnel also in ordinary hold",s=>{ordinary(s).heldUnitIds.push(held.cargo.id);},/also held/],
            ["hidden tunnel also held by carryall",s=>{lift(s).cargoId=held.cargo.id;},/also held/],
        ];
        for (const [label,mutate,reason] of controls){
            const bad=clone(clean);mutate(bad);bad.players.find(p=>p.index===a.local.playerListIndex)!.credits+=37;
            bad.objects.find(o=>o.id===held.carrier.id)!.core.healthHitPoints=367;
            expect(()=>a.restore(bad)).toThrow(reason);
            expect(captureWorldState(a.game)).toEqual(clean);
            expect(captureExtensionState(a.game)).toEqual(ext);
            expect(a.game.getHash()).toBe(hash);expect(a.cargoRead()).toEqual(held);
            console.log("REJECTED",label);
        }
        const save=new Replay();save.unserialize(a.snapshot());const bad=clone(clean);omit(bad);
        bad.players.find(p=>p.index===a.local.playerListIndex)!.credits+=37;
        save.worldState=bad;const serialized=new Replay();serialized.unserialize(save.serialize());
        b=hiddenAreaBattle(cfg,serialized);
        expect(()=>b!.step(a.read().tick)).toThrow(/missing marker and roster/);
        expect(b.local.credits).toBe(a.local.credits);
        expect(b.cargoRead()).toEqual(held);expect(b.game.getHash()).toBe(hash);
        console.log("COLD CORRUPT REJECTED",a.read().tick,held.cargo.id);
    }finally{a.dispose();b?.dispose();}
},30000);

test("same actual unit has valid displaced tunnel, field, conventional hold and carryall snapshots",()=>{
    const a=hiddenAreaBattle({lift:true});
    try{
        a.enter();a.board();
        const held=a.cargoRead(),tunnel=captureWorldState(a.game),id=held.cargo.id;
        a.eject();a.step(8);
        const field=captureWorldState(a.game);
        a.boardCargo();const ordinary=captureWorldState(a.game),standard=a.cargoRead();
        expect(standard.ordinary.heldUnitIds).toEqual([held.rider.id,id]);expect(standard.cargo.marker).toBeNull();
        a.unload();a.until(()=>a.cargoRead().cargo.spawned);a.step(40);
        a.liftCargo();const lift=captureWorldState(a.game),lifted=a.cargoRead();
        expect(lifted.lift?.cargoId).toBe(id);expect(lifted.cargo.marker).toBeNull();
        a.releaseLift();a.enter();expect(a.cargoRead().cargo.marker).toBe("sharednetwork");
        // These direct displaced snapshots specifically qualify containment
        // rebinding; generic arbitrary limbo-position rollback is not claimed.
        for(const [kind,save] of [["ordinary",ordinary],["field",field],["lift",lift]] as const){
            a.restore(save);
            const value=a.cargoRead();expect(value.cargo.id).toBe(id);expect(value.cargo.own).toBe(true);
            expect(value.roster.networks).toEqual([]);expect(value.cargo.marker).toBeNull();
            expect(value.cargo.spawned).toBe(kind==="field");
            expect(value.ordinary.heldUnitIds.includes(id)).toBe(kind==="ordinary");
            expect(value.lift?.cargoId===id).toBe(kind==="lift");
            a.restore(tunnel);
            const back=a.cargoRead();expect(back.cargo.marker).toBe("sharednetwork");expect(back.roster.networks).toEqual(held.roster.networks);
            expect(back.ordinary.heldUnitIds).toEqual(held.ordinary.heldUnitIds);expect(back.lift?.cargoId).toBeNull();
            console.log("VALID DISPLACED",kind,id);
        }
    }finally{a.dispose();}
},30000);
