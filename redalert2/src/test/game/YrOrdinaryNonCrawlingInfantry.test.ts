import {expect,test} from "bun:test";
import {EngineType} from "@/engine/EngineType";
import {GAME_PROFILES} from "@/engine/GameProfile";
import {playProneCase as hostile,replayProneCase as replayHostile,mountedYr,type ProneCase} from "../helpers/YrOrdinaryNonCrawlingScenario";
import {playProneCase as paid,replayProneCase as replayPaid} from "../helpers/YrOrdinaryPaidNonCrawlingScenario";
const variants:readonly [string,ProneCase,number,number,number][]=[
 ["explicit crawling",{crawls:true},7,8,7], ["native default",{},7,8,7],
 ["case variant held",{rawCrawls:"No"},7,8,30], ["numeric false held",{rawCrawls:"0"},7,8,30],
 ["graphics alias held",{crawls:false,imageAlias:true},7,8,30], ["map image override held",{crawls:false,mapImage:true},7,8,30],
 ["cyborg held",{crawls:false,special:"Cyborg"},7,8,30], ["occupier held",{crawls:false,special:"Occupier"},7,8,30],
 ["nonhuman held",{crawls:false,special:"NotHuman"},7,8,30], ["area hit held",{crawls:false,spread:1},8,8,30],
 ["NPatch held",{crawls:false,npatch:"extended-169"},8,8,30], ["Phobos held",{crawls:false,phobos:"0.4.0.2"},8,8,30],
 ["unmounted held",{crawls:false,profile:null},8,8,30], ["named YR held",{crawls:false,profile:{...mountedYr,activeMod:"named"}},8,8,30],
 ["RA2 held",{crawls:false,profile:{...GAME_PROFILES.ra2,activeEngine:EngineType.RedAlert2}},8,8,30],
 ["MO held",{crawls:false,profile:{...GAME_PROFILES["mental-omega"],activeEngine:EngineType.YurisRevenge}},8,8,30],
 ["ordinary fearless unchanged",{crawls:false,fearless:true},16,16,15]
];
test("actual hostile ordinary direct damage never makes proven explicit noncrawling standing foot prone",()=>{
 const r=hostile({crawls:false});expect(r.hits.map(x=>[x.appliedDamage,x.hpAfter,x.prone])).toEqual([[16,84,false],[16,68,false],[16,52,false]]);
 expect(r.attacks).toHaveLength(3);expect(r.attacks.every(x=>x.ordinary&&x.unmodified&&!x.incidental&&x.sameArt&&x.sameSection&&x.own)).toBe(true);
 expect(r.rows.every(x=>!x.prone&&!x.suppressed)).toBe(true);expect(r.rows[0].artCrawls).toBe(false);expect(r.actions).toHaveLength(8);
 expect(replayHostile({crawls:false},r.serial)).toEqual(r.rows);
});
test("actual paid factory delivery, positive damage and normal standing movement",()=>{
 const v={crawls:false},r=paid(v);expect(r.births).toEqual([{tick:65,id:7,price:200},{tick:65,factoryPaid:true,id:7,price:200}]);expect(r.bought.wallet).toEqual([800,1000]);expect(r.bought.hp).toBe(100);expect(r.bought.price).toBe(200);
 expect(r.hits.map(x=>[x.appliedDamage,x.prone,x.hpAfter])).toEqual([[16,false,84],[16,false,68]]);expect(r.rows.every(x=>!x.prone&&!x.suppressed)).toBe(true);
 expect(r.moving.move.velocity.x).toBe(15);expect(r.afterMove.cell).toEqual([26,23]);expect(r.afterMove.tick).toBe(153);expect(r.actions).toHaveLength(7);expect(replayPaid(v,r.serial)).toEqual(r.rows);
});
for(const [name,v,enemy,own,speed] of variants){
 test("actual hostile held "+name,()=>{const r=hostile(v);expect(r.hits.map(x=>x.appliedDamage)).toEqual([16,enemy,16]);expect(replayHostile(v,r.serial)).toEqual(r.rows);});
 test("actual paid held "+name,()=>{const r=paid(v);expect(r.births.some(x=>x.factoryPaid&&x.price===200)).toBe(true);expect(r.hits.map(x=>x.appliedDamage)).toEqual([16,own]);expect(r.moving.move.velocity.x).toBe(speed);expect(replayPaid(v,r.serial)).toEqual(r.rows);});
}
test("moving ordinary body remains standing under genuine first hit, no extra timing change",()=>{
 const v={crawls:false,moving:true},r=paid(v);expect(r.hits.map(x=>[x.appliedDamage,x.prone])).toEqual([[16,false],[16,false]]);expect(r.moving.move.velocity.x).toBe(15);expect(r.afterMove.tick).toBe(202);expect(replayPaid(v,r.serial)).toEqual(r.rows);
});
test("genuine unsupported area hit creates prior suppression; later direct impact retains existing refresh",()=>{
 const v={crawls:false,priorArea:true},r=paid(v);expect(r.priorHits.map(x=>[x.weapon,x.appliedDamage,x.prone])).toEqual([["SPLASHPROBE",16,false]]);expect(r.hits.map(x=>[x.appliedDamage,x.prone])).toEqual([[8,true],[8,true]]);expect(r.beforeMove.suppression.suppressionTicks).toBe(29);expect(r.moving.move.velocity.x).toBe(30);expect(replayPaid(v,r.serial)).toEqual(r.rows);
});
