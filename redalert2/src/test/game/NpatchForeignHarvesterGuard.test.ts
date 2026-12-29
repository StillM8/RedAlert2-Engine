import {test,expect} from "bun:test";
import {runForeignHarvesterGuard} from "../helpers/NpatchForeignHarvesterGuard";
import {guardCases,guardRoutes,checkGuardCase} from "../helpers/NpatchForeignHarvesterGuardCases";
for(const c of guardCases)test(`B10 stock=${c.stock}, owner=${c.own}, active ${c.phase}: actual Guard key/wire`,()=>{
    const results=guardRoutes.map(route=>runForeignHarvesterGuard(c.stock,c.own,c.phase,route));
    expect(checkGuardCase(c,results)).toBe(c.own?700:1400);
},30000);
