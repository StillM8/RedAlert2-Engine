import {test,expect} from "bun:test";
import {ObjectType} from "@/engine/type/ObjectType";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {Replay} from "@/network/gamestate/Replay";
import {buildLimitGroupBattle,type GroupConfig} from "../helpers/PhobosBuildLimitGroup";
const profiles=[{stock:false,npatch:false},{stock:true,npatch:false},{stock:false,npatch:true},{stock:true,npatch:true}];
for(const profile of profiles)test("ordinary paid cross-type aggregate "+JSON.stringify(profile),()=>{
    const b=buildLimitGroupBattle(profile),selected=!profile.stock&&!profile.npatch;try{
        b.step(5);b.buy("SCOUT");const scout=b.read();expect(scout.liveWeight).toBe(1);expect(scout.wallet).toBe(2900);expect(scout.budget.TRUCK).toBe(selected?1:null);
        b.buy("TRUCK");const capped=b.read();expect(capped.liveWeight).toBe(3);expect(capped.wallet).toBe(2750);expect(capped.available.SCOUT).toBe(!selected);expect(capped.available.TRUCK).toBe(!selected);expect(capped.available.OTHER).toBe(true);
        if(selected){b.orderBuy("SCOUT",1);b.orderNext("TRUCK",2);b.step(20);expect(b.read().queue).toBe("Idle");expect(b.read().wallet).toBe(2750);expect(b.read().units).toEqual(capped.units);expect(b.read().budget.SCOUT).toBe(0);b.buy("OTHER");expect(b.read().wallet).toBe(2675);}
        else{b.buy("SCOUT");expect(b.read().liveWeight).toBe(4);expect(b.read().wallet).toBe(2650);}
    }finally{b.dispose();}
},20000);
test("list member without its own authored group remains unconstrained; contributes its factor",()=>{
    const b=buildLimitGroupBattle({asymmetric:true,cap:2});try{
        b.step(5);b.buy("TRUCK");let s=b.read();expect(s.liveWeight).toBe(2);expect(s.available.SCOUT).toBe(false);expect(s.available.TRUCK).toBe(true);expect(s.budget.TRUCK).toBeNull();
        b.orderBuy("SCOUT",2);b.step(20);expect(b.read().wallet).toBe(2850);expect(b.read().queue).toBe("Idle");b.buy("TRUCK");s=b.read();expect(s.liveWeight).toBe(4);expect(s.wallet).toBe(2700);expect(s.available.TRUCK).toBe(true);expect(s.available.SCOUT).toBe(false);
    }finally{b.dispose();}
},20000);
test("group weighted threshold requires the incoming factor to fit exactly; independent ordinary own limit",()=>{
    const b=buildLimitGroupBattle({cap:2,ordinaryLimit:1});try{
        b.step(5);b.buy("SCOUT");let s=b.read();expect(s.budget.SCOUT).toBe(1);expect(s.budget.TRUCK).toBe(0);expect(s.available.SCOUT).toBe(false);expect(s.available.TRUCK).toBe(false);
        b.orderBuy("TRUCK",1);b.orderNext("SCOUT",1);b.step(20);s=b.read();expect(s.queue).toBe("Idle");expect(s.wallet).toBe(2900);expect(s.liveWeight).toBe(1);
    }finally{b.dispose();}
},15000);
for(const stock of [false,true])test("actual Add/AddNext weighted admission clamps queue exactly once "+stock,()=>{
    const b=buildLimitGroupBattle({stock,cap:4});try{
        b.step(5);b.orderBuy("TRUCK",1);b.step(10);const inProgress=b.read();expect(inProgress.items[0].paid).toBe(27);expect(inProgress.wallet).toBe(2973);
        b.orderNext("SCOUT",9);b.step(1);const queued=b.read();expect(queued.items.map(q=>[q.name,q.quantity])).toEqual([["TRUCK",1],["SCOUT",stock?6:2]]);
        expect(queued.queuedWeight).toBe(stock?8:4);expect(queued.items[0].paid).toBe(30);expect(queued.budget.SCOUT).toBe(stock?null:0);
        b.orderBuy("SCOUT",2);b.step(1);expect(b.read().items[1].quantity).toBe(stock?6:2);
        const t=b.awaitNew("TRUCK",[]);b.park(t);b.wait(()=>b.owned("SCOUT").length===(stock?6:2)&&b.queue.currentSize===0&&!b.factory.factoryTrait.deliveringUnit,2000);
        const final=b.read();expect(final.liveWeight).toBe(stock?8:4);expect(final.wallet).toBe(stock?2250:2650);expect(final.queue).toBe("Idle");expect(final.units.every(u=>u.paid===(u.name==="TRUCK"?150:100))).toBe(true);
    }finally{b.dispose();}
},25000);
for(const queueMatch of ["no","yes"])test("single aggregate inside group counts queued tickets with explicit queue-match "+queueMatch,()=>{
    const b=buildLimitGroupBattle({cap:3,queueMatch});try{
        b.step(5);b.orderBuy("TRUCK",1);b.step(10);b.orderBuy("SCOUT",3);b.step(1);const s=b.read();expect(s.items.map(q=>[q.name,q.quantity])).toEqual([["TRUCK",1],["SCOUT",1]]);expect(s.queuedWeight).toBe(3);expect(s.budget.SCOUT).toBe(0);
    }finally{b.dispose();}
});
test("capture trims only excess unmaterialized tail and preserves paid front",()=>{
    const b=buildLimitGroupBattle({cap:3,enemyTruck:true});try{
        b.step(5);b.orderBuy("SCOUT",1);b.orderBuy("TRUCK",1);b.step(20);const before=b.read();expect(before.items.map(q=>[q.name,q.quantity,q.paid])).toEqual([["SCOUT",1,37],["TRUCK",1,0]]);
        const captured=b.capture();expect(captured.liveWeight).toBe(2);expect(captured.items.map(q=>[q.name,q.quantity,q.paid])).toEqual([["SCOUT",1,38],["TRUCK",1,0]]);
        b.step();const trimmed=b.read();expect(trimmed.items.map(q=>[q.name,q.quantity,q.paid])).toEqual([["SCOUT",1,40]]);expect(trimmed.wallet).toBe(2960);
        const unit=b.awaitNew("SCOUT",[]);b.park(unit);const settled=b.read();expect(settled.liveWeight).toBe(3);expect(settled.wallet).toBe(2900);expect(settled.queue).toBe("Idle");expect(settled.units.filter(u=>u.name==="TRUCK").length).toBe(1);
    }finally{b.dispose();}
},15000);
test("capture trims a tail within one multi-quantity paid item without refunding its surviving front",()=>{
    const b=buildLimitGroupBattle({cap:4,enemyTruck:true});try{
        b.step(5);b.orderBuy("SCOUT",3);b.step(20);const before=b.read();expect(before.items[0].paid).toBe(37);expect(before.items[0].quantity).toBe(3);
        const captured=b.capture();expect(captured.items[0].quantity).toBe(3);expect(captured.items[0].paid).toBe(38);
        b.step();const trimmed=b.read();expect(trimmed.items[0].quantity).toBe(2);expect(trimmed.items[0].paid).toBe(40);expect(trimmed.wallet).toBe(2960);
        b.wait(()=>b.owned("SCOUT").length===2&&b.queue.currentSize===0&&!b.factory.factoryTrait.deliveringUnit,1000);
        expect(b.read().liveWeight).toBe(4);expect(b.read().wallet).toBe(2800);
    }finally{b.dispose();}
},15000);
for(const stock of [false,true])test("real capture with partly paid ticket and exact refund/reopened capacity "+stock,()=>{
    const b=buildLimitGroupBattle({stock,cap:2,enemyTruck:true});try{
        b.step(5);b.orderBuy("SCOUT",1);b.step(19);const committed=b.read();expect(committed.items[0].paid).toBe(35);expect(committed.wallet).toBe(2965);
        const captured=b.capture();expect(captured.liveWeight).toBe(2);expect(captured.enemy).toEqual([]);expect(captured.available.SCOUT).toBe(stock);
        expect(captured.items[0].paid).toBe(37);expect(captured.wallet).toBe(2963);
        if(stock){const unit=b.awaitNew("SCOUT",[]);b.park(unit);expect(b.read().wallet).toBe(2900);}
        else{b.step();const canceled=b.read();expect(canceled.queue).toBe("Idle");expect(canceled.items).toEqual([]);expect(canceled.wallet).toBe(3000);expect(canceled.units.find(o=>o.name==="SCOUT")).toBeUndefined();b.orderBuy("SCOUT",1);b.step(20);expect(b.read().wallet).toBe(3000);expect(b.read().queue).toBe("Idle");}
        const destroyed=b.destroyCaptured();expect(destroyed.liveWeight).toBe(stock?1:0);expect(destroyed.available.SCOUT).toBe(true);
        if(!stock){b.buy("SCOUT");expect(b.read().wallet).toBe(2900);expect(b.read().units.find(o=>o.name==="SCOUT")?.paid).toBe(100);}
    }finally{b.dispose();}
},15000);
for(const stock of [false,true])test("fully paid Ready group ticket behind real blocked delivery "+stock,()=>{
    const b=buildLimitGroupBattle({stock,cap:2,enemyTruck:true,blockedExit:true});try{
        b.step(5);b.orderBuy("OTHER",1);b.orderBuy("SCOUT",1);b.wait(()=>b.read().queue==="Ready"&&b.read().items[0]?.name==="SCOUT"&&b.read().delivery.id!==null,500);
        const ready=b.read(),id=ready.delivery.id;expect(ready.items[0].paid).toBe(100);expect(ready.wallet).toBe(2825);expect(ready.units.find(u=>u.name==="OTHER")?.paid).toBe(75);
        const captured=b.capture();expect(captured.liveWeight).toBe(2);expect(captured.delivery.id).toBe(id);expect(captured.units.find(o=>o.id===id)?.paid).toBe(75);
        expect(captured.queue).toBe("Ready");expect(captured.wallet).toBe(2825);expect(captured.items[0].paid).toBe(100);
        b.step();const rechecked=b.read();expect(rechecked.queue).toBe(stock?"Ready":"Idle");expect(rechecked.wallet).toBe(stock?2825:2925);
        if(stock)expect(rechecked.items[0].paid).toBe(100);else expect(rechecked.items).toEqual([]);
        b.step(30);expect(b.read().wallet).toBe(stock?2825:2925);b.openExit();
        b.wait(()=>stock?b.owned("SCOUT").length===1:!b.factory.factoryTrait.deliveringUnit,1000);
        const final=b.read();expect(final.liveWeight).toBe(stock?3:2);expect(final.wallet).toBe(stock?2825:2925);expect(final.units.find(o=>o.id===id)?.paid).toBe(75);expect(final.units.find(o=>o.name==="SCOUT")?.paid).toBe(stock?100:undefined);
    }finally{b.dispose();}
},20000);
test("already materialized paid vehicle in factory exit never rewound or refunded by later capture",()=>{
    const b=buildLimitGroupBattle({cap:2,enemyTruck:true,blockedExit:true});try{
        b.step(5);b.orderBuy("SCOUT",1);b.wait(()=>b.read().delivery.id!==null&&b.read().queue==="Idle",500);const materialized=b.read(),id=materialized.delivery.id;
        expect(materialized.wallet).toBe(2900);expect(materialized.units.find(u=>u.id===id)?.paid).toBe(100);
        const captured=b.capture();expect(captured.liveWeight).toBe(3);expect(captured.wallet).toBe(2900);expect(captured.delivery.id).toBe(id);expect(captured.units.find(u=>u.id===id)?.hp).toBe(300);
        b.openExit();b.wait(()=>!b.factory.factoryTrait.deliveringUnit,1000);const settled=b.read();expect(settled.liveWeight).toBe(3);expect(settled.wallet).toBe(2900);expect(settled.units.find(u=>u.id===id)?.paid).toBe(100);
        b.orderBuy("SCOUT",3);b.step(10);expect(b.read().queue).toBe("Idle");
    }finally{b.dispose();}
},20000);
for(const [label,config] of [
    ["vector",{groupNums:"1,1"}],["any-match",{anyMatch:"yes"}],["outside self",{groupTypes:"TRUCK",asymmetric:true}],
    ["unknown",{groupTypes:"SCOUT,NOTREGISTERED"}],["duplicate",{groupTypes:"SCOUT,scout"}],["extra providers",{groupExtra:"BuildLimitGroup.ExtraLimit.Types=DEPOT\nBuildLimitGroup.ExtraLimit.Nums=1"}],
    ["invalid factor",{factorText:"0"}],["invalid cap",{groupNums:"-1"}],["routed",{routed:true}],
] as [string,GroupConfig][])test("unqualified "+label+" retains the ordinary path",()=>{
    const b=buildLimitGroupBattle({cap:1,...config});try{b.step(5);expect(b.read().budget.SCOUT).toBeNull();b.buy("SCOUT");expect(b.read().available.SCOUT).toBe(true);b.buy("SCOUT");expect(b.read().wallet).toBe(2800);expect(b.owned("SCOUT").length).toBe(2);}finally{b.dispose();}
},15000);
test("settled ordinary group checkpoint restores owned count and blocks newly queued over-cap products",()=>{
    const cfg={cap:3};const hot=buildLimitGroupBattle(cfg);let cold:ReturnType<typeof buildLimitGroupBattle>|undefined;
    try{
        hot.step(5);hot.buy("SCOUT");hot.buy("TRUCK");hot.step(20);expect(hot.read().queue).toBe("Idle");const saved=new Replay();saved.unserialize(hot.snap());cold=buildLimitGroupBattle(cfg,saved);cold.step(saved.finishedTick);expect(cold.state()).toEqual(hot.state());
        hot.orderNext("SCOUT",3);cold.orderNext("SCOUT",3);hot.orderBuy("OTHER",1);cold.orderBuy("OTHER",1);
        for(let t=0;t<150;t++){hot.step();cold.step();expect(cold.game.getHash()).toBe(hot.game.getHash());}expect(cold.state()).toEqual(hot.state());expect(cold.read().wallet).toBe(2675);expect(cold.read().liveWeight).toBe(3);
    }finally{cold?.dispose();hot.dispose();}
},20000);

