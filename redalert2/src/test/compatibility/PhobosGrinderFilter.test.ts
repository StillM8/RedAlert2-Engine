import {test,expect} from "bun:test";
import {grinderFilterBattle,type GrinderConfig} from "../helpers/PhobosGrinderFilter";

const matrix:[string,GrinderConfig,boolean][]=[
    ["ordinary selected infantry",{},true],["allow matches",{allow:"SCOUT"},true],["allow excludes infantry",{allow:"TRACK"},false],
    ["deny wins",{allow:"SCOUT",deny:"SCOUT"},false],["owner denied",{owner:"no"},false],["owner denied with matched allow",{owner:"false",allow:"SCOUT"},false],
    ["stock ignores all tags",{stock:true,allow:"TRACK",deny:"SCOUT",owner:"no"},true],["NPatch alone unchanged",{stock:true,npatch:true,deny:"SCOUT"},true],
    ["combined profile denies",{npatch:true,allow:"TRACK"},false],["malformed boolean fallback",{owner:"maybe"},true],
    ["names normalized",{allow:" scout ,SCOUT"},true],["unknown name list is empty",{allow:"UNKNOWN"},true],
    ["non-victim type list resolves empty",{allow:"RECYCLER"},true],["known + unknown deny",{deny:"SCOUT,UNKNOWN"},false],
    ["selected vehicle",{type:"TRACK"},true],["vehicle deny",{type:"TRACK",deny:"TRACK"},false],["vehicle allow",{type:"TRACK",allow:"TRACK"},true],
    ["vehicle allow mismatch",{type:"TRACK",allow:"SCOUT"},false],["reverse allowed",{reverse:true,allow:"SCOUT"},true],
    ["reverse denied",{reverse:true,deny:"SCOUT"},false],["vehicle reverse allowed",{type:"TRACK",reverse:true,allow:"TRACK"},true],
    ["enemy grinder unchanged",{enemy:true},false],
];
for(const [name,cfg,accepted] of matrix)test("actual paid grinder eligibility and wallet: "+name,()=>{
    const b=grinderFilterBattle(cfg);try{
        b.step(3);const initial=b.read();b.buy();const bought=b.read();expect(bought.paid).toBe(cfg.type==="TRACK"?240:200);
        expect(initial.credits-bought.credits).toBe(bought.paid!);expect(bought.plan).toBe(false);
        const cursor=b.cursor();expect(cursor.valid).toBe(!cfg.enemy);
        if(!cfg.enemy){expect(cursor.allowed).toBe(accepted);expect(cursor.pointer).toBe(accepted?"Occupy":"NoOccupy");}
        b.enter();const end=b.finish();expect(end.targetPresent).toBe(true);expect(end.present).toBe(!accepted);
        expect(end.credits).toBe(bought.credits+(accepted?bought.paid!/2:0));
        expect(end.events.sold).toEqual(accepted?[bought.id]:[]);expect(end.events.recycle).toEqual(accepted?[bought.id]:[]);
        expect(end.events.entry).toEqual(accepted?[bought.id]:[]);expect(end.plan).toBe(accepted&&!!cfg.reverse);
        expect(end.events.plans).toEqual(accepted&&cfg.reverse?["type","anything"]:[]);
    }finally{b.dispose();}
},30000);
for(const [cfg,allowed] of [[{allow:"SCOUT",reverse:true},true],[{deny:"SCOUT",reverse:true},false],[{type:"TRACK",allow:"SCOUT",reverse:true},false],[{owner:"no",reverse:true},false],[{stock:true,deny:"SCOUT",reverse:true},true]] as [GrinderConfig,boolean][])test("contact task independently rechecks actual ordinary unit: "+JSON.stringify(cfg),()=>{
    const b=grinderFilterBattle(cfg);try{
        b.step(3);b.buy();const bought=b.read();expect(b.enterStale()).toBe(allowed);const end=b.finish();
        expect(end.moved).toBe(true);expect(end.present).toBe(!allowed);expect(end.events.entry).toEqual(allowed?[bought.id]:[]);
        expect(end.credits).toBe(bought.credits+(allowed?bought.paid!/2:0));expect(end.events.sold).toEqual(allowed?[bought.id]:[]);
        expect(end.plan).toBe(allowed);expect(end.events.plans).toEqual(allowed?["type","anything"]:[]);
        if(!allowed){expect(end.sawInside).toBe(true);expect(end.inside).toBe(false);}
    }finally{b.dispose();}
},30000);
for(const mode of ["transferDuringApproach","transferOnEntry"] as const)test("owner changes during ordinary paid entry: "+mode,()=>{
    const b=grinderFilterBattle({allow:"SCOUT",reverse:true,[mode]:true});try{
        b.step(3);b.buy();const bought=b.read();expect(bought.owner).toBe("Lead");expect(b.cursor().allowed).toBe(true);
        b.enter();const end=b.finish();expect(end.moved).toBe(true);expect(end.owner).toBe("Guard");expect(end.present).toBe(true);expect(end.credits).toBe(bought.credits);
        expect(end.events.sold).toEqual([]);expect(end.events.recycle).toEqual([]);expect(end.plan).toBe(false);expect(end.events.plans).toEqual([]);
        expect(end.events.owner).toHaveLength(1);expect(end.events.owner[0].house).toBe("Guard");expect(end.events.entry).toEqual(mode==="transferOnEntry"?[bought.id]:[]);
        expect(end.inside).toBe(false);
    }finally{b.dispose();}
},30000);
