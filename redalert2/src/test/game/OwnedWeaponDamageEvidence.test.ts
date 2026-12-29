import {test,expect} from "bun:test";
import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {ActionType} from "@/game/action/ActionType";
import {Replay} from "@/network/gamestate/Replay";
import {ReplayRecorder} from "@/network/gamestate/ReplayRecorder";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {rules,art,solidOverlayPack} from "@/test/helpers/AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "@/test/helpers/AuthoredNpatchSkirmish";
import {readOwnedWeaponDamageEvidence,findOwnedTargetOrderTick} from "@/test/helpers/OwnedWeaponDamageEvidence";

test("owned hit qualification accepts the actual ordinary WeaponInfo source, not direct actor equality or same-named unrelated fire",()=>{
    const cfg=rules.clone().mergeWith(new IniFile(`[ArmorTypes]
ProbeHeavy=steel
[VehicleTypes]
1=PROBE
2=GAUGE
[PROBE]
Strength=200
Armor=steel
Owner=Indigo,Ochre
Speed=6
ROT=12
Sight=12
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
MovementZone=Normal
SpeedType=Track
Turret=yes
Primary=EvidenceMeasure
CanPassiveAquire=no
CanRetaliate=no
Trainable=no
[GAUGE]
Strength=200
Armor=ProbeHeavy
Owner=Indigo,Ochre
Speed=6
ROT=12
Sight=8
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
MovementZone=Normal
SpeedType=Track
CanPassiveAquire=no
CanRetaliate=no
Trainable=no
[EvidenceMeasure]
Damage=40
ROF=20
Range=6
Speed=100
Projectile=EvidenceInstant
Warhead=EvidenceDamage
[EvidenceInstant]
Inviso=yes
AG=yes
AA=no
[Warheads]
1=EvidenceDamage
[EvidenceDamage]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
Versus.ProbeHeavy=50%
[Clear]
Track=100%
Wheel=100%`));
    const graphics=art.clone().mergeWith(new IniFile("[PROBE]\nVoxel=yes\n[GAUGE]\nVoxel=yes"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored owned hit provenance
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
0=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0,0
1=Amber,DEPOT,256,30,27,0,None,0,0,1,Guard,0,0,0,0,0,0
[Units]
0=Blue,PROBE,256,23,22,0,Guard,None,0,0,0,0,0,0
1=Blue,PROBE,256,22,23,0,Guard,None,0,0,0,0,0,0
2=Amber,GAUGE,256,26,22,0,Guard,None,0,0,0,0,0,0
3=Amber,GAUGE,256,28,23,0,Guard,None,0,0,0,0,0,0`);
    const {game,local,actions,turns:unrecordedTurns,queue}=startAuthoredNpatchSkirmish(cfg,map,"none",graphics);
    unrecordedTurns.dispose();
    const replay=new Replay(),turns=new SoloPlayTurnManager(game,local,queue,undefined,new ReplayRecorder(game,replay));
    turns.init();
    const all=game.world.getAllObjects() as any[];
    const actor=all.find(o=>o.name==="PROBE"&&o.owner===local&&o.tile.rx===23&&o.tile.ry===22),
        otherActor=all.find(o=>o.name==="PROBE"&&o.owner===local&&o!==actor),
        target=all.find(o=>o.name==="GAUGE"&&o.tile.rx===26&&o.tile.ry===22),
        otherTarget=all.find(o=>o.name==="GAUGE"&&o!==target);
    expect(actor&&otherActor&&target&&otherTarget).toBeTruthy();
    const selected=actor.primaryWeapon,name=selected.rules.name;
    expect(otherActor.primaryWeapon.rules.name).toBe(name);
    expect(otherActor.primaryWeapon).not.toBe(selected);
    expect(game.rules.armorRegistry.get(target.rules.armor)?.name.toLowerCase()).toBe("probeheavy");
    expect(selected.warhead.rules.verses.get(target.rules.armor)).toBe(.5);
    const observed:any[]=[],fireTicks:number[]=[];
    const stopFire=game.events.subscribe(EventType.WeaponFire,(e:any)=>{
        if(e.gameObject===actor&&e.weapon===selected)fireTicks.push(game.currentTick);
    });
    const stopDamage=game.events.subscribe(EventType.InflictDamage,(e:any)=>{
        if(e.target!==target)return;
        const result=readOwnedWeaponDamageEvidence(e,actor,target,selected,name);
        if(!result)return;
        // The old MO harness direct actor comparison is false for the genuine
        // ordinary event; it would time out even after the valid shot.
        expect(e.attacker).not.toBe(actor);
        expect(e.attacker.obj).toBe(actor);
        expect(e.attacker.weapon).toBe(selected);
        expect(e.attacker.player).toBe(local);
        expect(readOwnedWeaponDamageEvidence(e,otherActor,target,selected,name)).toBeUndefined();
        expect(readOwnedWeaponDamageEvidence(e,actor,target,otherActor.primaryWeapon,name)).toBeUndefined();
        expect(readOwnedWeaponDamageEvidence(e,actor,otherTarget,selected,name)).toBeUndefined();
        expect(readOwnedWeaponDamageEvidence(e,actor,target,selected,"wrong-name")).toBeUndefined();
        expect(readOwnedWeaponDamageEvidence({...e,attacker:actor},actor,target,selected,name)).toBeUndefined();
        expect(readOwnedWeaponDamageEvidence({...e,prevHealth:e.currentHealth},actor,target,selected,name)).toBeUndefined();
        observed.push({tick:game.currentTick,result});
    });
    try{
        actions.orderUnits([actor.id],OrderType.Attack,target.id);
        for(let i=0;i<120&&!observed.length;i++)turns.doGameTurn(game.currentTick*turns.getTurnMillis());
        expect(observed).toHaveLength(1);
        expect(fireTicks.length).toBeGreaterThan(0);
        expect(fireTicks[0]).toBeLessThanOrEqual(observed[0].tick);
        const binding={playerId:game.getPlayerNumber(local),minimumTick:0,actorId:actor.id,targetId:target.id,
            selectionAction:ActionType.SelectUnits,orderAction:ActionType.OrderUnits,order:OrderType.Attack};
        expect(findOwnedTargetOrderTick(replay.actionRecords,binding)).toBe(0);
        expect(findOwnedTargetOrderTick(replay.actionRecords,{...binding,actorId:otherActor.id})).toBeUndefined();
        expect(findOwnedTargetOrderTick(replay.actionRecords,{...binding,targetId:otherTarget.id})).toBeUndefined();
        expect(findOwnedTargetOrderTick(replay.actionRecords,{...binding,playerId:game.getPlayerNumber(target.owner)})).toBeUndefined();
        expect(findOwnedTargetOrderTick(replay.actionRecords,{...binding,minimumTick:1})).toBeUndefined();
        expect(observed[0].result).toEqual({weapon:name,warhead:"EvidenceDamage",appliedDamage:20,hpBefore:200,hpAfter:180,hpLost:20,maxHp:200});
        expect(target.healthTrait.getHitPoints()).toBe(180);
        expect(otherTarget.healthTrait.getHitPoints()).toBe(200);
    }finally{stopFire();stopDamage();turns.dispose();game.dispose();}
});
