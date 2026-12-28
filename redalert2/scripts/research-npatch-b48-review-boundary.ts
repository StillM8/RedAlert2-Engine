import assert from 'node:assert/strict';
import {runShrapnelParadrop,type Case} from '../src/test/helpers/NpatchShrapnelParadrop';
const cases:Case[]=[
 {edition:"extended-169",route:"child",phase:"falling",healing:"verses"},
 {edition:"extended-169",route:"child",phase:"falling",healing:"falloff"},
 {edition:"extended-169",route:"child",phase:"falling",elevated:true},
 {edition:"extended-169",route:"child",phase:"landed",elevated:true},
 {edition:"extended-169",route:"child",phase:"falling",zeroBody:true},
];
for(const o of cases){
 const r=runShrapnelParadrop(o);
 const {orders,records,cold,coldRecords,...live}=r;
 console.log("B48_BOUNDARY_WORLD "+JSON.stringify(r));
 assert.deepEqual(cold,live);assert.deepEqual(records,coldRecords);
}
