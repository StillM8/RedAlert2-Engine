import {expect,test} from "bun:test";
import {Replay} from "@/network/gamestate/Replay";
import {walletCampaign} from "@/test/helpers/PhobosImpactWallet";
import {AttackState} from "@/game/gameobject/trait/AttackTrait";
for(const [label,amount,profile,end,hp] of [
 ["grant","+125","0.4.0.2",225,3980],["affordable debit","-100","0.4.0.2",0,3980],["cannot afford","-101","0.4.0.2",100,4000],
 ["disabled","-101","none",100,3980],["absent",undefined,"0.4.0.2",100,3980],["zero","0","0.4.0.2",100,3980],
 ["noninteger","1.5","0.4.0.2",100,3980]] as const){
 test("actual player order: "+label,()=>{const g=walletCampaign({amount,edition:profile});try{expect(g.read().credits).toBe(100);g.fire();g.step(45);
 expect(g.read().credits).toBe(end);expect(g.read().hp).toBe(hp);expect(g.read().enemy).toBe(0);}finally{g.dispose();}});}
test("one grant on multi-target detonation, not per target",()=>{const g=walletCampaign({amount:"23",spread:true});try{g.fire();g.step(40);expect(g.read().credits).toBe(123);expect(g.read().hp).toBeLessThan(4000);expect(g.neighbors().length).toBe(1);expect(g.neighbors()[0]).toBeLessThan(4000);}finally{g.dispose();}});
test("debit only on actual arrival, survives a fresh saved in-flight projectile",()=>{const c={amount:"-60",delayed:true},g=walletCampaign(c);let cold:typeof g|undefined;
 try{g.fire();g.step();const start=g.read();expect(start.shots).toBe(1);expect(start.credits).toBe(100);expect(start.hp).toBe(4000);
 const r=new Replay();r.unserialize(g.snapshot());cold=walletCampaign(c,r);cold.step(start.tick);expect(cold.read()).toEqual(start);
 for(let i=0;i<180;i++){g.step();cold.step();expect(cold.read()).toEqual(g.read());}expect(g.read().shots).toBe(0);expect(g.read().credits).toBe(40);expect(g.read().hp).toBe(3980);
 }finally{g.dispose();cold?.dispose();}});
test("second order spends funds while first attack is winding up",()=>{const g=walletCampaign({amount:"-90",fireUp:8,secondaryAmount:-25});
 try{g.fire();g.step(2);expect(g.read().phase).toBe(AttackState.FireUp);g.otherFire();g.step(35);expect(g.read().credits).toBe(75);expect(g.read().hp).toBe(3999);}finally{g.dispose();}});

test("authored mission change-house during flight pays the new owner, not launch player",()=>{
 const g=walletCampaign({amount:"75",delayed:true,capture:true});
 try{g.fire();g.step();expect(g.read().shots).toBe(1);g.selectShooter();g.step();
     expect(g.shooter.owner).toBe(g.depot.owner);expect(g.read().shots).toBe(1);
     g.step(100);expect(g.read().credits).toBe(100);expect(g.read().enemy).toBe(75);}
 finally{g.dispose();}
});
test("underfunding after launch settles up to the engine's nonnegative balance at impact",()=>{
 const g=walletCampaign({amount:"-90",delayed:true,secondaryAmount:-70});
 try{g.fire();g.step();expect(g.read().shots).toBe(1);g.otherFire();g.step();expect(g.read().credits).toBe(30);g.step(100);
     expect(g.read().credits).toBe(0);expect(g.read().hp).toBe(3979);}
 finally{g.dispose();}
});
