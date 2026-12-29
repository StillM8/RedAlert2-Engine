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
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {BoxedVar} from "@/util/BoxedVar";
import {Replay} from "@/network/gamestate/Replay";
import {ReplayRecorder} from "@/network/gamestate/ReplayRecorder";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {rules,art,solidOverlayPack} from "../helpers/AuthoredRelayContent";
import type {NpatchEdition} from "@/extensions/npatch/Edition";

function start(edition:NpatchEdition="extended-169",resume?:Replay){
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
TechLevel=1
CanPassiveAquire=no
CanRetaliate=no
Sight=6
Crewed=no
[MECHANIC]
Strength=100
OccupyWeapon=ShelterShot
Engineer=no
Occupier=yes
CanPassiveAquire=no
CanRetaliate=no
[InfantryTypes]
1=RIVAL
[RIVAL]
Strength=100
Owner=Indigo,Ochre
Speed=6
Sight=5
Engineer=no
Occupier=yes
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
OccupyWeapon=RivalShot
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
ROF=60
FireOnce=yes
Speed=100
Projectile=GAME_INSTANT
Warhead=DAMAGE
[ShelterShot]
Damage=40
Range=10
ROF=60
FireOnce=yes
Speed=100
Projectile=GAME_INSTANT
Warhead=DAMAGE
[RivalShot]
Damage=20
Range=10
ROF=60
FireOnce=yes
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
    const graphics=art.clone().mergeWith(new IniFile("[SHELTER]\nFoundation=1x1\n[RIVAL]"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored red persistent bunker checkpoint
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
1=Blue,SHELTER,256,23,22,0,None,0,0,1,Guard,0,0,0,0,0
2=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Amber,VAN,256,27,24,0,Guard,None,0,0,0,0,0,0
[Infantry]
0=Blue,MECHANIC,256,24,22,1,Guard,0,None,0,0,0,0,0
1=Blue,RIVAL,256,25,22,1,Guard,0,None,0,0,0,0,0
2=Blue,MECHANIC,256,25,23,1,Guard,0,None,0,0,0,0,0
`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Red bunker,fixture.ini,standard,yes"),()=>cfg);
    const options={gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,superWeapons:false,
        humanPlayers:["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i})),aiPlayers:[]};
    const game=GameFactory.create(map as any,terrain,cfg,graphics,new IniFile(),new IniFile(),[],71,1,options as any,modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",edition);
    const local=game.getPlayerByName("Blue"),other=game.getPlayerByName("Amber");game.init(local);game.start();
    const factory=new ActionFactory(),one=new ActionQueue(),two=new ActionQueue();new ActionFactoryReg().register(factory,game,local.name);
    const replay=new Replay();replay.name="Red bunker";replay.gameOpts=options;if(resume)replay.actionRecords=resume.actionRecords.map(r=>({...r}));
    const recorder=new ReplayRecorder(game,replay);
    const restore=(world:unknown,extension?:unknown)=>{
        restoreWorldState(game,world,{strict:true,createObject:(t,n)=>game.createObject(t,n),spawnObject:(o,t)=>game.restoreSpawnedObject(o,t),unspawnObject:o=>game.restoreUnspawnedObject(o)});
        if(extension)restoreExtensionState(game,extension,{strict:true,superWeaponWorld:game});
    };
    const turns=new SoloPlayTurnManager(game,local,one,undefined,recorder,resume?{records:resume.actionRecords,untilTick:resume.finishedTick,actionFactory:factory,worldState:resume.worldState,extensionState:resume.extensionState,
        restoreWorldState:s=>restore(s),restoreExtensionState:s=>restoreExtensionState(game,s,{strict:true,superWeaponWorld:game})}:undefined);
    const remoteTurns=new SoloPlayTurnManager(game,other,two,undefined,recorder);turns.init();remoteTurns.init();let active=turns;
    const actions=new ActionsApi(game as any,factory,one,local),remote=new ActionsApi(game as any,factory,two,other);
    const shelter=game.world.getAllObjects().find(o=>o.name==="SHELTER")!,people=local.getOwnedObjects().filter(o=>["MECHANIC","RIVAL"].includes(o.name)).sort((a,b)=>a.id-b.id);
    const shooter=other.getOwnedObjects().find(o=>o.name==="VAN")!,garrison=shelter.garrisonTrait!;
    const shots:{id:number,tick:number,name:string}[]=[],evacs:number[]=[],deaths:{id:number,tick:number,source:string|null}[]=[];
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if([shelter,shooter].includes(e.gameObject))shots.push({id:e.gameObject.id,tick:game.currentTick,name:e.weapon.rules.name});});
    game.events.subscribe(EventType.BuildingEvacuate,(e:any)=>{if(e.target===shelter)evacs.push(game.currentTick);});
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target===shelter||people.includes(e.target))deaths.push({id:e.target.id,tick:game.currentTick,source:e.attackerInfo?.player?.name??null});});
    const read=()=>({hash:game.getHash(),tick:game.currentTick,hp:shelter.healthTrait.getHitPoints(),red:shelter.healthTrait.health<=100*game.rules.audioVisual.conditionRed,
        host:shelter.id,destroyed:shelter.isDestroyed,owner:shelter.owner.name,roster:garrison.captureState(),
        armed:shelter.armedTrait?.captureState()??null,attack:shelter.attackTrait?.captureState()??null,shooterHP:shooter.healthTrait.getHitPoints(),
        people:people.map(p=>({id:p.id,name:p.name,hp:p.healthTrait.getHitPoints(),spawned:p.isSpawned,dead:p.isDestroyed,limbo:!!p.limboData,owned:local.getOwnedObjects(true).includes(p)})),
        shots:shots.slice(),evacs:evacs.slice(),deaths:deaths.slice()});
    const step=(n=1)=>{while(n-->0)active.doGameTurn(game.currentTick*active.getTurnMillis());};
    const until=(pred:()=>boolean,label:string,max=500)=>{for(let i=0;i<max&&!pred();i++)step();if(!pred())throw Error(label+" "+JSON.stringify(read()));};
    const enter=(i:number)=>{active=turns;actions.orderUnits([people[i].id],OrderType.Occupy,shelter.id);};
    const leave=()=>{active=turns;actions.orderUnits([shelter.id],OrderType.Deploy,shelter.id);};
    const hit=()=>{active=turns;actions.orderUnits([shelter.id],OrderType.Attack,shooter.id);};
    const damage=()=>{active=remoteTurns;remote.orderUnits([shooter.id],OrderType.Attack,shelter.id);};
    const allowed=(i:number)=>{const o=new OccupyOrder(game).set(people[i],game.createTarget(shelter,shelter.tile));return o.isValid()&&o.getPointerType(false)===PointerType.Occupy;};
    const save=()=>{const r=new Replay();Object.assign(r,{name:replay.name,gameOpts:options,actionRecords:replay.actionRecords.map(a=>({...a})),
        worldState:captureWorldState(game),extensionState:captureExtensionState(game)});r.finish(game.currentTick);return r.serialize();};
    return {game,shelter,people,shooter,local,read,step,until,enter,leave,hit,damage,allowed,save,restore,dispose(){remoteTurns.dispose();turns.dispose();game.dispose();}};
}
const clone=<T,>(v:T):T=>JSON.parse(JSON.stringify(v));
function prepare(a:ReturnType<typeof start>,edition:NpatchEdition="extended-169"){
    a.step(60);a.enter(0);a.until(()=>a.read().roster.occupantObjectIds.length===1,"First entrant");
    a.enter(1);a.until(()=>a.read().roster.occupantObjectIds.length===2,"Second entrant");a.step(5);
    a.damage();a.until(()=>a.read().hp===200,"Real red damage");a.step(2);
    expect(a.read().red).toBe(true);
    if(edition==="extended-169"){a.hit();a.until(()=>a.read().shooterHP===360,"Actual dynamic weapon shot");a.step(1);}
    else a.until(()=>a.people.every(p=>p.unitOrderTrait.getTasks().length===0&&p.moveTrait.isIdle())&&a.shooter.unitOrderTrait.getTasks().length===0,"Automatic evacuation settles",250);
}
test("real red occupied bunker strict cold restore and exact future combat, exit, re-entry and destruction",()=>{
    const a=start();let b:typeof a|undefined;
    try{
        prepare(a);const saved=a.read(),world=captureWorldState(a.game),extension=captureExtensionState(a.game);
        console.log("saved",JSON.stringify(saved));const snap=new Replay();snap.unserialize(a.save());
        expect(saved.hp).toBe(200);expect(saved.roster.occupantObjectIds).toEqual(a.people.slice(0,2).map(p=>p.id));
        expect(saved.people.slice(0,2).every(p=>!p.spawned&&p.limbo&&p.owned)).toBe(true);
        expect(saved.armed.weapons[0].name).toBe("ShelterShot");expect(saved.armed.weapons[0].state.cooldownTicks).toBeGreaterThan(0);
        expect(saved.attack.attackState).toBe(0);expect(saved.attack.currentTargetId).toBeNull();
        expect(new Set(snap.actionRecords.map(r=>r.playerId))).toEqual(new Set([a.local.playerListIndex,a.shooter.owner.playerListIndex]));
        for(const p of a.people.slice(0,2)){
            const member=world.limboObjects.find(o=>o.id===p.id)!;
            expect(member.ownerIndex).toBe(a.local.playerListIndex);expect(member.spawned).toBe(false);
            expect(member.traits.find(t=>t.key==="AresGarrisonOccupantTrait")?.state).toMatchObject({buildingId:a.shelter.id});
        }
        b=start("extended-169",snap);b.step(saved.tick);expect(b.read()).toEqual(saved);
        expect(b.shelter).not.toBe(a.shelter);
        for(let i=0;i<2;i++){expect(b.people[i]).not.toBe(a.people[i]);expect(b.shelter.garrisonTrait.getOccupantsInEntryOrder()[i]).toBe(b.people[i]);}
        expect(captureWorldState(b.game)).toEqual(world);expect(captureExtensionState(b.game)).toEqual(extension);
        const compare=(n:number)=>{for(let i=0;i<n;i++){a.step();b!.step();expect(b!.read()).toEqual(a.read());}};
        a.hit();b.hit();compare(70);expect(a.read().shooterHP).toBe(320);expect(a.read().shots.filter(x=>x.id===a.shelter.id).length).toBe(2);
        a.leave();b.leave();compare(40);expect(a.read().roster.occupantObjectIds).toEqual([]);expect(a.read().people.every(p=>p.spawned&&!p.dead&&!p.limbo)).toBe(true);expect(a.read().evacs.length).toBe(1);
        expect(a.allowed(1)).toBe(true);expect(b.allowed(1)).toBe(true);
        // Re-entry with reverse membership selects a different weapon.
        a.enter(1);b.enter(1);compare(80);a.enter(0);b.enter(0);compare(80);
        expect(a.read().roster.occupantObjectIds).toEqual([a.people[1].id,a.people[0].id]);expect(a.read().armed.weapons[0].name).toBe("RivalShot");
        expect(a.allowed(2)).toBe(false);expect(b.allowed(2)).toBe(false);
        a.hit();b.hit();compare(45);expect(a.read().shooterHP).toBe(300);expect(a.read().shots.at(-1)?.name).toBe("RivalShot");
        a.damage();b.damage();compare(90);expect(a.read().destroyed).toBe(true);expect(a.read().roster.occupantObjectIds).toEqual([]);
        expect(a.read().people.every(p=>p.dead||(!p.limbo&&p.spawned))).toBe(true);expect(a.read().evacs.length).toBe(2);
        expect(a.read().deaths).toEqual([{id:a.shelter.id,tick:a.read().deaths[0].tick,source:"Amber"}]);
        expect(captureWorldState(b.game)).toEqual(captureWorldState(a.game));expect(captureExtensionState(b.game)).toEqual(captureExtensionState(a.game));
        console.log("settled red checkpoint continued",JSON.stringify({savedTick:saved.tick,final:a.read()}));
    }finally{b?.dispose();a.dispose();}
},60000);
test("strict red checkpoint rejects altered canonical roster and dynamic weapon before mutation",()=>{
    const a=start();try{
        prepare(a);const world=captureWorldState(a.game),extension=captureExtensionState(a.game),state=a.read();
        const host=(s:any)=>s.objects.find(o=>o.id===a.shelter.id);
        const traits=(s:any,key:string)=>host(s).traits.find(t=>t.key===key).state;
        const member=(s:any)=>s.limboObjects.find(o=>o.id===a.people[0].id);
        const cases:[string,(s:any)=>void][]=[
            ["duplicate roster",s=>traits(s,"GarrisonTrait").occupantObjectIds.push(a.people[0].id)],
            ["unresolved roster",s=>traits(s,"GarrisonTrait").occupantObjectIds[0]=99999],
            ["wrong retained owner",s=>traits(s,"GarrisonTrait").trueOwnerPlayerIndex=999],
            ["wrong occupant backref",s=>member(s).traits.find(t=>t.key==="AresGarrisonOccupantTrait").state.buildingId=a.shooter.id],
            ["weapon not authored by first member",s=>traits(s,"ArmedTrait").weapons[0].name="RivalShot"],
            ["reversed roster inconsistent weapon",s=>traits(s,"GarrisonTrait").occupantObjectIds.reverse()],
        ];
        const originalWeapon=a.shelter.armedTrait.primaryWeapon;
        for(const [label,mutate] of cases){
            const bad=clone(world);mutate(bad);bad.players.find(p=>p.index===a.local.playerListIndex)!.credits+=37;
            const g=a.game as any,draw=g.generateRandom,drawInt=g.generateRandomInt;let rng=0;
            g.generateRandom=function(){rng++;return draw.call(this);};
            g.generateRandomInt=function(...args:any[]){rng++;return drawInt.apply(this,args);};
            try{expect(()=>a.restore(bad)).toThrow();}finally{g.generateRandom=draw;g.generateRandomInt=drawInt;}
            expect(rng).toBe(0);expect(a.read()).toEqual(state);expect(a.shelter.armedTrait.primaryWeapon).toBe(originalWeapon);
            expect(captureWorldState(a.game)).toEqual(world);expect(captureExtensionState(a.game)).toEqual(extension);console.log("Rejected",label);
        }
        a.hit();a.step();const active=captureWorldState(a.game),activeState=a.read();
        const order=host(active).traits.find(t=>t.key==="UnitOrderTrait").state;
        expect(order.tasks.length).toBeGreaterThan(0);
        expect(()=>a.restore(active)).toThrow(/Unsupported active occupied garrison checkpoint/);
        expect(a.read()).toEqual(activeState);expect(a.shelter.armedTrait.primaryWeapon).toBe(originalWeapon);
    }finally{a.dispose();}
},60000);
test("unchanged profile strict red checkpoint restores evacuated members and denies red reentry",()=>{
    const a=start("none");let b:typeof a|undefined;try{
        prepare(a,"none");const saved=a.read(),world=captureWorldState(a.game),extension=captureExtensionState(a.game),snap=new Replay();snap.unserialize(a.save());
        expect(saved.roster.occupantObjectIds).toEqual([]);expect(saved.people.every(p=>p.spawned&&!p.limbo)).toBe(true);
        b=start("none",snap);b.step(saved.tick);expect(b.read()).toEqual(saved);expect(captureWorldState(b.game)).toEqual(world);expect(captureExtensionState(b.game)).toEqual(extension);
        expect(a.allowed(0)).toBe(false);expect(b.allowed(0)).toBe(false);a.enter(0);b.enter(0);
        for(let i=0;i<40;i++){a.step();b.step();expect(b.read()).toEqual(a.read());}
        expect(b.read().roster.occupantObjectIds).toEqual([]);
    }finally{a.dispose();b?.dispose();}
},60000);
