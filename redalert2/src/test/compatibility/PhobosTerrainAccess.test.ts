import {expect,test} from "bun:test";
import {Replay} from "@/network/gamestate/Replay";
import {terrainAccessBattle,type TerrainAccessConfig} from "../helpers/PhobosTerrainAccess";
const matrix:[string,TerrainAccessConfig,boolean][]=[
    ["selected Track",{passable:"yes"},true],["selected Foot",{foot:true,passable:"yes"},true],
    ["passable independent of buildable",{passable:"yes",buildable:"no"},true],
    ["buildable independent of passable",{passable:"no",buildable:"yes"},false],
    ["default false",{},false],["malformed false",{passable:"on"},false],["pinned true prefix",{passable:"Ycustom"},true],
    ["npatch coexist",{passable:"1",npatch:true},true],["stock ignores",{passable:"yes",stock:true},false],
    ["npatch alone ignores",{passable:"yes",stock:true,npatch:true},false],
];
for(const [name,cfg,pass] of matrix)test(name+": actual default cursor dispatch and real ordinary movement",()=>{
    const b=terrainAccessBattle(cfg);try {
        b.step(5);const before=b.read(),cursor=b.cursor();expect(cursor).toBe(pass?"Move":"AttackRange");expect(b.cursor(true)).toBe("AttackRange");
        expect(b.speed()).toBe(pass?1:0);expect(b.obstacles()).toEqual(pass?[]:[{name:"GROVE",static:true}]);
        expect(b.click()).toBe(true);const positions:number[][]=[];for(let t=0;t<180;t++){b.step();const p=[b.actor.tile.rx,b.actor.tile.ry];if(JSON.stringify(p)!==JSON.stringify(positions.at(-1)))positions.push(p);}
        const after=b.read();expect(after.clicks[0].order).toBe(pass?"Move":"Attack");expect(after.at).toEqual(pass?[22,22]:before.at);
        expect(after.terrain.hp).toBe(pass?300:275);expect(after.terrain.id).toBe(before.terrain.id);expect(after.terrain.spawned).toBe(true);expect(after.terrain.world).toBe(true);expect(after.terrain.occupied).toBe(true);expect(after.terrain.dead).toBe(false);expect(after.terrain.disposed).toBe(false);
        if(pass)expect(positions.length).toBeGreaterThan(2);
        expect(after.wallet).toBe(1000);expect(after.other).toEqual(before.other);
    }finally{b.dispose();}
},10000);
for(const foot of [false,true])for(const passable of ["yes","no"])test((foot?"Foot":"Track")+" ordinary tile move "+passable,()=>{
    const b=terrainAccessBattle({foot,passable});try{
        b.step(5);b.moveOnto();b.step(180);expect(b.read().at).toEqual(passable==="yes"?[22,22]:[23,23]);expect(b.read().terrain.hp).toBe(300);
    }finally{b.dispose();}
});
for(const foot of [false,true])test((foot?"Foot":"Track")+" forced click still attacks passable terrain",()=>{
    const b=terrainAccessBattle({foot,passable:"yes"});try{b.step(5);expect(b.cursor(true)).toBe("AttackRange");expect(b.click(true)).toBe(true);b.step(80);expect(b.read().clicks[0].order).toBe("ForceAttack");expect(b.read().terrain.hp).toBe(275);expect(b.read().at).toEqual([19,22]);}finally{b.dispose();}
});
for(const stock of [false,true])for(const passable of ["yes","no"])for(const buildable of ["yes","no"])test((stock?"stock":"selected")+" IsPassable="+passable+" CanBeBuiltOn="+buildable+": paid build matrix",()=>{
    const b=terrainAccessBattle({stock,passable,buildable});try {
        const yes=!stock&&buildable==="yes";b.step(5);
        const early=b.place();expect(early.building).toEqual([]);expect(early.terrain.spawned).toBe(true);expect(early.wallet).toBe(1000);
        const paid=b.buy();expect(paid.wallet).toBe(800);expect(paid.queue).toBe("Ready");expect(paid.ticket).toBe(200);
        expect(b.preview().can).toBe(yes);expect(b.preview().cells).toEqual([{rx:22,ry:22,buildable:yes}]);expect(b.preview(22,22,false).can).toBe(false);
        const placed=b.place();expect(placed.terrain.spawned).toBe(!yes);expect(placed.terrain.world).toBe(!yes);expect(placed.terrain.occupied).toBe(!yes);expect(placed.terrain.dead).toBe(false);expect(placed.terrain.disposed).toBe(yes);expect(placed.other).toEqual(paid.other);expect(placed.wallet).toBe(800);expect(placed.scores).toEqual(paid.scores);
        expect(placed.events.filter(e=>e.kind==="destroy")).toEqual([]);
        if(yes){expect(placed.queue).toBe("Idle");expect(placed.building[0].at).toEqual([22,22]);expect(placed.building[0].paid).toBe(200);expect(placed.events.filter(e=>e.kind==="unspawn").map(e=>e.id)).toEqual([paid.terrain.id]);}
        else {expect(placed.queue).toBe("Ready");expect(placed.building).toEqual([]);expect(b.preview(21,21).can).toBe(true);const clear=b.place(21,21);expect(clear.building[0]?.paid).toBe(200);expect(clear.wallet).toBe(800);expect(clear.terrain).toEqual(paid.terrain);}
    }finally{b.dispose();}
},10000);
test("ground unit overlapping eligible terrain blocks all removal; move away then paid placement",()=>{
    const b=terrainAccessBattle({passable:"yes",buildable:"yes"});try{
        b.step(5);b.moveOnto();b.step(180);expect(b.read().at).toEqual([22,22]);const paid=b.buy();expect(b.preview().can).toBe(false);const denied=b.place();expect(denied.terrain).toEqual(paid.terrain);expect(denied.building).toEqual([]);expect(denied.queue).toBe("Ready");expect(denied.at).toEqual([22,22]);
        b.moveAway();b.step(180);expect(b.read().at).toEqual([19,22]);expect(b.preview().can).toBe(true);const placed=b.place();expect(placed.terrain.disposed).toBe(true);expect(placed.building[0].paid).toBe(200);expect(placed.wallet).toBe(800);
    }finally{b.dispose();}
},10000);
for(const mixed of [false,true])test("custom L foundation: "+(mixed?"ineligible occupied cell blocks all":"remove occupants only, not hole"),()=>{
    const b=terrainAccessBattle({passable:"no",buildable:"yes",custom:true,mixed});try {
        b.step(5);const paid=b.buy(),preview=b.preview();expect(preview.can).toBe(!mixed);expect(preview.cells.map(c=>[c.rx,c.ry])).toEqual([[22,22],[23,22],[22,23]]);
        const placed=b.place();expect(placed.terrain.disposed).toBe(!mixed);const hole=paid.other.find(o=>o.at[0]===23&&o.at[1]===23)!;expect(placed.other.find(o=>o.id===hole.id)).toEqual(hole);const second=paid.other.find(o=>o.at[0]===23&&o.at[1]===22)!;
        if(mixed){expect(placed.queue).toBe("Ready");expect(placed.building).toEqual([]);expect(placed.other).toEqual(paid.other);expect(placed.events.filter(e=>e.kind==="unspawn")).toEqual([]);}
        else{expect(placed.building[0].at).toEqual([22,22]);expect(placed.other.find(o=>o.id===second.id)).toBeUndefined();expect(placed.events.filter(e=>e.kind==="unspawn").map(e=>e.id).sort()).toEqual([paid.terrain.id,second.id].sort());}
    }finally{b.dispose();}
},10000);
test("ordinary paid preview cannot bypass adjacency or unrelated blocking terrain",()=>{
    const b=terrainAccessBattle({buildable:"yes",outside:true});try{
        b.step(5);const paid=b.buy();expect(b.preview(30,28).can).toBe(false);expect(b.place(30,28).other).toEqual(paid.other);expect(b.preview(26,24).can).toBe(false);expect(b.place(26,24).other).toEqual(paid.other);expect(b.read().queue).toBe("Ready");
    }finally{b.dispose();}
});
test("settled selected movement and terrain-clearing paid placement restore exact state",()=>{
    const cfg={passable:"yes",buildable:"yes"};const hot=terrainAccessBattle(cfg);let cold:ReturnType<typeof terrainAccessBattle>|undefined;
    try{
        hot.step(5);hot.moveOnto();hot.step(180);expect(hot.read().at).toEqual([22,22]);hot.moveAway();hot.step(180);hot.buy();hot.place();hot.step(120);expect(hot.read().building[0].status).toBe("Ready");expect(hot.read().terrain.disposed).toBe(true);
        const replay=new Replay();replay.unserialize(hot.snap());cold=terrainAccessBattle(cfg,replay);cold.step(replay.finishedTick);expect(cold.state()).toEqual(hot.state());
        hot.moveTo(24,24);cold.moveTo(24,24);for(let i=0;i<100;i++){hot.step();cold.step();expect(cold.game.getHash()).toBe(hot.game.getHash());}expect(cold.state()).toEqual(hot.state());
    }finally{cold?.dispose();hot.dispose();}
},20000);

