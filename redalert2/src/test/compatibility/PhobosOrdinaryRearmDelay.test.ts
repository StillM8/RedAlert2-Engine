import {expect,test} from "bun:test";
import {ordinaryRearmWorld,type RearmCase} from "../helpers/PhobosOrdinaryRearmDelay";
import {Replay} from "@/network/gamestate/Replay";
import {Prng} from "@/game/Prng";
const key="ROF.RandomDelay";
const cases:readonly [string,RearmCase,number][]=[
 ["unset preserves existing cadence",{},28],
 ["weapon fixed delay",{local:key+"=7"},35],
 ["global fixed delay",{global:key+"=5"},33],
 ["local overrides global",{global:key+"=5",local:key+"=9"},37],
 ["local zero overrides global",{global:key+"=5",local:key+"=0"},28],
 ["equal range uses fixed",{local:key+"=6,6"},34],
 ["descending range uses first native fixed value",{local:key+"=8,2"},36],
 ["stock preserves existing cadence",{stock:true,local:key+"=7"},28],
 ["mixed preserves existing cadence",{mixed:true,local:key+"=7"},28],
 ["malformed local does not guess global",{global:key+"=5",local:key+"=oops"},28],
 ["array value retains prior",{local:key+"[]=3\n"+key+"[]=5"},28],
 ["negative range held",{local:key+"=-1,3"},28]
];
for(const [name,c,delay] of cases)test("ordinary Phobos rearm: "+name,()=>{
 const g=ordinaryRearmWorld(c);try{
  g.shoot();g.waitShots(3);expect(g.shots.map(s=>s.weapon)).toEqual(["Beacon","Beacon","Beacon"]);
  expect(g.shots.map(s=>s.delay)).toEqual([delay,delay,delay]);
  expect(g.shots.map(s=>s.burst)).toEqual([0,0,0]);
  // A projected invisible impact may settle after the WeaponFire event.
  for(let i=0;i<5&&g.state().hp!==967;i++)g.step();
  expect(g.shots.length).toBe(3);expect(g.state().hp).toBe(967);
  expect(g.shots[1].tick-g.shots[0].tick).toBeGreaterThanOrEqual(delay-1);
 }finally{g.dispose();}
},30000);
test("ordinary Phobos rearm: fixed choice consumes no added scenario RNG, increasing range uses one deterministic inclusive draw",()=>{
 const stock=ordinaryRearmWorld({}),fixed=ordinaryRearmWorld({local:key+"=7"}),range=ordinaryRearmWorld({local:key+"=2,8"});
 try {
  for(const g of [stock,fixed,range]){g.shoot();g.waitShots(1);}
  expect(fixed.shots[0].tick).toBe(stock.shots[0].tick);expect(range.shots[0].tick).toBe(stock.shots[0].tick);
  expect(fixed.shots[0].rng).toEqual(stock.shots[0].rng);
  const rng=new Prng(0);rng.restoreState(stock.shots[0].rng);const delay=rng.generateRandomInt(2,8);
  expect(range.shots[0].delay).toBe(28+delay);expect(range.shots[0].rng).toEqual(rng.captureState());
 }finally{stock.dispose();fixed.dispose();range.dispose();}
},30000);
test("ordinary Phobos rearm: held multi-burst never applies explicit full rearm extension",()=>{
 const g=ordinaryRearmWorld({local:key+"=7",burst:3});
 try{g.shoot();g.waitShots(3);expect(g.shots.map(x=>x.burst)).toEqual([2,1,0]);expect(g.shots[2].delay).toBe(28);}
 finally{g.dispose();}
},30000);
test("ordinary Phobos rearm: actual active selected weapon and PRNG cold continuation during explicit randomized rearm",()=>{
 const c={global:key+"=2,8"},g=ordinaryRearmWorld(c);let h:ReturnType<typeof ordinaryRearmWorld>|undefined;
 try{
  g.shoot();g.waitShots(1);g.step();const saved=g.state();
  expect(saved.equipped).toBe(true);expect(saved.task).toMatchObject({type:"attack",weapon:{name:"Beacon",slot:1,owner:g.host.id},target:{object:g.depot.id}});
  expect(saved.weapon.cooldownTicks).toBeGreaterThan(0);
  expect(g.shots[0].delay).toBeGreaterThanOrEqual(30);expect(g.shots[0].delay).toBeLessThanOrEqual(36);
  const replay=new Replay();replay.unserialize(g.checkpoint());h=ordinaryRearmWorld(c,replay);h.step(replay.finishedTick);
  expect(h.state()).toEqual(saved);
  for(let i=0;i<110;i++){g.step();h.step();expect(h.state()).toEqual(g.state());}
  expect(h.shots.length).toBeGreaterThanOrEqual(2);expect(h.shots).toEqual(g.shots.slice(1));
 }finally{g.dispose();h?.dispose();}
},30000);
