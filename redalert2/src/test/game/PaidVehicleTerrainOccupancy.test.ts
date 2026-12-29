import {test,expect} from "bun:test";
import {terrainVehicleCheckpointBattle as battle} from "@/test/helpers/TerrainVehicleCheckpointScenario";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {OrderType} from "@/game/order/OrderType";
import {BuildStatus} from "@/game/gameobject/Building";
const clone=(x:any)=>JSON.parse(JSON.stringify(x));
const state=(a:ReturnType<typeof battle>)=>clone({world:captureWorldState(a.game),ext:captureExtensionState(a.game),read:a.paidRead()});
test("actual paid newly placed vehicle factory preclear tracked occupant authority",()=>{
    const cfg={passable:"yes",buildable:"no",stock:false,npatch:true},a=battle(cfg);let cold:typeof a|undefined;
    try{
        const retired=captureWorldState(a.game).objects.find(o=>o.id===a.buildGrove.id)!;
        a.step(5);expect(a.cursor()).toBe("Move");a.click();a.wait(()=>a.actor.tile.rx===22&&a.actor.tile.ry===22);a.step(30);
        const paid=a.buy();expect(paid.wallet).toBe(800);
        expect(a.preview(24,24).can).toBe(true);a.place(24,24);a.wait(()=>a.station()?.buildStatus===BuildStatus.Ready);a.step(12);
        expect(a.game.world.hasObjectId(a.buildGrove.id)).toBe(false);expect(a.station().purchaseValue).toBe(200);
        expect(a.game.map.tileOccupation.isTileOccupiedBy(a.grove.tile,a.actor)).toBe(true);
        a.orderScout();a.wait(()=>a.scouts().length===1);const birth=a.game.currentTick;a.step(5);
        const tick=a.game.currentTick,good=state(a),actor=a.scouts()[0],host=a.station(),rally=host.rallyTrait.getRallyPoint();
        expect(good.read.member.task.type).toBe("paid-vehicle-default-moving-exit");expect(good.read.member.inside).toBe(true);
        expect(good.read.member.move.locomotorKind).toBe("drive");expect(good.read.wallet).toBe(725);
        const genuine=new Replay();genuine.unserialize(a.snap());cold=battle(cfg,genuine);cold.step(tick);expect(state(cold)).toEqual(good);expect(cold.repeat(genuine.worldState)).toBe(0);expect(state(cold)).toEqual(good);
        const outcomes:any[]=[];
        for(const label of ["resurrect source","resurrect rally","relocate source","relocate rally","omit actor","omit host","duplicate actor","duplicate host"]){
            const r=new Replay();r.unserialize(a.snap());const world=clone(good.world),tile=label.endsWith("rally")?rally:host.tile;
            if(label.startsWith("omit")||label.startsWith("duplicate")){
                const id=label.endsWith("actor")?actor.id:host.id;
                if(label.startsWith("omit"))world.objects=world.objects.filter((o:any)=>o.id!==id);
                else world.objects.push(clone(world.objects.find((o:any)=>o.id===id)));
            }else{
                const row=label.startsWith("resurrect")?clone(retired):world.objects.find((o:any)=>o.id===a.grove.id);
                row.position.rx=tile.rx;row.position.ry=tile.ry;
                if(label.startsWith("resurrect"))world.objects.push(row);
            }
            world.players.find((o:any)=>o.index!==a.local.playerListIndex).credits+=73;r.worldState=world;
            const b=battle(cfg,r);try{let err:string|undefined;try{b.step(tick)}catch(ex){err=String(ex)}
                const live=state(b);outcomes.push({label,err,unchanged:JSON.stringify(live)===JSON.stringify(good),retiredPresent:b.game.world.hasObjectId(a.buildGrove.id),otherBank:live.world.players.find((o:any)=>o.index!==a.local.playerListIndex).credits});
            }finally{b.dispose();}
        }
        console.log("B40_TERRAIN_VEHICLE_PROBE "+JSON.stringify({birth,tick,vehicle:actor.id,host:host.id,source:[host.tile.rx,host.tile.ry],rally:[rally.rx,rally.ry],oldTerrain:a.buildGrove.id,outcomes}));
        expect(outcomes.every(o=>o.err&&o.unchanged)).toBe(true);
        for(let n=0;n<40;n++){a.step();cold.step();expect(state(cold)).toEqual(state(a));}
        expect(!actor.unitOrderTrait.hasTasks()).toBe(true);expect(a.local.credits).toBe(725);
        expect(a.game.world.hasObjectId(a.grove.id)).toBe(true);
    }finally{a.dispose();cold?.dispose();}
},30000);
