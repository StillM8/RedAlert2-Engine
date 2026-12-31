import {expect,test} from "bun:test";
import {runAresCivilianEnemy,type CivilianEnemyCase} from "../helpers/AresCivilianEnemySkirmish";

const cases:[string,CivilianEnemyCase,boolean][]=[
    ["explicit true admits ordinary idle guard fire against genuine passive-house infantry",{tag:"yes"},true],
    ["explicit false retains neutral protection",{tag:"no"},false],
    ["omission retains neutral protection",{},false],
    ["malformed scalar retains neutral protection",{tag:"malformed"},false],
    ["malformed list retains neutral protection",{tag:"list"},false],
    ["insignificant target is still excluded",{tag:"yes",insignificant:true},false],
    ["zero-threat target is still excluded",{tag:"yes",zeroThreat:true},false],
    ["illegal target is still excluded",{tag:"yes",illegal:true},false],
    ["special occupier target remains held",{tag:"yes",occupier:true},false],
    ["ordinary area-guard path remains held",{tag:"yes",areaGuard:true},false],
    ["NPatch profile retains neutral protection",{tag:"yes",profile:"npatch"},false],
    ["Phobos profile retains neutral protection",{tag:"yes",profile:"phobos"},false],
    ["mixed profile retains neutral protection",{tag:"yes",profile:"mixed"},false],
    ["explicit attack remains valid without CivilianEnemy",{tag:"no",manual:true},true],
    ["explicit attack remains valid with CivilianEnemy",{tag:"yes",manual:true},true],
];
for(const [name,config,fires] of cases)test("Ares CivilianEnemy: "+name,()=>{
    const r=runAresCivilianEnemy(config);
    expect(r.initial).toBe(500);
    expect(r.shots.map(s=>s.weapon)).toEqual(fires?["Probe"]:[]);
    expect(r.after).toBe(fires?475:500);
},30000);
