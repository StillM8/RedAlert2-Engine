import {expect,test} from "bun:test";
import {startBranchingCampaign} from "@/test/helpers/BranchingCampaign";
import {art} from "@/test/helpers/AuthoredRelayContent";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {Vector2} from "@/game/math/Vector2";
import {Replay} from "@/network/gamestate/Replay";

function setup(foundation:string,resume?:Replay) {
    const section=art.getSection("DEPOT")!,previous=section.getString("Foundation");
    // The test missions use independent parsed art; the shared base fixture stays unchanged.
    try{section.set("Foundation",foundation);return startBranchingCampaign(resume,undefined,1,
        s=>s+"\n[Units]\n0=Lead,VAN,256,20,25,0,Guard,None,0,0,0,0,0,0");}
    finally{section.set("Foundation",previous);}
}
function positions(g:ReturnType<typeof setup>) {
    return g.game.world.getAllObjects().filter(o=>o.isTechno()).map(o=>[o.id,o.name,o.tile.rx,o.tile.ry,o.position.subCell,o.position.desiredSubCell,
        ...o.position.getTileOffset().toArray(),...o.position.worldPosition.toArray()]);
}
for(const foundation of ["1x1","2x3"])test("exact world positions survive three cold saves: "+foundation,()=>{
    let run=setup(foundation);
    try {
        run.step(3);
        const objs=run.game.world.getAllObjects(),building=objs.find(o=>o.name==="DEPOT")!,
            inf=objs.find(o=>o.name==="MECHANIC")!,van=objs.find(o=>o.name==="VAN")!;
        expect((building as any).getFoundation()).toMatchObject(foundation==="1x1"?{width:1,height:1}:{width:2,height:3});
        // Deliberately distinguish a zero anchor from the centered unit cell;
        // a continuously moving unit/vehicle is not always at a quadrant center.
        expect(building.position.getTileOffset().toArray()).toEqual([0,0]);
        inf.position.setTileOffset(new Vector2(18.25,96.75));van.position.setTileOffset(new Vector2(138.5,211.125));
        inf.position.desiredSubCell=4;expect(inf.position.clone().desiredSubCell).toBe(4);
        const initial=positions(run);
        for(let i=0;i<3;i++){
            const save=new Replay();save.unserialize(run.checkpoint());run.dispose();run=setup(foundation,save);run.step(save.finishedTick);
            expect(positions(run)).toEqual(initial);
        }
    }finally{run.dispose();}
},20000);
test("older snapshots keep an existing building anchor; malformed exact offsets fail before world mutation",()=>{
    const run=setup("2x3"),same=setup("2x3");
    try{
        const original=captureWorldState(run.game),first=structuredClone(original);
        for(const object of first.objects) if(object.position) {delete (object.position as any).tileOffset;delete object.position.desiredSubCell;}
        const expected=positions(same);restoreWorldState(same.game,first,{strict:true});expect(positions(same)).toEqual(expected);
        const invalid=structuredClone(original);invalid.objects.find(o=>o.position)!.position!.desiredSubCell=5;
        expect(()=>restoreWorldState(same.game,invalid,{strict:true})).toThrow("position");
        for(const v of [null,[1],["3",0],[2,Infinity],{}]){
            const bad=structuredClone(original);(bad.objects.find(o=>o.position)!.position as any).tileOffset=v;
            expect(()=>restoreWorldState(same.game,bad,{strict:true})).toThrow("position");expect(positions(same)).toEqual(expected);
        }
    }finally{run.dispose();same.dispose();}
});
