import assert from "node:assert/strict";
import type {ParadropPlacementCase,runParadropPlacement} from "./NpatchParadropPlacement";

export const paradropPlacementCases:ParadropPlacementCase[]=[
    {route:"AmerParaDrop"},{route:"ParaDrop"},
    {route:"AmerParaDrop",count:2},{route:"ParaDrop",count:2},
    {route:"AmerParaDrop",kill:true},{route:"ParaDrop",kill:true},
    {route:"AmerParaDrop",kill:true,count:2},{route:"ParaDrop",groundOnly:true},
    {route:"AmerParaDrop",stock:true},{route:"ParaDrop",stock:true},
    {route:"AmerParaDrop",infantry:true},{route:"ParaDrop",stock:true,infantry:true}
];
type Result=ReturnType<typeof runParadropPlacement>;

export function assertParadropPlacement(cfg:ParadropPlacementCase,r:Result){
    assert.deepEqual(r.launches,[{tick:30,owner:"Blue",cell:[24,22]}]);
    const none={world:false,owned:false,index:false,cells:[]};
    if(cfg.stock&&!cfg.infantry){
        assert.deepEqual(r.planeIds,[]);assert.deepEqual(r.spawns,[]);assert.deepEqual(r.final.payloads,[]);
        assert.deepEqual(r.shots,[]);assert.deepEqual(r.deaths,[]);assert.deepEqual(r.unspawns,[]);assert.deepEqual(r.reuse,[]);
        return;
    }
    assert.equal(r.planeIds.length,1);
    assert.equal(r.spawns.length,r.count);
    assert.equal(new Set(r.spawns.map(x=>JSON.stringify(x.unit.cell))).size,r.count);
    const first=r.first,mid=r.mid;
    assert(first&&mid);
    assert.equal(first.tick,r.spawns[0].tick+1);
    assert(first.unit.fall&&mid.unit.fall&&first.unit.alt>mid.unit.alt&&mid.unit.alt>0);
    assert.deepEqual(mid.unit.cell,first.unit.cell);
    assert.deepEqual(first.refs,{world:true,owned:true,index:true,cells:[first.unit.cell]});
    const killed=cfg.kill?first.unit.id:undefined;
    const center=(u:any,cell:number[])=>{
        assert.deepEqual(u.cell,cell);assert.deepEqual(u.offset,[r.half,r.half]);
        assert.equal(u.subCell,0);assert.equal(u.desired,0);
        assert.deepEqual([u.position[0],u.position[2]],cell.map(x=>x*2*r.half+r.half));
        assert.equal(u.onBridge,false);assert.equal(u.owner,"Blue");
    };
    for(const spawn of r.spawns){
        const u=spawn.unit,id=u.id;
        assert(u.spawned&&!u.destroyed&&u.alt>0&&u.tileOccupied);
        assert.deepEqual(spawn.refs,{world:true,owned:true,index:true,cells:[u.cell]});
        const descent=r.rows.flatMap(t=>t.payloads.filter(p=>p.id===id&&p.fall));
        assert(descent.length>2);
        assert(descent.every(p=>p.alt>0&&p.tileOccupied&&p.spawned&&!p.destroyed));
        for(let i=1;i<descent.length;i++)assert(descent[i].alt<descent[i-1].alt);
        if(cfg.infantry){
            // Existing infantry delivery uses its own authored subcells;
            // it must not be centered by the vehicle acceptance criterion.
            assert.notDeepEqual(u.offset,[r.half,r.half]);
            assert(u.subCell>0);
            assert(descent.every(p=>p.subCell===u.subCell&&p.desired===u.desired&&p.offset.every((v:number,k:number)=>v===u.offset[k])));
        }else{
            center(u,u.cell);
            assert.equal(u.zone,r.airZone);assert.equal(u.air,true);assert.equal(u.ground,false);
            assert.deepEqual(u.reservations,[]);
            for(const p of descent){
                center(p,u.cell);
                assert.equal(p.zone,r.airZone);assert.equal(p.air,true);assert.equal(p.ground,false);assert.equal(p.hp,150);
                assert.deepEqual(p.reservations,[]);
            }
        }
        const landed=r.rows.find(t=>t.tick>spawn.tick&&t.payloads.some(p=>p.id===id&&!p.fall&&p.alt===0&&p.zone===r.groundZone));
        if(id===killed){
            assert.equal(landed,undefined);
        }else{
            assert(landed);
            const actual=landed.payloads.find(p=>p.id===id)!;
            assert(actual.tileOccupied&&actual.ground&&!actual.air);
            assert.deepEqual(actual.reservations,[]);
            if(cfg.infantry){assert.deepEqual(actual.offset,u.offset);assert.equal(actual.hp,50);}
            else{center(actual,u.cell);assert.equal(actual.hp,150);}
        }
    }
    if(cfg.infantry){
        assert(r.landing);
        assert.deepEqual(r.reuse,[]);assert.deepEqual(r.deaths,[]);assert.deepEqual(r.shots,[]);
        return;
    }
    const cell=first.unit.cell;
    assert(first.tile.air.includes(first.unit.id)&&!first.tile.ground.includes(first.unit.id));
    assert(!first.tile.roverObstacles.includes(first.unit.id)&&!first.tile.walkerObstacles.includes(first.unit.id));
    if(cfg.kill){
        assert.equal(r.shots.length,1);assert.equal(r.damage.length,1);assert.equal(r.deaths.length,1);assert.equal(r.unspawns.length,1);
        const death=r.deaths[0],hit=r.damage[0];
        assert.equal(death.target,killed);assert.equal(death.source,r.watcher);assert.equal(death.owner,"Amber");
        assert.equal(death.weapon,"ProbeHit");assert.equal(death.air,true);
        assert(death.alt>0&&death.alt<first.unit.alt&&death.fall&&death.zone===r.airZone);
        assert.equal(death.hp,0);assert.deepEqual(death.cell,cell);
        assert.deepEqual(r.shots,[{tick:death.tick,source:r.watcher,weapon:"ProbeHit"}]);
        assert.equal(hit.target,killed);assert.equal(hit.source,r.watcher);assert.equal(hit.owner,"Amber");
        assert.equal(hit.tick,death.tick);assert.equal(hit.health,0);assert.equal(hit.alt,death.alt);assert(hit.fall);
        assert.deepEqual(r.unspawns,[{tick:death.tick,id:killed,refs:none,cell}]);
        assert(r.deathCleanup);
        assert.deepEqual(r.deathCleanup.refs,none);
        assert.deepEqual(r.deathCleanup.reservations,[]);
        assert(!r.deathCleanup.tile.objects.includes(killed));
        assert(!r.worldIds.includes(killed));
        assert(r.former);assert.deepEqual(r.former.refs,none);
        assert(r.rows.filter(t=>t.tick>=r.deathCleanup.tick).every(t=>!t.payloads.some(p=>p.id===killed)));
        // If the carrier is still delivering another payload, it must
        // genuinely settle as an independent full-cell unit.
        assert.equal(r.final.payloads.length,r.count-1);
        if(r.count>1)assert(r.final.payloads.every(p=>p.ground&&!p.fall&&p.hp===150));
    }else{
        assert.deepEqual(r.shots,[]);assert.deepEqual(r.damage,[]);assert.deepEqual(r.deaths,[]);assert.deepEqual(r.unspawns,[]);
        assert(r.landing&&r.former);
        assert.equal(r.landing.units.length,r.count);
        assert.equal(r.landing.tile.ground.includes(first.unit.id),true);
        assert.equal(r.landing.tile.roverObstacles.includes(first.unit.id),true);
        assert.equal(r.landing.tile.walkerObstacles.includes(first.unit.id),true);
        assert.deepEqual(r.landing.refs,{world:true,owned:true,index:true,cells:[cell]});
        assert.equal(r.former.refs.world,true);
        assert(r.former.refs.cells.every((c:number[])=>c.join(",")!==cell.join(",")));
        assert.equal(r.final.payloads.length,r.count);
    }
    assert.deepEqual(r.former!.tile.cell,cell);
    assert.deepEqual(r.former!.tile.ground,[]);
    assert.deepEqual(r.former!.tile.roverObstacles,[]);
    assert.deepEqual(r.former!.tile.walkerObstacles,[]);
    assert.deepEqual(r.reuse.map(p=>p.name),["rover","rover-left","walker"]);
    const [rover,exit,walker]=r.reuse;
    center(rover.unit,cell);
    assert.equal(rover.unit.id,r.rover);assert(rover.unit.ground&&rover.unit.idle&&rover.unit.tileOccupied);
    assert.deepEqual(rover.tile.ground,[r.rover]);assert.deepEqual(rover.tile.walkerObstacles,[r.rover]);
    assert.equal(exit.unit.id,r.rover);assert.notDeepEqual(exit.unit.cell,cell);
    assert.deepEqual(exit.tile.ground,[]);assert.deepEqual(exit.tile.roverObstacles,[]);assert.deepEqual(exit.tile.walkerObstacles,[]);
    assert.equal(walker.unit.id,r.walker);assert.deepEqual(walker.unit.cell,cell);assert(walker.unit.ground&&walker.unit.idle&&walker.unit.tileOccupied);
    assert.deepEqual(walker.tile.ground,[r.walker]);assert.deepEqual(walker.tile.roverObstacles,[r.walker]);
    assert(rover.tick>r.former!.tick&&exit.tick>rover.tick&&walker.tick>exit.tick);
    assert.deepEqual(rover.unit.reservations,[]);assert.deepEqual(exit.unit.reservations,[]);assert.deepEqual(walker.unit.reservations,[]);
}
