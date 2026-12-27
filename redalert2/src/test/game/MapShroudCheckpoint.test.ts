import {expect,test} from "bun:test";
import { Replay } from "@/network/gamestate/Replay";
import { MapShroud, ShroudType } from "@/game/map/MapShroud";
import { MapShroudTrait } from "@/game/trait/MapShroudTrait";
import { TerrainType } from "@/engine/type/TerrainType";
import { shroudCheckpointScenario } from "@/test/helpers/ShroudCheckpointScenario";

const copy = (v:any)=>JSON.parse(JSON.stringify(v));
test("issued scout order loses future knowledge on strict checkpoint restore, then reveals identical cells each tick",()=>{
    const g=shroudCheckpointScenario(); let h:ReturnType<typeof shroudCheckpointScenario>|undefined;
    try{
        g.advance(5);g.scout();g.advance(20);const b=g.state(),r=new Replay();r.unserialize(g.snapshot());
        expect(r.worldState.traits.map((x:any)=>x.key)).toEqual(["MapShroudTrait","CrateGeneratorTrait"]);
        expect(r.worldState.traits[1].state).toEqual({version:2,crates:[]});
        const shrouds=g.game.mapShroudTrait.captureState();h=shroudCheckpointScenario(r);h.advance(190);
        expect(h.state().explored[0]).toBeGreaterThan(b.explored[0]+100);
        const live=h.game.mapShroudTrait.getPlayerShroud(h.blue), events:string[]=[];
        live.onChange.subscribe((e:any)=>events.push(e.type));
        h.restore(r);
        expect(h.state()).toEqual(b);expect(h.game.mapShroudTrait.getPlayerShroud(h.blue)).toBe(live);
        expect(events).toContain("full");expect(h.game.mapShroudTrait.captureState()).toEqual(shrouds);
        for(let i=20;i<190;i++){g.step();h.step();expect(h.state()).toEqual(g.state());}
        expect(h.state().cell).toEqual([31,24]);expect(h.state().explored[0]).toBeGreaterThan(b.explored[0]+100);
        expect(h.game.mapShroudTrait.captureState()).toEqual(g.game.mapShroudTrait.captureState());
    }finally{g.dispose();h?.dispose();}
},45000);
const lo={rx:2,ry:2,z:0,terrainType:TerrainType.Clear},hi={rx:3,ry:2,z:4,terrainType:TerrainType.Clear};
const terrain:any={getMapSize:()=>({width:6,height:6}),getMaxTileHeight:()=>4,getAll:()=>[lo,hi]};
test("cold shroud retains projected hills for pending and subsequent circular/rectangle reveals",()=>{
    const player={playerListIndex:0}, t=new MapShroudTrait({tiles:terrain},{}), original=new MapShroud().fromTiles(terrain);
    original.revealAround(lo,2,0); original.revealTemporarily({tile:lo,tileElevation:0});
    const snap=(s:any)=>({version:1,players:[{index:0,shroud:s,visibleObjectIds:[],discoveredHouseIndexes:[]}],revealedToAllIds:[],gapGeneratorIds:[]});
    t.restoreState(copy(snap(original.captureState())),{strict:true,resolvePlayerByIndex:()=>player});
    const view=t.getPlayerShroud(player); original.update(); view.update();
    expect(view.captureState()).toEqual(original.captureState());expect(view.getShroudType(hi)).not.toBe(ShroudType.Explored);
    original.revealArea(lo,5,5); const encoded=copy(snap(original.captureState()));
    expect(encoded.players[0].shroud.invalidations[0].elevation).toBe("unlimited"); t.restoreState(encoded,{strict:true,resolvePlayerByIndex:()=>player});
    original.update();view.update();expect(view.captureState()).toEqual(original.captureState());expect(view.getShroudType(hi)).toBe(ShroudType.Explored);
    const current=view.captureState(), bad=copy(encoded); bad.players[0].shroud.padding++;
    expect(()=>t.restoreState(bad,{strict:true,resolvePlayerByIndex:()=>player})).toThrow();expect(view.captureState()).toEqual(current);
    const broken=copy(encoded);broken.players[0].visibleObjectIds.push(932);
    expect(()=>t.restoreState(broken,{strict:true,resolvePlayerByIndex:()=>player,resolveObjectById:()=>undefined})).toThrow();expect(view.captureState()).toEqual(current);
});
test("legacy checkpoint with no shroud entry leaves replay-built visibility untouched",()=>{
    const g=shroudCheckpointScenario();try{g.advance(5);g.scout();g.advance(20);const r=new Replay();r.unserialize(g.snapshot());
        r.worldState.traits=[];g.advance(190);const live=g.game.mapShroudTrait.getHash();g.restore(r);
        expect(g.game.mapShroudTrait.getHash()).toBe(live);
    }finally{g.dispose();}
},45000);
