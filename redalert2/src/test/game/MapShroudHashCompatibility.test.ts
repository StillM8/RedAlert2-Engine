import {expect,test} from "bun:test";
import {MapShroud,ShroudFlag,type MapShroudState} from "@/game/map/MapShroud";
import {TerrainType} from "@/engine/type/TerrainType";
import {fnv32aStrings} from "@/util/math";

const legacy=(s:MapShroudState)=>fnv32aStrings(["MapShroud",s.width,s.height,s.padding,...s.tiles,s.fullInvalidation?1:0]);
function check(view:MapShroud){
    const captured=view.captureState();
    expect(view.getHash()).toBe(legacy(captured));
    expect(view.captureState()).toEqual(captured); // hashing is read-only
}
test("all 256 byte values, order, dimensions, padding and invalidation flag match original scalar hash",()=>{
    // Restore supports every Uint8 value, not only current ShroudType bits.
    // Exercise all decimal widths and both final flag spellings.
    for(const [width,height,padding] of [[16,16,0],[19,27,3],[42,42,0],[64,49,2]]){
        const state:MapShroudState={version:1,width,height,padding,tiles:Array.from({length:width*height},(_,i)=>i%256),
            fullInvalidation:false,temporaryReveals:[],invalidations:[]};
        const view=new MapShroud();
        for(const order of [state.tiles,state.tiles.slice().reverse(),state.tiles.map(n=>(n*73+19)%256)]){
            for(const flag of [false,true]){
                view.restoreState({...state,tiles:order,fullInvalidation:flag});check(view);
            }
        }
    }
});
test("live shroud mutation, flags, pending and applied reveals, copy and checkpoint restoration preserve exact old hash",()=>{
    const lo={rx:4,ry:4,z:0,terrainType:TerrainType.Clear};
    const hi={rx:5,ry:4,z:4,terrainType:TerrainType.Clear};
    const map={getMapSize:()=>({width:10,height:10}),getMaxTileHeight:()=>4,getAll:()=>[lo,hi],
        getByMapCoords:(rx:number,ry:number)=>[lo,hi].find(t=>t.rx===rx&&t.ry===ry)};
    const view=new MapShroud().fromTiles(map);
    check(view);const initial=view.getHash();
    view.revealAround(lo,3,0);view.revealTemporarily({tile:lo,tileElevation:0});check(view);
    view.invalidateFull();check(view);expect(view.getHash()).not.toBe(initial);
    view.update();check(view);expect(view.getHash()).not.toBe(initial);
    view.toggleFlagsAround(lo,2,ShroudFlag.Darken,true);check(view);
    const saved=JSON.parse(JSON.stringify(view.captureState())) as MapShroudState,hash=view.getHash();
    const decoded=new MapShroud().fromTiles(map);decoded.restoreState(saved);check(decoded);
    const target=new MapShroud().fromTiles(map);target.revealAll();check(target);
    target.restoreState(decoded.captureState());check(target);expect(target.getHash()).toBe(hash);expect(target.captureState()).toEqual(saved);
    view.revealArea(lo,5,3);target.revealArea(lo,5,3);check(view);check(target);
    for(let i=0;i<8;i++){view.update();target.update();check(view);check(target);expect(target.getHash()).toBe(view.getHash());}
    view.toggleFlagsAround(lo,2,ShroudFlag.Darken,false);check(view);
    target.copy(view);check(target);
    // copy intentionally leaves its existing invalidation flag; compare to
    // each live view's own captured state instead of assuming identical flags.
    target.reset();check(target);target.revealAll();check(target);
});
