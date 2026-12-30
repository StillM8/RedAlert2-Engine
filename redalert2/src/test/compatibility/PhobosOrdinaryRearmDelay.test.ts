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
 const first=(c:RearmCase)=>{const g=ordinaryRearmWorld(c);try{g.shoot();g.waitShots(1);return g.shots[0];}finally{g.dispose();}};
 const stock=first({});
 for(const [c,delay] of [
  [{local:key+"=7"},35],[{local:key+"=6,6"},34],[{local:key+"=8,2"},36],[{global:key+"=5",local:key+"=0"},28]
 ] as const){
  const fixed=first(c);expect(fixed.tick).toBe(stock.tick);expect(fixed.delay).toBe(delay);expect(fixed.rng).toEqual(stock.rng);
 }
 const range=first({local:key+"=2,8"});expect(range.tick).toBe(stock.tick);
 const rng=new Prng(0);rng.restoreState(stock.rng);const delay=rng.generateRandomInt(2,8);
 expect(range.delay).toBe(28+delay);expect(range.rng).toEqual(rng.captureState());
},30000);
test("ordinary Phobos rearm: real authored cloak acquisition then emitted decloak keeps legacy full rearm",()=>{
 const g=ordinaryRearmWorld({cloak:true,local:key+"=7"});
 try{
  expect(g.host.rules.cloakable).toBe(true);expect(g.host.cloakableTrait.isCloakable()).toBe(true);
  for(let i=0;i<120&&!g.host.cloakableTrait.isCloaked();i++)g.step();
  expect(g.host.cloakableTrait.isCloaked()).toBe(true);expect(g.cloakChanges.some(e=>e.active)).toBe(true);
  g.shoot();g.waitShots(1);const shot=g.shots[0];
  expect(shot.weapon).toBe("Beacon");expect(shot.delay).toBe(28);
  expect(g.cloakChanges.some(e=>!e.active&&e.tick===shot.tick)).toBe(true);
  expect(g.host.cloakableTrait.isCloaked()).toBe(false);
 }finally{g.dispose();}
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
  const prefixCount=g.shots.length;expect(prefixCount).toBe(1);
  expect(saved.equipped).toBe(true);expect(saved.task).toMatchObject({type:"attack",weapon:{name:"Beacon",slot:1,owner:g.host.id},target:{object:g.depot.id}});
  expect(saved.weapon.cooldownTicks).toBeGreaterThan(0);
  expect(g.shots[0].delay).toBeGreaterThanOrEqual(30);expect(g.shots[0].delay).toBeLessThanOrEqual(36);
  const replay=new Replay();replay.unserialize(g.checkpoint());h=ordinaryRearmWorld(c,replay);h.step(replay.finishedTick);
  // The shipping solo resume replays recorded actions before applying the
  // strict snapshots. Its event observer therefore sees the historical shot,
  // too. Witness that exact prefix at the frontier, not an assumed empty log.
  expect(h.turns.isResuming()).toBe(false);expect(h.shots).toEqual(g.shots);
  expect(h.state()).toEqual(saved);
  for(let i=0;i<110;i++){g.step();h.step();expect(h.state()).toEqual(g.state());}
  expect(h.shots.length-prefixCount).toBeGreaterThanOrEqual(2);
  expect(h.shots.slice(prefixCount)).toEqual(g.shots.slice(prefixCount));
  expect(h.shots).toEqual(g.shots);
 }finally{g.dispose();h?.dispose();}
},30000);