test("ordinary Wheel vehicle group resolves canonical case-insensitive member IDs and default factor",()=>{
    const b=buildLimitGroupBattle({wheel:true,groupTypes:"scout,truck",factorText:"",cap:3});try{
        b.step(5);b.buy("SCOUT");expect(b.read().budget.TRUCK).toBe(1);b.buy("TRUCK");expect(b.read().liveWeight).toBe(3);expect(b.read().wallet).toBe(2750);expect(b.read().available.SCOUT).toBe(false);
    }finally{b.dispose();}
},15000);
test("original late capture transition refunds exactly the actual38 already paid, not the earlier37",()=>{
    const b=buildLimitGroupBattle({cap:2,enemyTruck:true});try{
        b.step(5);b.orderBuy("SCOUT",1);b.step(20);expect(b.read().items[0].paid).toBe(37);
        const capture=b.capture();expect(capture.items[0].paid).toBe(38);expect(capture.wallet).toBe(2962);
        b.step();expect(b.read().queue).toBe("Idle");expect(b.read().wallet).toBe(3000);
        b.step(100);expect(b.read().wallet).toBe(3000);expect(b.owned("SCOUT").length).toBe(0);
    }finally{b.dispose();}
});
test("paused partly paid group is canceled at the safe boundary without debit or refund duplication",()=>{
    const b=buildLimitGroupBattle({cap:2,enemyTruck:true});try{
        b.step(5);b.orderBuy("SCOUT",1);b.step(20);b.actions.pauseProduction(QueueType.Vehicles);b.step();expect(b.read().queue).toBe("OnHold");expect(b.read().items[0].paid).toBe(37);
        const captured=b.capture();expect(captured.items[0].paid).toBe(37);expect(captured.wallet).toBe(2963);
        b.step();expect(b.read().queue).toBe("Idle");expect(b.read().wallet).toBe(3000);b.actions.resumeProduction(QueueType.Vehicles);b.step(50);expect(b.read().wallet).toBe(3000);
    }finally{b.dispose();}
},10000);
test("ordinary cancellation removes tail without refunding front, then returns exact front payment",()=>{
    const b=buildLimitGroupBattle({cap:3});try{
        b.step(5);b.orderBuy("SCOUT",2);b.step(20);expect(b.read().items[0].paid).toBe(37);
        b.actions.unqueueFromProduction(QueueType.Vehicles,ObjectType.Vehicle,"SCOUT",1);b.step();expect(b.read().items[0].quantity).toBe(1);expect(b.read().items[0].paid).toBe(38);expect(b.read().wallet).toBe(2962);
        b.actions.unqueueFromProduction(QueueType.Vehicles,ObjectType.Vehicle,"SCOUT",1);b.step();expect(b.read().queue).toBe("Idle");expect(b.read().wallet).toBe(3000);expect(b.read().budget.SCOUT).toBe(3);
    }finally{b.dispose();}
});
test("explicit mixed profile retains existing paid capture race and does not infer native precedence",()=>{
    const b=buildLimitGroupBattle({npatch:true,cap:2,enemyTruck:true});try{
        b.step(5);b.orderBuy("SCOUT",1);b.step(20);const captured=b.capture();expect(captured.budget.SCOUT).toBeNull();expect(captured.available.SCOUT).toBe(true);expect(captured.items[0].paid).toBe(38);b.step();expect(b.read().items[0].paid).toBe(40);
        const arrived=b.awaitNew("SCOUT",[]);b.park(arrived);expect(b.read().liveWeight).toBe(3);expect(b.read().wallet).toBe(2900);
    }finally{b.dispose();}
},15000);

for(const ordinaryLimit of [1,-1])test("signed ordinary own limit remains conjunctive after actual destruction "+ordinaryLimit,()=>{
    const b=buildLimitGroupBattle({cap:3,ordinaryLimit});try{
        b.step(5);b.buy("SCOUT");expect(b.read().available.SCOUT).toBe(false);expect(b.read().budget.SCOUT).toBe(2);
        const destroyed=b.destroyFirstScout();expect(destroyed.liveWeight).toBe(0);expect(destroyed.wallet).toBe(2900);expect(destroyed.budget.SCOUT).toBe(3);expect(destroyed.available.SCOUT).toBe(ordinaryLimit>0);
        if(ordinaryLimit>0){b.buy("SCOUT");expect(b.read().wallet).toBe(2800);}
        else{b.orderNext("SCOUT",3);b.step(20);expect(b.read().wallet).toBe(2900);expect(b.read().queue).toBe("Idle");}
    }finally{b.dispose();}
},15000);
