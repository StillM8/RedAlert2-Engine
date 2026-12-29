import { expect, test } from "bun:test";
import { runWaterArt, type WaterArtCase } from "../helpers/NpatchWaterArt";
import { LandType } from "@/game/type/LandType";

for(const edition of ["extended-169","none"] as const)
    for(const kind of ["enabled","disabled","omitted","simple-deployer","missing-image","missing-type","shp-alt","hover"] as WaterArtCase[])
        test(edition+" "+kind+" water-art renderer",()=>{
            const r=runWaterArt(edition,kind),yes=edition==="extended-169"&&(kind==="enabled"||kind==="hover");
            if(kind==="hover"){const hover=r.states.shift()!;expect(hover.label).toBe("actual-hover");expect(hover.height).toBeGreaterThan(0);expect(hover.visible).toEqual(["dry"]);}
            expect(r.creates).toEqual(yes?["dry","wet"]:["dry"]);
            expect(r.states.map(s=>s.visible)).toEqual(["dry",yes?"wet":"dry","dry","dry","dry","dry",yes?"wet":"dry","dry"].map(v=>[v]));
            expect(r.states.map(s=>s.land)).toEqual([LandType.Clear,LandType.Water,LandType.Water,LandType.Water,LandType.Water,LandType.Water,LandType.Water,LandType.Clear]);
            expect(r.states.map(s=>s.height)).toEqual([0,0,.5,-.25,0,0,0,0]);
            expect(r.states.every(s=>s.unchanged&&s.name==="VAN"&&s.id===r.states[0].id)).toBe(true);
        });
