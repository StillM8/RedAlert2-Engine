import {test,expect} from "bun:test";
import {TerrainType} from "@/engine/type/TerrainType";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {runNavalCameoAfterSpy} from "../helpers/NpatchNavalCameoAfterSpy";

for(const stock of [false,true])for(const explicitNaval of [false,true]){
    test(`B83 actual land spy and separated naval cameos [stock=${stock},explicitNaval=${explicitNaval}]`,()=>{
        const r=runNavalCameoAfterSpy(stock,explicitNaval);
        expect(r.noticeCount).toBe(1);
        expect(r.notice).toMatchObject({source:r.spyId,target:r.targetId,sourceOwner:"Blue",targetOwner:"Amber"});
        expect(r.targetOwner).toBe("Amber");expect(r.targetAlive).toBe(true);
        expect(r.paid).toBe(600);
        const pre=[0,1,0,1],post=[1,1,Number(explicitNaval),1],enemy=[0,0,0,1];
        expect(r.pre.map(b=>b.rank)).toEqual(pre);expect(r.post.map(b=>b.rank)).toEqual(post);
        for(const births of [r.pre,r.post]){
            expect(births.map(b=>b.name)).toEqual(["LANDPLAIN","LANDRANK","SEAPLAIN","SEARANK"]);
            expect(births.map(b=>b.value)).toEqual([75,75,75,75]);
            expect(births.every(b=>b.paid&&b.owner==="Blue")).toBe(true);
            const factoryIds=[r.factoryIds[0],r.factoryIds[0],r.factoryIds[1],r.factoryIds[1]];
            expect(births.map(b=>b.factoryId)).toEqual(factoryIds);
            expect(births.map(b=>b.deliveringFactoryId)).toEqual(factoryIds);
            expect(births.map(b=>b.terrain)).toEqual([TerrainType.Clear,TerrainType.Clear,TerrainType.Water,TerrainType.Water]);
        }
        expect(new Set([...r.pre,...r.post].map(b=>b.id)).size).toBe(8);
        const check=(sample:typeof r.initial,ranks:number[],flags:boolean[])=>{
            expect(sample.local.flags).toEqual(flags);expect(sample.enemy.flags).toEqual([false,false]);
            expect(sample.local.country).toEqual(["LANDRANK","SEARANK"]);expect(sample.enemy.country).toEqual(["SEARANK"]);
            for(const [side,expected] of [[sample.local,ranks],[sample.enemy,enemy]] as const){
                expect(side.images.map(i=>i.queue)).toEqual([QueueType.Vehicles,QueueType.Vehicles,QueueType.Ships,QueueType.Ships]);
                expect(side.images.map(i=>Number(i.alternate))).toEqual(expected);
                expect(side.images.map(i=>i.frame)).toEqual(expected.map((v,i)=>2*i+v));
                expect(side.images.map(i=>i.pixel)).toEqual(expected.map((v,i)=>2*i+v+1));
                expect(side.images.every(i=>i.visible)).toBe(true);
            }
        };
        for(const sample of [r.initial,r.beforeSpy])check(sample,pre,[false,false]);
        for(const sample of [r.notice.read,r.afterSpy,r.final])check(sample,post,[true,explicitNaval]);
        expect(r.beforeSpy.enemy).toEqual(r.final.enemy);
        if(!explicitNaval)expect(r.beforeSpy.local.images.slice(2)).toEqual(r.final.local.images.slice(2));
    },30000);
}
