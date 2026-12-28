import {expect,test} from "bun:test";
import {runApplyDamage,type ApplyDamageProbe} from "../helpers/AresApplyDamage";

function compare(r:ReturnType<typeof runApplyDamage>){
    expect(r.live).toHaveLength(241);expect(r.cold).toEqual(r.live);
    expect(r.coldEvents).toEqual(r.events);expect(r.events.deaths).toEqual([]);
    expect(r.events.spawns.map(s=>[s.tick,s.id])).toEqual([[0,8],[120,9]]);
    expect(r.records.map(a=>[a.tick,a.type])).toEqual([[0,8],[0,9],[120,8],[120,9]]);
    expect(r.live.at(-1)!.shooters.map(x=>x.ammo)).toEqual([1,1]);
}
for(const delivery of ["instant","travel"] as const)for(const flag of [undefined,"yes","no"] as const)test(
    "own authored secondary actual ground selection "+delivery+" "+(flag??"omitted"),()=>{
        const r=runApplyDamage({delivery,flag,slot:"secondary"}),h=flag==="no"?200:177;
        console.log("APPLY_DAMAGE_SECONDARY "+delivery+"-"+(flag??"omitted")+" "+JSON.stringify(r));
        compare(r);
        expect(r.init).toMatchObject({authoredSlots:["AirOnly","AuthoredProbe"],weaponCount:0,gattling:false,selectedSlot:1});
        expect(r.events.shots.map(s=>[s.tick,s.weapon,s.slot,s.actualPrimary,s.actualSecondary,s.ammo,s.cooldown]))
            .toEqual([[0,"AuthoredProbe",1,false,true,1,1000],[120,"AuthoredControl",0,true,false,1,1000]]);
        expect(r.live[0].shooters[0].unusedPrimary).toEqual(r.live.at(-1)!.shooters[0].unusedPrimary);
        expect([r.events.spawns[0].projected,r.live[120].target.hp,r.live.at(-1)!.target.hp])
            .toEqual([delivery==="travel"&&flag!=="no"?177:200,h,h-11]);
        if(delivery==="travel"){
            expect(r.history?.activeFlight).toEqual([8]);expect(r.history?.trace).toEqual(r.live);expect(r.history?.events).toEqual(r.events);
        }
    },20000);

for(const [name,opts] of [
    ["gattling",{delivery:"instant",slot:"gattling"}],
    ["numbered",{delivery:"instant",slot:"numbered"}],
    ["ripple",{delivery:"instant",route:"ripple"}],
    ["flash",{delivery:"instant",route:"flash"}],
] as const satisfies readonly [string,ApplyDamageProbe][])test(
    "hold specialized authored slot or active effect "+name,()=>{
        const off=runApplyDamage({...opts,flag:"no"}),stock=runApplyDamage(opts);
        console.log("APPLY_DAMAGE_REVIEW_HELD "+name+" "+JSON.stringify({off,stock}));
        for(const r of [off,stock]){
            compare(r);expect(r.events.shots.map(s=>s.weapon)).toEqual(["AuthoredProbe","AuthoredControl"]);
            if(name==="gattling"||name==="numbered"){
                expect(r.init).toMatchObject({authoredSlots:[null,null],weaponCount:name==="gattling"?2:1,
                    gattling:name==="gattling",selectedSlot:0});
                expect(r.events.shots[0]).toMatchObject({slot:0,actualPrimary:true,actualSecondary:false,
                    weaponCount:name==="gattling"?2:1,gattling:name==="gattling"});
            }
            if(name==="ripple")expect(r.events.detonations.map(e=>[e.tick,e.rippleRadius])).toEqual([[0,5],[120,5]]);
            if(name==="flash"){
                expect(r.events.hits.filter(e=>e.damage>0).map(e=>[e.tick,e.flashFrames])).toEqual([[0,9],[120,9]]);
                expect(r.live.some(s=>s.tick>0&&s.tick<12&&Number(s.target.flashFrames)>7)).toBe(true);
            }
        }
        // The held paths keep the prior real damage, effects, emission and
        // every observed replay frame. Authored selection is not inferred
        // from the runtime Primary enum when numbered/gattling remap it.
        expect([off.live[120].target.hp,stock.live[120].target.hp,off.live.at(-1)!.target.hp,stock.live.at(-1)!.target.hp])
            .toEqual([177,177,166,166]);
        expect(off.live).toEqual(stock.live);expect(off.events).toEqual(stock.events);expect(off.records).toEqual(stock.records);
    },20000);
