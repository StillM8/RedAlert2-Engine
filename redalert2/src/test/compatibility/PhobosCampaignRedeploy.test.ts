import {Replay} from "@/network/gamestate/Replay";
import {test,expect} from "bun:test";
import {campaignRedeployBattle,type RedeployConfig} from "../helpers/PhobosCampaignRedeploy";
const matrix:[string,RedeployConfig,boolean][]=[
    ["map yes",{mapFlag:"yes"},true],
    ["map yes overrides rules no",{mapFlag:"yes",rulesFlag:"no"},true],
    ["map no overrides true launch and rules",{mapFlag:"no",legacy:true,rulesFlag:"yes"},false],
    ["rules fallback yes",{rulesFlag:"yes"},true],
    ["rules fallback no",{rulesFlag:"no",legacy:true},false],
    ["absent defaults false despite launch true",{legacy:true},false],
    ["absent defaults false",{},false],
    ["malformed map uses rules fallback",{mapFlag:"bad",rulesFlag:"yes"},true],
    ["malformed rules fallback defaults false",{rulesFlag:"bad",legacy:true},false],
    ["pinned Boolean parser recognizes prefix Y",{mapFlag:"yonder"},true],
    ["pinned Boolean parser recognizes prefix N",{mapFlag:"nonsense",rulesFlag:"yes",legacy:true},false],
    ["pinned Boolean parser does not recognize on",{mapFlag:"on",rulesFlag:"no"},false],
    ["pinned Boolean parser accepts rules T prefix",{rulesFlag:"Tvalue"},true],
    ["explicit empty map uses rules fallback",{mapFlag:"",rulesFlag:"yes"},true],
    ["stock map yes ignores tag",{stock:true,mapFlag:"yes"},false],
    ["stock map no preserves legacy true",{stock:true,mapFlag:"no",legacy:true},true],
    ["NPatch alone does not alter campaign option",{stock:true,npatch:true,rulesFlag:"yes"},false],
    ["combined selected profile",{npatch:true,mapFlag:"yes"},true],
    ["skirmish selected map flag does not change lobby false",{skirmish:true,mapFlag:"yes"},false],
    ["skirmish selected rules fallback ignored",{skirmish:true,rulesFlag:"yes"},false],
    ["skirmish selected map no keeps lobby true",{skirmish:true,mapFlag:"no",legacy:true},true],
    ["skirmish stock map no keeps lobby true",{skirmish:true,stock:true,mapFlag:"no",legacy:true},true],
];
for(const [name,cfg,enabled] of matrix)test("actual paid construction yard repack and redeploy: "+name,()=>{
    const b=campaignRedeployBattle(cfg);try{
        b.step(3);const start=b.read(),paid=b.buy();expect(start.campaign).toBe(!cfg.skirmish);expect(start.repacks).toBe(enabled);
        expect(start.wallet-paid.wallet).toBe(500);expect(paid.paid).toBe(500);
        const yard=b.setup();expect(yard.form).toBe("HUB");expect(yard.paid).toBe(500);expect(yard.health).toBe(500);expect(yard.cell).toEqual([20,18]);
        expect(yard.morphs.map(m=>[m.from,m.to])).toEqual([["PACKER","HUB"]]);expect(b.cursor().valid).toBe(enabled);
        const after=b.moveOut();expect(after.wallet).toBe(500);expect(after.paid).toBe(500);expect(after.health).toBe(500);
        if(enabled){
            expect(after.form).toBe("PACKER");expect(after.cell).toEqual([24,23]);expect(after.id).not.toBe(yard.id);
            const final=b.deployAgain();expect(final.form).toBe("HUB");expect(final.cell).toEqual([24,23]);expect(final.id).not.toBe(after.id);
            expect(final.paid).toBe(500);expect(final.health).toBe(500);expect(final.wallet).toBe(500);
            expect(final.morphs.map(m=>[m.from,m.to])).toEqual([["PACKER","HUB"],["HUB","PACKER"],["PACKER","HUB"]]);
        }else{
            expect(after.form).toBe("HUB");expect(after.cell).toEqual([20,18]);expect(after.id).toBe(yard.id);expect(after.morphs).toEqual(yard.morphs);
        }
    }finally{b.dispose();}
},30000);
test("repeated real paid damaged pack/move/redeploy retains health and ticket without creating another unit",()=>{
    const b=campaignRedeployBattle({mapFlag:"yes",damage:true});try{
        b.step(3);const paid=b.buy();expect(paid.wallet).toBe(500);expect(paid.health).toBe(500);
        const damaged=b.damage();expect(damaged.health).toBe(400);expect(damaged.paid).toBe(500);
        const initial=b.setup();expect(initial.health).toBe(400);
        for(const [x,y] of [[24,23],[21,25]]){
            expect(b.cursor(x,y).valid).toBe(true);const mobile=b.moveOut(x,y);expect(mobile.form).toBe("PACKER");
            expect(mobile.cell).toEqual([x,y]);expect(mobile.health).toBe(400);expect(mobile.paid).toBe(500);
            const yard=b.deployAgain();expect(yard.form).toBe("HUB");expect(yard.cell).toEqual([x,y]);expect(yard.health).toBe(400);expect(yard.paid).toBe(500);expect(yard.wallet).toBe(500);
        }
        expect(b.read().morphs.map(m=>[m.from,m.to])).toEqual([["PACKER","HUB"],["HUB","PACKER"],["PACKER","HUB"],["HUB","PACKER"],["PACKER","HUB"]]);
        expect(b.read().morphs.every(m=>m.health===400&&m.paid===500)).toBe(true);
    }finally{b.dispose();}
},30000);

for(const [cfg,enabled] of [[{mapFlag:"yes"},true],[{mapFlag:"no",legacy:true},false]] as [RedeployConfig,boolean][])test("settled-yard cold campaign restore derives same static option: "+JSON.stringify(cfg),()=>{
    const b=campaignRedeployBattle(cfg);let cold:typeof b|undefined;
    const project=({morphs,...s}:ReturnType<typeof b.read>)=>s;
    try{
        b.step(3);b.buy();const yard=b.setup();expect(yard.repacks).toBe(enabled);
        const r=new Replay();r.unserialize(b.snapshot());cold=campaignRedeployBattle(cfg,r);cold.step(yard.tick);
        expect(project(cold.read())).toEqual(project(yard));
        for(const x of [b,cold])x.orderMove();
        for(let n=0;n<260;n++){b.step();cold.step();expect(project(cold.read())).toEqual(project(b.read()));}
        expect(b.read().form).toBe(enabled?"PACKER":"HUB");expect(b.read().paid).toBe(500);
        if(enabled){
            for(const x of [b,cold])x.orderDeploy();
            for(let n=0;n<20;n++){b.step();cold.step();expect(project(cold.read())).toEqual(project(b.read()));}
            expect(b.read().form).toBe("HUB");expect(b.read().cell).toEqual([24,23]);
        }
    }finally{b.dispose();cold?.dispose();}
},30000);