test("Phobos NoManualMove still blocks default move over passable terrain",()=>{
    const b=terrainAccessBattle({passable:"yes",noManual:true});try{
        b.step(5);expect(b.cursor()).toBe("NoMove");b.click();b.step(180);expect(b.read().at).toEqual([19,22]);expect(b.read().terrain.hp).toBe(300);
    }finally{b.dispose();}
});
for(const [name,cfg] of [["water",{waterTile:true}],["slope",{ramp:true}],["shroud",{shortSight:true}],["wall",{wall:true}],["waterbound building",{water:true}]] as [string,TerrainAccessConfig][])test(name+" is not made buildable by eligible terrain",()=>{
    const b=terrainAccessBattle({passable:"yes",buildable:"yes",...cfg});try{
        b.step(5);if(cfg.waterTile){expect(b.speed()).toBe(0);expect(b.cursor()).toBe("NoMove");b.click();b.step(180);expect(b.read().at).not.toEqual([22,22]);}
        if(cfg.shortSight){expect(b.shrouded()).toBe(true);expect(b.cursor()).toBe("NoMove");b.click();b.step(80);expect(b.read().at).toEqual([19,22]);}
        const paid=b.buy();expect(b.preview().can).toBe(false);const denied=b.place();expect(denied.terrain).toEqual(paid.terrain);expect(denied.queue).toBe("Ready");expect(denied.building).toEqual([]);expect(denied.wallet).toBe(800);
    }finally{b.dispose();}
});
for(const [text,expected] of [["on",false],["Tcustom",true],["0",false],["1",true]] as const)test("buildable selected pinned bool "+text,()=>{
    const b=terrainAccessBattle({npatch:true,buildable:text});try{
        b.step(5);b.buy();expect(b.preview().can).toBe(expected);const placed=b.place();expect(placed.terrain.disposed).toBe(expected);expect(placed.building.length).toBe(expected?1:0);
    }finally{b.dispose();}
});

