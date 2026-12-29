import {test,expect} from "bun:test";
import {areaWalletBattle} from "@/test/helpers/PhobosAreaWallet";
for (const [name,amount,fee,edition,balance,hp] of [
 ["grant after separate paid launch",65,-30,"0.4.0.2",135,980],
 ["negative area transaction without Techno fire check",-150,0,"0.4.0.2",0,980],
 ["unaffordable Ares launch prevents impact",300,-101,"0.4.0.2",100,1000],
 ["edition off preserves only Ares launch cost",65,-30,"none",70,980],
 ["no fee no change",0,0,"0.4.0.2",100,980],
] as const) test(name,()=>{
 const g=areaWalletBattle(amount,fee,edition);
 try{g.step(3);expect(g.read().hp).toEqual([1000,1000]);g.activate();g.step(5);
 expect(g.read().hp).toEqual([hp,hp]);expect(g.read().credits).toBe(balance);expect(g.read().enemy).toBe(0);}
 finally{g.dispose();}
});
