import {test,expect} from "bun:test";
import {runOrePurifier} from "../helpers/YrOrdinaryOrePurifierActions";
import {orePurifierScenario} from "../helpers/YrOrdinaryOrePurifierScenario";
import {EngineType} from "@/engine/EngineType";
import {Replay} from "@/network/gamestate/Replay";
const clone=(x:any)=>JSON.parse(JSON.stringify(x));
const variants=[
    ["paid-power-restore",{restorePower:true},[125,125]],
    ["ordinary-full-power",{supply:100},[125,125]],
    ["none",{purifier:false},[100,100]],
    ["unpowered",{unpowered:true},[125,125]],
    ["legacy",{profile:null},[100,100]],
    ["RA2",{profile:{id:"ra2",engine:EngineType.RedAlert2,activeEngine:EngineType.RedAlert2}},[100,100]],
    ["alternate",{profile:{id:"yr",engine:EngineType.YurisRevenge,activeEngine:EngineType.YurisRevenge,activeMod:"authored-held"}},[100,100]],
    ["gems",{mode:"gem"},[200,200]],
    ["partial",{mode:"partial"},[25]],
    ["custom bonus",{bonus:"0.2"},[100,100]],
    ["custom country",{income:"1.5"},[100,100]],
    ["special needsEngineer",{special:true},[100,100]],
    ["multiple",{lifecycle:"multiple"},[100,100]],
    ["not opened then ready",{lifecycle:"late"},[100,125]],
    ["captured out",{lifecycle:"capture"},[125,100]],
    ["destroyed",{lifecycle:"destroy"},[125,100]],
    ["captured in",{lifecycle:"capture-in"},[100,125]],
    ["teleporter",{mode:"chrono"},[100,100]],
] as const;
for(const [label,opts,amounts] of variants)test("ordinary actual ore payout "+label,()=>{
    const r=runOrePurifier(opts as any),p=r.events.filter(e=>e.kind==="payout");
    expect(p.map(e=>e.amount)).toEqual([...amounts]);
    expect(r.births).toHaveLength(1);expect(r.births[0].value).toBe(125);expect(r.births[0].paid).toBe(true);
    for(const e of p){
        expect(e.lease).toEqual([true,true]);expect(e.harvest).toBe(8);expect(e.miner).toBe(r.births[0].id);
    }
    if(label==="paid-power-restore"){
        expect(p.map(e=>[e.tick,e.cargo,e.gems,e.power,e.drain,e.low,e.purifiers[0].ready,e.purifiers[0].online]))
            .toEqual([[434,4,0,75,100,true,1,false],[786,4,0,100,100,false,1,true]]);
        const q=r.events.filter(e=>e.kind==="placed");expect(q.map(e=>[e.name,e.price,e.queue.items[0].creditsSpent,e.queue.items[0].progress])).toEqual([["PURIFIER",200,200,1],["PLANT",100,100,1]]);
        expect(r.final.credits).toBe(825);
    }
    if(label==="captured in"){
        expect(r.events.find(e=>e.kind==="captureDone")).toMatchObject({id:p[1].purifiers[0].id,owner:"Blue",hp:300,world:true});
        expect(p[0].allPurifiers[0].owner).toBe("Amber");expect(p[0].purifiers).toEqual([]);expect(p[1].low).toBe(true);
    }
    if(label==="captured out"){
        expect(r.events.find(e=>e.kind==="captureDone")).toMatchObject({id:p[0].purifiers[0].id,owner:"Amber",hp:300,world:true});
        expect(p[1].purifiers).toEqual([]);expect(p[1].allPurifiers[0].owner).toBe("Amber");
    }
    if(label==="destroyed"){
        expect(r.events.find(e=>e.kind==="ObjectDestroy")).toMatchObject({id:p[0].purifiers[0].id,hp:0});
        expect(r.events.find(e=>e.kind==="ObjectUnspawn")).toMatchObject({id:p[0].purifiers[0].id,hp:0});
        expect(p[1].allPurifiers).toEqual([]);
    }
    if(label==="not opened then ready")expect(p.map(e=>e.purifiers[0].ready)).toEqual([0,1]);
    if(["paid-power-restore","captured out","captured in","destroyed","not opened then ready","gems","multiple"].includes(label)){
        const replay=new Replay();replay.unserialize(r.pure);
        const viewer=orePurifierScenario(replay,(opts as any).mode??"ordinary",-1,{...opts,viewer:true} as any);
        try{
            const rows=[clone(viewer.view())];
            for(let n=0;n<r.final.tick;n++){viewer.step();rows.push(clone(viewer.view()));}
            expect(rows).toHaveLength(r.rows.length);
            for(let i=0;i<rows.length;i++){
                const {allPurifiers,...actual}=r.rows[i];
                expect(rows[i]).toEqual(clone(actual));
            }
        }finally{viewer.dispose();}
    }
},45_000);