// These cases exercise the existing actual human Drive/Normal fixture with
// authored Wheel speed. Terrain geometry remains shared (not AI-specific).
for (const [name, cfg, pass] of [
    ["selected", {passable:"yes"}, true],
    ["selected mixed", {passable:"yes",npatch:true}, true],
    ["explicit false", {passable:"no"}, false],
    ["stock", {passable:"yes",stock:true}, false],
] as [string,TerrainAccessConfig,boolean][]) test("Wheel "+name+": actual click and full-occupation terrain identity",()=>{
    const b=terrainAccessBattle({...cfg,wheel:true});try{
        b.step(5);const before=b.read();expect(b.cursor()).toBe(pass?"Move":"AttackRange");expect(b.cursor(true)).toBe("AttackRange");
        expect(b.speed()).toBe(pass?1:0);expect(b.obstacles()).toEqual(pass?[]:[{name:"GROVE",static:true}]);
        expect(b.click()).toBe(true);const positions:number[][]=[];for(let t=0;t<180;t++){b.step();const p=[b.actor.tile.rx,b.actor.tile.ry];if(JSON.stringify(p)!==JSON.stringify(positions.at(-1)))positions.push(p);}
        const after=b.read();expect(after.clicks[0].order).toBe(pass?"Move":"Attack");expect(after.at).toEqual(pass?[22,22]:before.at);
        expect(after.terrain).toEqual({...before.terrain,hp:pass?300:275});expect(after.wallet).toBe(before.wallet);
        if(pass)expect(positions.length).toBeGreaterThan(2);
    }finally{b.dispose();}
},10000);
for(const passable of ["yes","no"])test("Wheel ordinary tile move "+passable,()=>{
    const b=terrainAccessBattle({wheel:true,passable});try{
        b.step(5);const before=b.read();b.moveOnto();b.step(180);const after=b.read();
        if(passable==="yes")expect(after.at).toEqual([22,22]);else expect(after.at).not.toEqual([22,22]);
        expect(after.terrain).toEqual(before.terrain);
    }finally{b.dispose();}
});
test("Wheel forced click still attacks selected passable terrain",()=>{
    const b=terrainAccessBattle({wheel:true,passable:"yes"});try{
        b.step(5);expect(b.cursor(true)).toBe("AttackRange");expect(b.click(true)).toBe(true);b.step(80);
        expect(b.read().clicks[0].order).toBe("ForceAttack");expect(b.read().terrain.hp).toBe(275);expect(b.read().at).toEqual([19,22]);
    }finally{b.dispose();}
});
test("Wheel selected terrain does not bypass NoManualMove",()=>{
    const b=terrainAccessBattle({wheel:true,passable:"yes",noManual:true});try{
        b.step(5);expect(b.cursor()).toBe("NoMove");b.click();b.step(180);expect(b.read().at).toEqual([19,22]);expect(b.read().terrain.hp).toBe(300);
    }finally{b.dispose();}
});
test("Wheel selected terrain does not make underlying water passable",()=>{
    const b=terrainAccessBattle({wheel:true,passable:"yes",waterTile:true});try{
        b.step(5);const before=b.read();expect(b.speed()).toBe(0);expect(b.cursor()).toBe("NoMove");b.click();b.step(180);
        expect(b.read().at).not.toEqual([22,22]);expect(b.read().terrain).toEqual(before.terrain);
    }finally{b.dispose();}
});
