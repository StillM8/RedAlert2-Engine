import {expect,test} from "bun:test";
import {visionBattle} from "@/test/helpers/PhobosImpactVision";
import {EventType} from "@/game/event/EventType";
for(const [name,cfg,expected] of [
    ["reveal owner",{spy:true},[false,false,false,false]],
    ["reshroud enemy humans",{gap:true},[false,true,false,false]],
    ["both",{spy:true,gap:true,credit:true},[false,true,false,false]],
    ["no settings",{},[false,false,false,false]],
    ["stock ignores tags",{spy:true,gap:true,stock:true},[true,false,false,false]],
    ["direct area strike",{area:true,spy:true,gap:true},[false,true,false,false]],
] as const)test("actual vision-changing order: "+name,()=>{
    const b=visionBattle(cfg);const changes={cover:0,clear:0};
    b.game.mapShroudTrait.getPlayerShroud(b.amber).onChange.subscribe((e:any)=>{if(e.type==="cover")changes.cover++;});
    b.game.mapShroudTrait.getPlayerShroud(b.blue).onChange.subscribe((e:any)=>{if(e.type==="clear")changes.clear++;});
    try{
        const before=b.read();expect(before.far).toEqual(("spy" in cfg&&cfg.spy)?[true,false,false,false]:[false,false,false,false]);
        expect(b.game.alliances.areAllied(b.blue,b.azure)).toBe(true);expect(b.ai.isAi).toBe(true);expect(b.spectator.isObserver).toBe(true);
        b.fire();b.step(30);const after=b.read();expect(after.far).toEqual(expected);expect(after.currentSight[1]).toBe(false);expect(after.hp).toBeLessThan(3000);
        expect(changes).toEqual({cover:("gap" in cfg&&cfg.gap&&!("stock" in cfg))?1:0,
            clear:("spy" in cfg&&cfg.spy&&!("stock" in cfg))?1:0});
    }finally{b.dispose();}
});

import {Replay} from "@/network/gamestate/Replay";
test("revealing owner does not give distant unexplored terrain to allied house",()=>{
    const b=visionBattle({spy:true,allyUnknown:true});
    try {expect(b.read().far).toEqual([true,false,true,false]);b.fire();b.step(30);
        expect(b.read().far).toEqual([false,false,true,false]);}
    finally{b.dispose();}
});
test("actual destroyed/resigned human becomes observer; must not be reshrouded",()=>{
    const b=visionBattle({gap:true,dead:true});
    try{b.resignOther();b.step(72);expect(b.defeated.defeated).toBe(true);expect(b.defeated.isObserver).toBe(true);
        const s=b.game.mapShroudTrait.getPlayerShroud(b.defeated);
        expect(s.isShrouded(b.remote)).toBe(false);b.fire();b.step(30);
        expect(b.read().far).toEqual([false,true,false,false]);expect(s.isShrouded(b.remote)).toBe(false);}
    finally{b.dispose();}
});
test("independent area detonation into unseen terrain changes shroud before emitting the credit label",()=>{
    const b=visionBattle({gap:true,spy:true,credit:true,area:true,farArea:true,allyUnknown:true});
    const events:any[]=[];b.game.events.subscribe(EventType.PhobosImpactCreditDisplay,e=>{
        events.push({owner:e.house===b.blue,loc:[e.cellX,e.cellY],seen:b.read().far});
    });
    try{expect(b.read().far).toEqual([true,false,true,false]);b.step(3);b.fire();b.step(8);
        expect(b.read().credits).toBe(1012);
        expect(events).toEqual([{owner:true,loc:[33,30],seen:[false,true,true,false]}]);
        expect(b.read().far).toEqual([false,true,true,false]);
    }finally{b.dispose();}
});
test("strict in-flight checkpoint and continuation preserves per-house map knowledge and one transaction",()=>{
    const cfg={spy:true,gap:true,delay:true,credit:true,allyUnknown:true},b=visionBattle(cfg);let cold:ReturnType<typeof visionBattle>|undefined;
    try{
        b.step(3);b.fire();b.step();
        const first=b.read();expect(first.shots).toBe(1);expect(first.far).toEqual([true,false,true,false]);expect(first.credits).toBe(1000);
        const r=new Replay();r.unserialize(b.snapshot());cold=visionBattle(cfg,r);cold.step(first.tick);
        expect(cold.read()).toEqual(first);
        for(let i=0;i<45;i++){b.step();cold.step();expect(cold.read()).toEqual(b.read());}
        expect(b.read().far).toEqual([false,true,true,false]);expect(b.read().credits).toBe(1012);
    }finally{b.dispose();cold?.dispose();}
},30000);
import {walletCampaign} from "@/test/helpers/PhobosImpactWallet";
for(const destroy of [false,true])test("flight source "+(destroy?"removed":"captured")+": reveal follows actual impact owner",()=>{
    const b=walletCampaign({amount:"12",delayed:true,capture:!destroy,destroySourceOnSelect:destroy,
        displayIni:"SpySat=yes\nTransactMoney.Display=yes"});
    const a=b.local,e=b.depot.owner,remote=b.game.map.tiles.getByMapCoords(33,30)!;
    const seen=()=>[a,e].map(p=>b.game.mapShroudTrait.getPlayerShroud(p).isShrouded(remote));
    try {expect(seen()).toEqual([true,true]);b.fire();b.step();
        expect(b.read().shots).toBe(1);b.selectShooter();b.step();
        expect(seen()).toEqual([true,true]);expect(b.read().shots).toBe(1);b.step(60);
        expect(seen()).toEqual(destroy?[false,true]:[true,false]);}
    finally{b.dispose();}
});
