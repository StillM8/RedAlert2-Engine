import {expect,test} from "bun:test";
import {runAlternateFactory,type AlternateKind} from "../helpers/NpatchAlternateFactory";
import {FactoryType} from "@/game/rules/TechnoRules";
import {BuildStatus} from "@/game/gameobject/Building";
import {QueueStatus} from "@/game/player/production/ProductionQueue";

for(const edition of ["extended-169","none"] as const)
for(const sample of [
    {kind:"mixed-id",reversePrimary:false},
    {kind:"mixed-id",reversePrimary:true},
    {kind:"same-id",reversePrimary:false},
    {kind:"blocked-ring",reversePrimary:false},
    {kind:"other-category",reversePrimary:false},
    {kind:"other-owner",reversePrimary:false},
    {kind:"built-at",reversePrimary:false}
] as const)test(`#169 B16 normal paid alternate exit: ${edition} ${sample.kind} reversed=${sample.reversePrimary}`,()=>{
    const kind:AlternateKind=sample.kind,r=runAlternateFactory({edition,...sample});
    const alt=kind==="mixed-id"||kind==="same-id"||kind==="blocked-ring";
    const [first,second]=r.born;
    expect(r.initial.available).toBe(true);expect(r.queued).toBe(2);expect(r.initial.bank).toBe(1000);
    expect(r.initial.factories.every((b:any)=>b.status===BuildStatus.Ready)).toBe(true);
    if(kind==="other-category"){
        const ship=r.initial.factories.find((b:any)=>b.name==="SHIP"),barracks=r.initial.factories.find((b:any)=>b.name==="BARRACKS");
        expect(ship).toMatchObject({owner:"Blue",type:FactoryType.NavalUnitType,naval:true});
        expect(barracks).toMatchObject({owner:"Blue",type:FactoryType.InfantryType,naval:false});
    }
    if(kind==="other-owner")expect(r.initial.factories.find((f:any)=>f.name==="FIELD_B")).toMatchObject({owner:"Amber",type:FactoryType.UnitType});
    expect(r.born).toHaveLength(2);expect(first.id).not.toBe(second.id);
    expect(first.source.id).toBe(r.initial.primary);expect(first.source.type).toBe(FactoryType.UnitType);expect(first.source.naval).toBe(false);
    expect(first.at).toEqual(kind==="blocked-ring"?first.source.at:[first.source.at[0]+1,first.source.at[1]+1]);
    expect(second.at).toEqual([second.source.at[0]+1,second.source.at[1]+1]);
    expect(first.owner).toBe("Blue");expect(first.value).toBe(120);expect(first.paid).toBe(120);expect(first.credits).toBe(880);expect(first.queueStatus).toBe(QueueStatus.Ready);
    expect(r.readySecond).toMatchObject({credits:760,count:1,spent:120,primary:r.initial.primary,firstBusy:true,inside:true});
    expect(second.source.type).toBe(FactoryType.UnitType);expect(second.source.naval).toBe(false);expect(second.source.owner).toBe("Blue");
    expect(second.owner).toBe("Blue");expect(second.value).toBe(120);expect(second.paid).toBe(120);expect(second.credits).toBe(760);expect(second.queueStatus).toBe(QueueStatus.Ready);
    expect(second.selected).toBe(r.initial.primary);
    if(alt){
        expect(second.source.id).not.toBe(first.source.id);
        expect(second.source.name===first.source.name).toBe(kind==="same-id");
        expect(second.tick).toBe(r.readySecond.tick);expect(r.heldReadyTicks).toBe(1);
        expect(second.busyId).toBe(first.id);expect(second.busyStaysInside).toBe(true);
    }else{
        expect(second.source.id).toBe(first.source.id);expect(second.tick).toBeGreaterThan(r.readySecond.tick+100);
        expect(r.heldReadyTicks).toBeGreaterThan(300);
        expect(second.busyId).toBeNull();expect(second.busyStaysInside).toBe(false);
    }
    expect(r.ringRefund).toBe(kind==="blocked-ring"?50:0);expect(r.blockedTicks).toBe(kind==="blocked-ring"?180:0);
    expect(r.final).toEqual({credits:760+r.ringRefund,primary:r.initial.primary,status:QueueStatus.Idle,count:0});
    expect(r.units.map(u=>u.id).sort((a,b)=>a-b)).toEqual(r.born.map(b=>b.id).sort((a,b)=>a-b));
    for(const u of r.units)expect(u).toMatchObject({owner:"Blue",alive:true,spawned:true,inside:false});
});
