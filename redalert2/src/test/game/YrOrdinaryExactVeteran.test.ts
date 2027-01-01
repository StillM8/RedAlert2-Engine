import {test,expect} from "bun:test";
import {EngineType} from "@/engine/EngineType";
import {playExactVeteran,replayExactVeteran,type ExactVeteranCase} from "../helpers/YrOrdinaryExactVeteran";
const cases:readonly [string,ExactVeteranCase,number|null,number|null,number][]=[
 ["selected exact one rank",{},1,0,450],
 ["just below",{value:599},0,599,500],
 ["just above",{value:601},1,0,450],
 ["combined XP",{prior:true},0,600,500],
 ["victim plant discount",{discount:true},0,600,500],
 ["victim country unit price discount",{countryDiscount:true},0,600,500],
 ["unmounted",{profile:null},0,600,500],
 ["RA2",{profile:{id:"ra2",engine:EngineType.RedAlert2,activeEngine:EngineType.RedAlert2}},0,600,500],
 ["named mod",{profile:{id:"yr",engine:EngineType.YurisRevenge,activeEngine:EngineType.YurisRevenge,activeMod:"mental-omega"}},0,600,500],
 ["Phobos",{phobos:"0.4.0.2"},0,600,500],
 ["NPatch",{npatch:"extended-169"},0,600,500],
 ["zero victim value",{value:0},0,0,500],
 ["friendly forced kill",{friendly:true},0,0,500],
 ["custom XP",{customXp:true},0,600,500],
 ["untrainable",{trainable:false},null,null,500],
];
for(const [label,c,level,xp,probeHp] of cases)test(label+" actual paid infantry direct kill and subsequent damage with independent replay",()=>{
 const r=playExactVeteran(c);
 expect(r.births).toHaveLength(1);expect(r.births[0]).toMatchObject({id:r.bought.actor.id,hp:150,paid:true,price:200});
 expect(r.bought.bank).toEqual([800,1000]);expect(r.final.bank).toEqual([800,1000]);
 expect(r.afterKill.target).toMatchObject({hp:0,destroyed:true,spawned:false,owner:c.friendly?"Blue":"Amber"});
 const hits=r.damage.filter(d=>d.target===r.afterKill.target.id);expect(hits).toHaveLength(3);
 expect(hits.map(d=>[d.rank,d.appliedDamage,d.hpAfter])).toEqual([[0,100,200],[0,100,100],[0,100,0]]);
 expect(r.kills.at(-1)).toMatchObject({target:r.afterKill.target.id,tick:hits[2].tick,actor:r.bought.actor.id});
 expect(r.wires).toHaveLength(c.prior?3:2);expect(r.wires.every(t=>Number.isSafeInteger(t))).toBe(true);
 expect(r.afterKill.actor.state).toEqual(level===null?null:{level,xp});expect(r.afterProbe.probe.hp).toBe(probeHp);
 expect(r.damage.filter(d=>d.target===r.afterProbe.probe.id)).toEqual([expect.objectContaining({rank:level??0,appliedDamage:600-probeHp,hpAfter:probeHp})]);
 if(level===1){expect(r.promotions).toEqual([{tick:hits[2].tick,id:r.bought.actor.id,level:1,state:{level:1,xp:0}}]);}
 else expect(r.promotions).toHaveLength(0);
 expect(replayExactVeteran(c,r.serial)).toEqual(r.rows);
},30000);
