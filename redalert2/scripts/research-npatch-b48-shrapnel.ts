import {runShrapnelParadrop} from '../src/test/helpers/NpatchShrapnelParadrop';
import assert from 'node:assert/strict';
import {shrapnelParadropCases as cases} from '../src/test/helpers/NpatchShrapnelParadropCases';
for(const o of cases){
 const r=runShrapnelParadrop(o);
 const {orders,records,cold,coldRecords,...live}=r;
 console.log("B48_REPLAY_WORLD "+JSON.stringify(r));
 assert.deepEqual(cold,live);assert.deepEqual(records,coldRecords);
}
