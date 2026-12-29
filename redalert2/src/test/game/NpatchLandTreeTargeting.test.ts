import {test,expect} from "bun:test";
import {runLandTreeTargeting} from "../helpers/NpatchLandTreeTargeting";
import {treeCases,routesFor,checkTreeCase} from "../helpers/NpatchLandTreeTargetingCases";
for(const c of treeCases)test(`B77 stock=${c.stock} ${c.actorKind} mode${c.landMode} ${c.kind}, Ctrl=${c.force}`,()=>{
    const results=routesFor(c).map(route=>runLandTreeTargeting(c.stock,c.landMode,c.actorKind,c.kind,c.force,route));
    expect(checkTreeCase(c,results)).toBe(c.allowed?65:c.kind.endsWith("cell")?130:195);
},30000);
