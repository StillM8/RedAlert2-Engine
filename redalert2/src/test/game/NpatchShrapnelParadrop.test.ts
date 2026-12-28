import {test} from 'bun:test';
import {runShrapnelParadrop} from '../helpers/NpatchShrapnelParadrop';
import {shrapnelParadropCases,verifyShrapnelParadrop} from '../helpers/NpatchShrapnelParadropCases';
for(const o of shrapnelParadropCases)test('ordinary actual shrapnel child B48 '+JSON.stringify(o),()=>{
 const result=runShrapnelParadrop(o);
 console.log("B48_REPLAY_WORLD "+JSON.stringify(result));
 verifyShrapnelParadrop(result);
},20000);
