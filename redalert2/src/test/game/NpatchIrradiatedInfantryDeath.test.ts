import {test,expect} from "bun:test";
import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {ObjectType} from "@/engine/type/ObjectType";
import {startAuthoredNpatchSkirmish} from "../helpers/AuthoredNpatchSkirmish";
import {rules,art,solidOverlayPack} from "../helpers/AuthoredRelayContent";
import type {NpatchEdition} from "@/extensions/npatch/Edition";

function run(edition:NpatchEdition,death:number,radiationOnly=false){
    const cfg=rules.clone().mergeWith(new IniFile(`[Radiation]
RadDurationMultiple=100
RadApplicationDelay=2
RadLevelMax=500
RadLevelDelay=100
RadLevelFactor=0.05
RadSiteWarhead=FieldWH
[VehicleTypes]
1=FIELDCASTER
2=FINISHER
[FIELDCASTER]
Strength=300
Armor=steel
Owner=Indigo,Ochre
Sight=15
Speed=6
ROT=15
Turret=yes
Primary=PlaceField
CanPassiveAquire=no
CanRetaliate=no
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[FINISHER]
Strength=300
Armor=steel
Owner=Indigo,Ochre
Sight=15
Speed=6
ROT=15
Turret=yes
Primary=FinalBlow
CanPassiveAquire=no
CanRetaliate=no
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[PlaceField]
Range=12
Damage=1
RadLevel=100
ROF=600
FireOnce=yes
Speed=100
Projectile=Flash
Warhead=PlaceWH
[FinalBlow]
Range=12
Damage=500
ROF=600
FireOnce=yes
Speed=100
Projectile=Flash
Warhead=FinalWH
[Flash]
Inviso=yes
AG=yes
[InfantryTypes]
1=VICTIM
2=WITNESS
3=IMMUNE
[VICTIM]
Strength=${radiationOnly?18:150}
Armor=steel
Owner=Indigo,Ochre
Sight=3
Speed=6
Points=37
CanPassiveAquire=no
CanRetaliate=no
Fearless=yes
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
[WITNESS]
Strength=500
Armor=steel
Owner=Indigo,Ochre
Sight=3
Speed=6
CanPassiveAquire=no
CanRetaliate=no
Fearless=yes
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
[IMMUNE]
Strength=500
Armor=steel
Owner=Indigo,Ochre
Sight=3
Speed=6
ImmuneToRadiation=yes
CanPassiveAquire=no
CanRetaliate=no
Fearless=yes
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
[Warheads]
70=FieldWH
71=PlaceWH
72=FinalWH
[FieldWH]
Radiation=yes
InfDeath=7
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
PreventScatter=yes
[PlaceWH]
CellSpread=2
PercentAtMax=1
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
PreventScatter=yes
[FinalWH]
InfDeath=${death}
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
PreventScatter=yes
[Clear]
Foot=100%
Track=100%
Wheel=100%`));
    const graphics=art.clone().mergeWith(new IniFile("[FIELDCASTER]\nVoxel=yes\n[FINISHER]\nVoxel=yes\n[VICTIM]\n[WITNESS]\n[IMMUNE]"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored irradiation casualty
MultiplayerOnly=yes
[Map]
Size=0,0,24,24
LocalSize=2,3,19,18
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=19019
1=30026
[Structures]
0=Blue,DEPOT,256,18,18,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,FIELDCASTER,256,20,22,0,Guard,None,0,0,0,0,0,0
1=Blue,FINISHER,256,21,24,0,Guard,None,0,0,0,0,0,0
[Infantry]
0=Amber,VICTIM,256,25,22,1,Guard,0,None,0,0,0,0,0
1=Amber,WITNESS,256,26,22,1,Guard,0,None,0,0,0,0,0
2=Amber,IMMUNE,256,25,23,1,Guard,0,None,0,0,0,0,0
3=Blue,WITNESS,256,21,22,1,Guard,0,None,0,0,0,0,0
`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
    const enemy=game.getPlayerByName("Amber");
    const caster=local.getOwnedObjects().find(o=>o.name==="FIELDCASTER")!,finisher=local.getOwnedObjects().find(o=>o.name==="FINISHER")!;
    const victim=enemy.getOwnedObjects().find(o=>o.name==="VICTIM")!,witness=enemy.getOwnedObjects().find(o=>o.name==="WITNESS")!,immune=enemy.getOwnedObjects().find(o=>o.name==="IMMUNE")!;
    const replacement=local.getOwnedObjects().find(o=>o.name==="WITNESS")!,victimTile=victim.tile;
    const events:{kind:string,tick:number,id:number,attacker:number|null,death?:number,hp?:number}[]=[],sites:{tick:number,name:string,source:number|null,at:number[]}[]=[];
    const damage=(e:any)=>{if([victim,witness,immune,replacement].includes(e.target))events.push({kind:"hit",tick:game.currentTick,id:e.target.id,attacker:e.attacker?.obj?.id??null,hp:e.target.healthTrait.getHitPoints()});};
    game.events.subscribe(EventType.InflictDamage,damage);
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if([victim,witness,immune,replacement].includes(e.target))events.push({kind:"death",tick:game.currentTick,id:e.target.id,attacker:e.attackerInfo?.obj?.id??null,death:e.target.infDeathType,hp:e.target.healthTrait.getHitPoints()});});
    game.events.subscribe(EventType.WarheadDetonate,(e:any)=>sites.push({tick:game.currentTick,name:e.target?.rules?.name??"?",source:e.sourceObject?.id??null,at:[e.centerTile?.rx,e.centerTile?.ry]}));
    const snap=()=>({tick:game.currentTick,hash:game.getHash(),rad:(game as any).mapRadiationTrait.getRadLevel(victimTile)??0,
        site:(game as any).mapRadiationTrait.getRadSiteLevel(victimTile)??0,
        radState:(game as any).mapRadiationTrait.captureState(),
        victim:{id:victim.id,hp:victim.healthTrait.getHitPoints(),death:victim.infDeathType,dead:victim.isDestroyed,disposed:victim.isDisposed,spawn:victim.isSpawned,
            world:game.world.hasObjectId(victim.id),owned:enemy.getOwnedObjects(true).includes(victim),tileOccupies:game.map.getGroundObjectsOnTile(victimTile).includes(victim)},
        witness:{id:witness.id,hp:witness.healthTrait.getHitPoints(),dead:witness.isDestroyed},immune:{id:immune.id,hp:immune.healthTrait.getHitPoints(),dead:immune.isDestroyed},
        replacement:{id:replacement.id,hp:replacement.healthTrait.getHitPoints(),dead:replacement.isDestroyed,tile:[replacement.tile.rx,replacement.tile.ry],idle:replacement.moveTrait.isIdle()},
        finisher:finisher.id,caster:caster.id,kills:local.getUnitsKilled(ObjectType.Infantry),losses:enemy.getUnitsLost(ObjectType.Infantry),score:local.score,
        enemyScore:enemy.score,events:events.slice(),sites:sites.slice()});
    const step=(n=1)=>{while(n-->0)turns.doGameTurn(game.currentTick*turns.getTurnMillis());};
    const wait=(predicate:()=>boolean,label:string,max=300)=>{for(let i=0;i<max&&!predicate();i++)step();if(!predicate())throw Error(label+" "+JSON.stringify(snap()));};
    try{
        const initial=snap();
        actions.orderUnits([caster.id],OrderType.ForceAttack,victimTile.rx,victimTile.ry);
        wait(()=>((game as any).mapRadiationTrait.getRadSiteLevel(victimTile)??0)>0,"Rad site absent");
        const deposited=snap();wait(()=>events.filter(e=>e.id===victim.id&&e.kind==="hit"&&e.attacker===null).length>=2,"No actual periodic damage");
        const irradiated=snap();
        if(!radiationOnly)actions.orderUnits([finisher.id],OrderType.Attack,victim.id);
        wait(()=>victim.isDestroyed,"No lethal damage");
        const dead=snap();step(40);const later=snap();
        actions.orderUnits([replacement.id],OrderType.Move,victimTile.rx,victimTile.ry);
        wait(()=>replacement.tile===victimTile&&replacement.moveTrait.isIdle(),"Replacement failed to arrive in irradiated death tile",300);
        const arrived=snap();step(15);const reused=snap();
        return {initial,deposited,irradiated,dead,later,arrived,reused};
    }finally{turns.dispose();game.dispose();}
}
test("B38 two ordinary infantry death kinds while actually irradiated count only the real lethal hit",()=>{
    for(const edition of ["extended-169","none"] as const)for(const death of [1,2]){
        const r=run(edition,death);console.log(JSON.stringify(r));
        expect(r.deposited.site).toBe(100);expect(r.deposited.sites).toEqual([{tick:r.deposited.tick-1,name:"PlaceWH",source:r.deposited.caster,at:[25,22]}]);expect(r.irradiated.victim.hp).toBeLessThan(r.initial.victim.hp);
        expect(r.irradiated.victim.dead).toBe(false);expect(r.irradiated.events.filter(e=>e.id===r.irradiated.victim.id&&e.kind==="hit"&&e.attacker===null).length).toBe(2);expect(r.dead.victim.death).toBe(death);
        expect(r.dead.victim.dead).toBe(true);expect(r.dead.victim.disposed).toBe(true);expect(r.dead.victim.spawn).toBe(false);expect(r.dead.victim.owned).toBe(false);expect(r.dead.victim.world).toBe(false);expect(r.dead.victim.tileOccupies).toBe(false);
        const deathEvents=r.later.events.filter(e=>e.id===r.dead.victim.id&&e.kind==="death");
        expect(deathEvents).toEqual([{kind:"death",tick:r.dead.tick-1,id:r.dead.victim.id,attacker:r.dead.finisher,death,hp:0}]);
        expect(r.later.events.filter(e=>e.id===r.dead.victim.id)).toEqual(r.dead.events.filter(e=>e.id===r.dead.victim.id));
        expect(r.dead.kills-r.initial.kills).toBe(1);expect(r.dead.losses-r.initial.losses).toBe(1);expect(r.dead.score-r.initial.score).toBe(37);
        expect(r.later.kills).toBe(r.dead.kills);expect(r.later.losses).toBe(r.dead.losses);expect(r.later.score).toBe(r.dead.score);
        expect(r.later.rad).toBeGreaterThan(0);expect(r.later.witness.hp).toBeLessThan(r.dead.witness.hp);
        expect(r.later.immune.hp).toBe(r.dead.immune.hp);expect(r.later.witness.dead).toBe(false);
        expect(r.later.events.filter(e=>e.id===r.dead.witness.id&&e.kind==="hit"&&e.tick>=r.dead.tick).length).toBeGreaterThan(8);
        expect(r.reused.rad).toBeGreaterThan(0);expect(r.arrived.replacement.tile).toEqual([25,22]);expect(r.reused.replacement.hp).toBeLessThan(r.arrived.replacement.hp);
        expect(r.reused.events.filter(e=>e.id===r.dead.victim.id)).toEqual(r.dead.events.filter(e=>e.id===r.dead.victim.id));
        expect(r.reused.kills).toBe(r.dead.kills);expect(r.reused.losses).toBe(r.dead.losses);expect(r.reused.score).toBe(r.dead.score);
    }
});
test("real radiation alone can still kill and then leave later pulses active without granting a credited kill",()=>{
    const r=run("extended-169",1,true);console.log(JSON.stringify(r));
    expect(r.dead.victim.death).toBe(7);expect(r.dead.events.filter(e=>e.id===r.dead.victim.id&&e.kind==="death")).toEqual([{kind:"death",tick:r.dead.tick-1,id:r.dead.victim.id,attacker:null,death:7,hp:0}]);expect(r.dead.losses-r.initial.losses).toBe(1);expect(r.dead.kills).toBe(r.initial.kills);expect(r.dead.score).toBe(r.initial.score);
    expect(r.later.events.filter(e=>e.id===r.dead.victim.id&&e.kind==="death").length).toBe(1);
    expect(r.later.events.filter(e=>e.id===r.dead.victim.id)).toEqual(r.dead.events.filter(e=>e.id===r.dead.victim.id));expect(r.later.witness.hp).toBeLessThan(r.dead.witness.hp);
});

test("same seeded radiation and final hit action sequence repeats phase hashes",()=>{expect(run("extended-169",2)).toEqual(run("extended-169",2));});
