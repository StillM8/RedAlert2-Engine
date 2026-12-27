import {test,expect} from "bun:test";
import {openCrateScenario} from "@/test/helpers/AresRandomCrateSkirmish";
import {captureWorldState,restoreWorldState,type WorldStateSnapshot} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {OrderType} from "@/game/order/OrderType";
type S=ReturnType<typeof openCrateScenario>;
const copy=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
const step=(s:S,n:number)=>{for(let i=0;i<n;i++)s.tick();};
const save=(s:S)=>copy({world:captureWorldState(s.game),ext:captureExtensionState(s.game)});
const read=(s:S)=>({world:save(s),hash:s.game.getHash(),counter:s.blue.cratesPickedUp,events:copy(s.observed)});
const load=(s:S,v:ReturnType<typeof save>)=>{restoreWorldState(s.game,v.world,{strict:true});restoreExtensionState(s.game,v.ext,{strict:true,superWeaponWorld:s.game});};
function pick(s:S,id:number){const {tile}=s.game.getObjectById(id),n=s.observed.length;s.actions.orderUnits([s.collector.id],OrderType.Move,tile.rx,tile.ry);
 for(let i=0;i<400&&s.observed.length===n;i++)s.tick();expect(s.observed.length).toBe(n+1);
 for(let i=0;i<90&&s.collector.unitOrderTrait.hasTasks();i++)s.tick();step(s,3);
}
test("actual partial pickup counter restores, legacy booleans and invalid counters reject before any mutation",()=>{
 const a=openCrateScenario("zero",{staticOverlay:true}),b=openCrateScenario("zero",{staticOverlay:true});
 try{
 for(const s of [a,b]){step(s,19);pick(s,s.game.crateGeneratorTrait.captureState().crates[0].objectId);expect(s.blue.cratesPickedUp).toBe(1);}
 const checkpoint=save(a);expect(save(b)).toEqual(checkpoint);expect(checkpoint.world.generatedCrates!.crates.length).toBe(4);
 const p=checkpoint.world.players.find(p=>p.index===a.blue.playerListIndex)!;expect(p.cratesPickedUp).toBe(1);
 step(b,4);b.blue.cratesPickedUp=17;const before=read(b);
 const edits:((w:WorldStateSnapshot)=>void)[]=[
  w=>delete w.players.find(p=>p.index===a.blue.playerListIndex)!.cratesPickedUp,
  ...[-1,1.5,Infinity,"1"].map(value=>(w:WorldStateSnapshot)=>{(w.players.find(p=>p.index===a.blue.playerListIndex)! as any).cratesPickedUp=value;}),
  w=>{w.objects.find(o=>o.core.generatedCrateOrigin)!.core.generatedCrate=true;},
  w=>{w.objects.find(o=>o.position?.rx===23&&o.position?.ry===27)!.core.generatedCrate=false;},
 ];
 for(const mutate of edits){const bad=copy(checkpoint);bad.world.players[0].credits+=73;mutate(bad.world);
  expect(()=>load(b,bad)).toThrow();expect(read(b)).toEqual(before);}
 load(b,checkpoint);expect(read(b)).toEqual(read(a));expect(b.blue.cratesPickedUp).toBe(1);
 for(const row of checkpoint.world.generatedCrates!.crates){pick(a,row.objectId);pick(b,row.objectId);expect(read(a)).toEqual(read(b));}
 expect(a.blue.cratesPickedUp).toBe(5);expect(b.blue.cratesPickedUp).toBe(5);expect(a.blue.credits).toBe(2840);
 const legacy=save(a);delete legacy.world.generatedCrates;for(const p of legacy.world.players)delete p.cratesPickedUp;
 load(b,legacy);expect(read(a)).toEqual(read(b));
 }finally{a.dispose();b.dispose();}
},30000);
