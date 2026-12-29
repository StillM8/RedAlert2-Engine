import assert from 'node:assert/strict';
import {runShrapnelParadrop,type Case} from '../src/test/helpers/NpatchShrapnelParadrop';
const cases:Case[]=[
 {edition:"extended-169",route:"child",phase:"falling",house:"enemies"},
 {edition:"extended-169",route:"child",phase:"falling",house:"npatch-mask"},
 {edition:"extended-169",route:"child",phase:"falling",house:"owner"},
 {edition:"extended-169",route:"child",phase:"falling",house:"ally"},
];
for(const o of cases){
 const r=runShrapnelParadrop(o);
 const {orders,records,cold,coldRecords,...live}=r;
 console.log("B48_HOUSE_WORLD "+JSON.stringify(r));
 assert.deepEqual(cold,live);assert.deepEqual(records,coldRecords);
}
