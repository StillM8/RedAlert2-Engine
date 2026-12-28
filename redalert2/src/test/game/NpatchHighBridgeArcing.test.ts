import {test,expect} from "bun:test";
import {runHighBridgeArcing} from "../helpers/NpatchHighBridgeArcing";
import {bridgeCases,bridgeRoutes,checkBridgeCase} from "../helpers/NpatchHighBridgeArcingCases";
for(const c of bridgeCases)test(`B84 stock=${c.stock}, ${c.kind}, cliff=${c.cliff}, SubjectToCliffs=${c.subjectToCliffs}, Ctrl=${c.force}`,()=>{
    const results=bridgeRoutes(c).map(route=>runHighBridgeArcing(c.stock,c.cliff,c.subjectToCliffs,c.kind,c.force,route));
    expect(checkBridgeCase(c,results)).toBe(150);
},30000);
