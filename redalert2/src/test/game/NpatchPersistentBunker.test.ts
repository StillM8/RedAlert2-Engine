import {test,expect} from "bun:test";
import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {EventType} from "@/game/event/EventType";
import {OrderType} from "@/game/order/OrderType";
import {ActionsApi} from "@/game/api/ActionsApi";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {OccupyOrder} from "@/game/order/OccupyOrder";
import {PointerType} from "@/engine/type/PointerType";
import {startAuthoredNpatchSkirmish} from "../helpers/AuthoredNpatchSkirmish";
import {rules,art,solidOverlayPack} from "../helpers/AuthoredRelayContent";
import type {NpatchEdition} from "@/extensions/npatch/Edition";

function run(edition:NpatchEdition, techLevel:number, neutral:boolean, initialRed=false){
    const cfg=rules.clone().mergeWith(new IniFile(`[AudioVisual]
ConditionRed=25%
[BuildingTypes]
1=SHELTER
[SHELTER]
Strength=1000
Armor=steel
Cost=200
Owner=Indigo,Ochre
CanBeOccupied=yes
MaxNumberOccupants=2
TechLevel=${techLevel}
Sight=6
Crewed=no
[MECHANIC]
Strength=100
Engineer=no
Occupier=yes
CanPassiveAquire=no
CanRetaliate=no
[VAN]
Strength=400
Speed=6
Sight=14
ROT=8
Turret=yes
CanPassiveAquire=no
CanRetaliate=no
Primary=GAME_MARK
[GAME_MARK]
Damage=800
Range=10
ROF=600
Speed=100
Projectile=GAME_INSTANT
Warhead=DAMAGE
[GAME_INSTANT]
Inviso=yes
AG=yes
AA=no
[Clear]
Track=100%
Wheel=100%
Foot=100%`));
    const graphics=art.clone().mergeWith(new IniFile("[SHELTER]\nFoundation=1x1"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored damaged permanent garrison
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
0=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
1=${neutral?"Civilian":"Blue"},SHELTER,${initialRed?51:256},23,22,0,None,0,0,1,Guard,0,0,0,0,0
2=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Amber,VAN,256,27,24,0,Guard,None,0,0,0,0,0,0
[Infantry]
0=Blue,MECHANIC,256,24,22,1,Guard,0,None,0,0,0,0,0
1=Blue,MECHANIC,256,25,22,1,Guard,0,None,0,0,0,0,0
2=Blue,MECHANIC,256,25,23,1,Guard,0,None,0,0,0,0,0
`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
    const other=game.getPlayerByName("Amber"),factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,other.name);
    const remoteTurns=new SoloPlayTurnManager(game,other,queue,undefined,{recordActions(){}});remoteTurns.init();
    const remote=new ActionsApi(game as any,factory,queue,other);let active=turns;
    const shelter=game.world.getAllObjects().find(o=>o.name==="SHELTER")!,people=local.getOwnedObjects().filter(o=>o.name==="MECHANIC").sort((a,b)=>a.id-b.id);
    const shooter=other.getOwnedObjects().find(o=>o.name==="VAN")!,garrison=shelter.garrisonTrait!;
    const evacuations:number[]=[];const deaths:{id:number,by:string|null}[]=[];
    game.events.subscribe(EventType.BuildingEvacuate,(e:any)=>{if(e.target===shelter)evacuations.push(game.currentTick);});
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target===shelter||people.includes(e.target))deaths.push({id:e.target.id,by:e.attackerInfo?.player?.name??null});});
    const read=()=>({hash:game.getHash(),tick:game.currentTick,hp:shelter.healthTrait.getHitPoints(),red:shelter.healthTrait.health<=100*game.rules.audioVisual.conditionRed,
        host:shelter.id,destroyed:shelter.isDestroyed,owner:shelter.owner.name,occupants:garrison.getOccupantsInEntryOrder().map(u=>u.id),
        people:people.map(p=>({id:p.id,hp:p.healthTrait.getHitPoints(),spawned:p.isSpawned,dead:p.isDestroyed,limbo:!!p.limboData})),
        evacuations:evacuations.slice(),deaths:deaths.slice()});
    const step=(n=1)=>{while(n-->0)active.doGameTurn(game.currentTick*active.getTurnMillis());};
    const enter=(p:any)=>{active=turns;actions.orderUnits([p.id],OrderType.Occupy,shelter.id);step(100);};
    const allowed=(p:any)=>{const o=new OccupyOrder(game).set(p,game.createTarget(shelter,shelter.tile));return o.isValid()&&o.getPointerType(false)===PointerType.Occupy;};
    try{
        const initial=read();
        // Use an actual initial occupation for the damage path, and a
        // separate initially-red authored building case for direct entry.
        enter(people[0]);const entered=read();
        if(!initialRed){
            expect(entered.occupants).toEqual([people[0].id]);
            active=remoteTurns;remote.orderUnits([shooter.id],OrderType.Attack,shelter.id);
            for(let i=0;i<200&&shelter.healthTrait.getHitPoints()===1000;i++)step();
            const damaged=read();expect(damaged.hp).toBe(200);expect(damaged.red).toBe(true);
            remote.orderUnits([shooter.id],OrderType.Stop);step(5);
            const beforeExit=read();active=turns;
            actions.orderUnits([shelter.id],OrderType.Deploy,shelter.id);step(40);
            const exited=read();
            const reentryAllowed=allowed(people[0]);enter(people[0]);const reentered=read();
            const secondAllowed=allowed(people[1]);enter(people[1]);const filled=read();
            const thirdAllowed=allowed(people[2]);enter(people[2]);const capacity=read();
            // Let the hostile unit fire again once the real weapon cooldown
            // expires; destruction must not leave a ghost occupant.
            active=remoteTurns;remote.orderUnits([shooter.id],OrderType.Attack,shelter.id);
            for(let i=0;i<1500&&!shelter.isDestroyed;i++)step();
            const destroyed=read();
            return {initial,entered,damaged,beforeExit,exited,reentryAllowed,reentered,secondAllowed,filled,thirdAllowed,capacity,destroyed};
        }
        return {initial,entered};
    }finally{remoteTurns.dispose();turns.dispose();game.dispose();}
}
test("B34 permanent #169 battle bunker retains occupants at red health, then allows voluntary exit and reentry",()=>{
    const r=run("extended-169",1,false),p=r.entered.people.map(x=>x.id);
    console.log(JSON.stringify(r));
    expect(r.damaged?.occupants).toEqual([p[0]]);expect(r.beforeExit?.evacuations).toEqual([]);
    expect(r.exited?.occupants).toEqual([]);expect(r.exited?.people.every(x=>x.spawned&&!x.dead)).toBe(true);expect(r.exited?.evacuations.length).toBe(1);
    expect(r.reentryAllowed).toBe(true);expect(r.reentered?.occupants).toEqual([p[0]]);
    expect(r.secondAllowed).toBe(true);expect(r.filled?.occupants).toEqual(p.slice(0,2));expect(r.thirdAllowed).toBe(false);expect(r.capacity?.occupants).toEqual(p.slice(0,2));expect(r.filled?.hp).toBe(200);
    expect(r.filled?.owner).toBe("Blue");expect(r.destroyed?.destroyed).toBe(true);expect(r.destroyed?.occupants).toEqual([]);
    expect(r.destroyed?.people.every(x=>x.dead||(!x.limbo&&x.spawned))).toBe(true);expect(r.destroyed?.evacuations.length).toBe(2);expect(r.destroyed?.deaths).toEqual([{id:r.initial.host,by:"Amber"}]);
});
test("civilian bunker and unchanged profile eject on damage and refuse red re-entry",()=>{
    for(const [edition,techLevel,neutral] of [["extended-169",-1,true],["extended-169",-1,false],["none",1,false]] as const){
        const r=run(edition,techLevel,neutral);console.log(JSON.stringify(r));
        expect(r.damaged?.occupants).toEqual([]);expect(r.beforeExit?.evacuations.length).toBeGreaterThan(0);
        expect(r.reentryAllowed).toBe(false);expect(r.secondAllowed).toBe(false);expect(r.filled?.occupants).toEqual([]);
    }
});
test("initially red persistent #169 accepts direct entry; civilian and unchanged edition do not",()=>{
    for(const [edition,techLevel,neutral,wanted] of [["extended-169",1,false,true],["extended-169",-2,false,true],["extended-169",-1,true,false],["extended-169",-1,false,false],["none",1,false,false]] as const){
        const r=run(edition,techLevel,neutral,true);expect(r.initial.red).toBe(true);expect(r.entered.occupants).toEqual(wanted?[r.entered.people[0].id]:[]);
    }
});

test("same seeded permanent-bunker match reproduces all sampled game hashes",()=>{expect(run("extended-169",1,false)).toEqual(run("extended-169",1,false));});
