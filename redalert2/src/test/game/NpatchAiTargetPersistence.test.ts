import {test,expect} from "bun:test";
import {runAiTargetPersistence} from "../helpers/NpatchAiTargetPersistence";
import {persistenceCases,checkPersistencePair} from "../helpers/NpatchAiTargetPersistenceCases";
for(const c of persistenceCases)test(`B42 actual AI ${c.kind} target persists despite repeated incoming hits, stock=${c.stock}`,()=>{
    const a=runAiTargetPersistence(c.stock,c.kind),b=runAiTargetPersistence(c.stock,c.kind);
    expect(checkPersistencePair(c,a,b)).toBe(a.after.tick);
},30000);
