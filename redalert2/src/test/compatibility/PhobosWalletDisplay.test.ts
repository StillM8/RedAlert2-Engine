import {expect,test} from "bun:test";
import {walletCampaign} from "@/test/helpers/PhobosImpactWallet";
import {areaWalletBattle} from "@/test/helpers/PhobosAreaWallet";
import {EventType} from "@/game/event/EventType";

const display="TransactMoney.Display=yes";
for(const [name,ini,edition,amount,count,credits,cell] of [
    ["impact position",display,"0.4.0.2","25",1,125,22],
    ["current firer position",display+"\nTransactMoney.Display.AtFirer=yes","0.4.0.2","-15",1,85,19],
    ["stock ignores tags",display,"none","25",0,100,0],
    ["default off","","0.4.0.2","25",0,125,0],
    ["zero has no label",display,"0.4.0.2","0",0,100,0],
    ["denied order",display,"0.4.0.2","-101",0,100,0],
] as const) test("actual order credit label: "+name,()=>{
    const b=walletCampaign({amount,edition,displayIni:ini,spread:true});
    const events:any[]=[];b.game.events.subscribe(EventType.PhobosImpactCreditDisplay,e=>events.push(e));
    try{b.fire();b.step(25);expect(b.read().credits).toBe(credits);expect(events.length).toBe(count);
        if(count){expect(events[0].amount).toBe(Number(amount));expect(events[0].house).toBe(b.local);expect(events[0].cellX).toBe(cell);expect(events[0].cellY).toBe(22);}}
    finally{b.dispose();}
});
test("generic area activation without a firing unit falls back to its impact position",()=>{
    const b=areaWalletBattle(13,-3,"0.4.0.2",display+"\nTransactMoney.Display.AtFirer=yes");
    const events:any[]=[];b.game.events.subscribe(EventType.PhobosImpactCreditDisplay,e=>events.push(e));
    try{b.step(3);b.activate();b.step(5);expect(b.read().credits).toBe(110);expect(events.length).toBe(1);
        expect([events[0].cellX,events[0].cellY]).toEqual([22,22]);}finally{b.dispose();}
});
import {readCreditDisplay,allowsCreditViewer,creditCurrency} from "@/extensions/phobos/ImpactCreditDisplay";
import {IniFile} from "@/data/IniFile";
import {Strings} from "@/data/Strings";
import {PhobosCreditDisplayHandler} from "@/engine/renderable/fx/handler/PhobosCreditDisplayHandler";
import * as THREE from "three";
test("viewer masks: aliases, combinations, defaults and unknown token rejection",()=>{
    const owner={},ally={},enemy={};const allied=(a:object,b:object)=>a===owner&&b===ally;
    for(const [token,want] of [["self","100"],["owner","100"],["ally","010"],["allies","010"],["team","110"],["ENEMY","001"],
        ["others","011"],["enemies, owner","101"],["all","111"],["none","000"],["self,unknown","111"],["","111"]]){
        const ini=new IniFile("[WH]\nTransactMoney.Display=yes\nTransactMoney.Display.Houses="+token);
        const settings=readCreditDisplay(ini.getSection("WH")!)!;
        expect([owner,ally,enemy].map(v=>+allowsCreditViewer(settings.houses,owner,v,allied)).join("")).toBe(want);
    }
});
test("localized cost label, signed pixel offsets and malformed-offset control",()=>{
    const strings=new Strings({"TXT:Currency":"Ore"});
    expect(creditCurrency(undefined,strings)).toBe("$");expect(creditCurrency("MISSING",strings)).toBe("$");
    expect(creditCurrency(" txt:currency ",strings)).toBe("Ore");
    for(const [value,x,y] of [["-6, +13",-6,13],["1,2,3",0,0],["2,nan",0,0]] as const){
        const ini=new IniFile("[WH]\nTransactMoney.Display=yes\nTransactMoney.Display.Offset="+value);
        const d=readCreditDisplay(ini.getSection("WH")!)!;expect([d.dx,d.dy]).toEqual([x,y]);
    }
});
test("viewer visibility follows actual house and evaluated cell; no influence on the wallet",()=>{
    for(const [mask,viewer,covered,expected] of [["others","owner",false,0],["owner","owner",false,1],["enemies","enemy",false,1],
        ["team","enemy",false,0],["all","enemy",true,0],["all","missing",false,0]] as const){
        const b=walletCampaign({amount:"25",displayIni:display+"\nTransactMoney.Display.Houses="+mask});
        const v=viewer==="owner"?b.local:viewer==="enemy"?b.depot.owner:undefined;
        const observed:any[]=[];
        const stop=b.game.events.subscribe(EventType.PhobosImpactCreditDisplay,()=>{
            if(v){const sh=b.game.mapShroudTrait.getPlayerShroud(v);if(covered)sh.reset();else sh.revealAll();}
        });
        const handler=new PhobosCreditDisplayHandler(b.game as any,v,{addEffect(e){observed.push(e);}},
            {camera:new THREE.OrthographicCamera(),viewport:{width:10,height:10,x:0,y:0}},"$");
        try{handler.init();b.fire();b.step(25);expect(b.read().credits).toBe(125);expect(observed.length).toBe(expected);}
        finally{handler.dispose();stop();b.dispose();}
    }
});
for(const destroy of [false,true])test("airborne label after selecting the "+(destroy?"removed":"captured")+" source",()=>{
    const b=walletCampaign({amount:"55",delayed:true,capture:!destroy,destroySourceOnSelect:destroy,displayIni:display+"\nTransactMoney.Display.Houses=owner\nTransactMoney.Display.AtFirer=yes"});
    const events:any[]=[];b.game.events.subscribe(EventType.PhobosImpactCreditDisplay,e=>events.push(e));
    try {
        b.fire();b.step();expect(b.read().shots).toBe(1);expect(events.length).toBe(0);
        b.selectShooter();b.step();expect(b.read().shots).toBe(1);
        if(destroy)expect(b.shooter.isDestroyed).toBe(true);else expect(b.shooter.owner).toBe(b.depot.owner);
        b.step(90);expect(events.length).toBe(1);
        expect(events[0].house).toBe(destroy?b.local:b.depot.owner);
        expect(events[0].cellX).toBe(destroy?22:19);
        expect([b.local.credits,b.depot.owner.credits]).toEqual(destroy?[155,0]:[100,55]);
    }finally{b.dispose();}
});
test("presentation cannot change deterministic game state across flight, payment or label expiry",()=>{
    const p=walletCampaign({amount:"-25",delayed:true,displayIni:display});
    const q=walletCampaign({amount:"-25",delayed:true});
    try {
        const observed:number[]=[];
        p.game.events.subscribe(EventType.PhobosImpactCreditDisplay,e=>observed.push(e.frame));
        p.fire();q.fire();
        for(let tick=0;tick<135;tick++){p.step();q.step();expect(p.read()).toEqual(q.read());}
        expect(observed.length).toBe(1);
        expect(p.read().credits).toBe(75);
    } finally {p.dispose();q.dispose();}
});
