import {IniFile} from "@/data/IniFile";
import {OrderType} from "@/game/order/OrderType";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {EventType} from "@/game/event/EventType";
import {startBranchingCampaign} from "./BranchingCampaign";

/** Independently authored ordinary urban building. Two real infantry with
 * distinct OccupyWeapons establish the first armed entrant's weapon. */
export function occupiedGarrisonCheckpoint(neutral=true,resume?:Replay,elite=false,mixedCrate?:"ordinary"|"special") {
    const rules=new IniFile(`[General]
VeteranCap=2
[BuildingTypes]
1=SHELTER
2=WATCH
[WATCH]
Strength=1000
Armor=steel
Owner=Indigo,Ochre
Sight=12
Primary=StandardShot
CanPassiveAquire=no
CanRetaliate=no
[SHELTER]
Strength=1000
Armor=steel
Owner=Indigo,Ochre
CanBeOccupied=yes
MaxNumberOccupants=3
CanPassiveAquire=no
CanRetaliate=no
Sight=12
[InfantryTypes]
1=SENTRY
2=RIVAL
[SENTRY]
Strength=100
Armor=steel
Speed=6
Sight=5
Owner=Indigo,Ochre
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
MovementZone=Infantry
Occupier=yes
OccupyWeapon=UrbanShot
EliteOccupyWeapon=EliteShot
Trainable=yes
Cost=100
CanPassiveAquire=no
CanRetaliate=no
[RIVAL]
Strength=100
Armor=steel
Speed=6
Sight=5
Owner=Indigo,Ochre
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
MovementZone=Infantry
Occupier=yes
OccupyWeapon=OtherShot
CanPassiveAquire=no
CanRetaliate=no
[VehicleTypes]
1=TARGET
[TARGET]
Strength=1000
Armor=steel
Speed=5
ROT=10
Sight=6
Owner=Indigo,Ochre
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
[UrbanShot]
Damage=40
Range=10
ROF=60
FireOnce=yes
Speed=100
Projectile=Flash
Warhead=UrbanWH
[EliteShot]
Damage=60
Range=10
ROF=60
FireOnce=yes
Speed=100
Projectile=Flash
Warhead=UrbanWH
[StandardShot]
Damage=15
Range=12
ROF=100
FireOnce=yes
Speed=100
Projectile=Flash
Warhead=UrbanWH
[OtherShot]
Damage=20
Range=10
ROF=60
FireOnce=yes
Speed=100
Projectile=Flash
Warhead=UrbanWH
[Flash]
Inviso=yes
AG=yes
[Warheads]
60=UrbanWH
[UrbanWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
PreventScatter=yes
[Clear]
Foot=100%
Track=100%
Wheel=100%`);
    if(mixedCrate)rules.mergeWith(new IniFile(`[CrateRules]
CrateMaximum=8
CrateMinimum=0
CrateRegen=20
CrateImg=TileOverlay0
WaterCrateImg=TileOverlay0
RandomCrateMoney=0
[TileOverlay0]
Crate=yes
Land=Clear
[Powerups]
Money=100,<none>,no,460`));
    const addCrate=(map:string)=>!mixedCrate?map:map.replace("[Waypoints]","[Waypoints]\n2=26024")
        .replace("[Tags]","[Tags]\nCRATEMIX=0,Authored cash,CRATEMIX")
        .replace("[Triggers]","[Triggers]\nCRATEMIX=Lead,<none>,Authored cash,0,1,1,1,0")
        .replace("[Events]","[Events]\nCRATEMIX=1,13,0,1")
        .replace("[Actions]",`[Actions]\nCRATEMIX=1,108,0,${mixedCrate==="special"?0:6},0,0,0,0,C`);
    const b=startBranchingCampaign(resume,undefined,1,s=>addCrate(s).replace("0=Guard,DEPOT,256,22,22","0=Guard,DEPOT,256,28,26")
        .replace("[Structures]",`[Structures]\n1=Lead,DEPOT,256,18,18,0,None,0,0,1,Guard,0,0,0,0,0\n2=${neutral?"Civilian":"Lead"},SHELTER,256,24,22,0,None,0,0,1,Guard,0,0,0,0,0\n3=Lead,WATCH,256,19,21,0,None,0,0,1,Guard,0,0,0,0,0`)
        .replace(/\[Infantry\]\n[^]*?(?=\[VariableNames\])/,`[Infantry]\n0=Lead,SENTRY,256,22,22,1,Guard,0,None,${elite?2:0},0,0,0\n1=Lead,RIVAL,256,24,24,1,Guard,0,None,0,0,0,0\n`)
        +"\n[Units]\n0=Guard,TARGET,256,27,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0",
        {edition:"none",rulesOverlay:rules,artOverlay:new IniFile("[SHELTER]\nFoundation=1x1\n[WATCH]\nFoundation=1x1\n[SENTRY]\n[RIVAL]\n[TARGET]\nVoxel=yes")});
    if(resume)b.replay.actionRecords=resume.actionRecords.map(r=>({...r}));
    const all=b.game.world.getAllObjects() as any[],host=all.find(o=>o.name==="SHELTER"),target=all.find(o=>o.name==="TARGET"),watch=all.find(o=>o.name==="WATCH");
    const entrants=[all.find(o=>o.name==="SENTRY"),all.find(o=>o.name==="RIVAL")];
    if(!host||!target||!watch||entrants.some(o=>!o))throw Error("Missing authored armed garrison");
    const events:{tick:number;weapon:string}[]=[];
    b.game.events.subscribe(EventType.WeaponFire,e=>{if(e.gameObject===host)events.push({tick:b.game.currentTick,weapon:e.weapon.rules.name});});
    const read=()=>({tick:b.game.currentTick,hash:b.game.getHash(),hp:target.healthTrait.getHitPoints(),
        owner:host.owner.name,roster:host.garrisonTrait.captureState(),armed:host.armedTrait?.captureState()??null,attack:host.attackTrait?.captureState()??null,
        standard:watch.armedTrait.captureState(),people:entrants.map(o=>({id:o.id,rank:o.veteranLevel,owner:o.owner.name,own:o.owner.getOwnedObjects(true).includes(o),spawned:o.isSpawned,hp:o.healthTrait.getHitPoints()}))});
    const until=(pred:()=>boolean,max=300)=>{for(let i=0;i<max&&!pred();i++)b.step();if(!pred())throw Error("Authored condition timeout "+JSON.stringify(read()));};
    return {...b,read,events,until,host,target,entrants,
        enter(order=[0,1]){for(const i of order){const n=host.garrisonTrait.getOccupantCount();b.actions.orderUnits([entrants[i].id],OrderType.Occupy,host.id);until(()=>host.garrisonTrait.getOccupantCount()===n+1);b.step(4);}},
        standardHit(){b.actions.orderUnits([watch.id],OrderType.Attack,target.id);},
        hit(){b.actions.orderUnits([host.id],OrderType.Attack,target.id);},
        leave(){b.actions.orderUnits([host.id],OrderType.Deploy,host.id);until(()=>entrants.every(o=>o.isSpawned));b.step(40);},
        save(){const r=new Replay();Object.assign(r,{gameOpts:b.replay.gameOpts,actionRecords:b.replay.actionRecords.map(a=>({...a})),
            worldState:captureWorldState(b.game),extensionState:captureExtensionState(b.game)});r.finish(b.game.currentTick);return r.serialize();},
        restore(s:unknown,e?:unknown){restoreWorldState(b.game,s,{strict:true,spawnObject:(o,t)=>b.game.restoreSpawnedObject(o,t),unspawnObject:o=>b.game.restoreUnspawnedObject(o)});if(e)restoreExtensionState(b.game,e,{strict:true,superWeaponWorld:b.game});}
    };
}
