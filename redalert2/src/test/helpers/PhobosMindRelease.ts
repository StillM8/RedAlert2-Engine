import {IniFile} from "@/data/IniFile";
import {OrderType} from "@/game/order/OrderType";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {startBranchingCampaign} from "./BranchingCampaign";
import {UnitSelectionHandler} from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import {EventType} from "@/game/event/EventType";

export interface ReleaseConfig {
    stock?:boolean; disabled?:boolean; permanent?:boolean; area?:boolean;
    splash?:boolean; noOwner?:boolean; delay?:boolean; shield?:boolean;
    sourceChange?:"capture"|"destroy"; noEnemies?:boolean;
    bodyVerses?:number; shieldVerses?:number; requireVerses?:boolean; penetrate?:boolean;
}
export function mindReleaseBattle(c:ReleaseConfig={},resume?:Replay){
    const verses=Array(11).fill("100%");
    verses[3]=(c.shieldVerses??100)+"%";verses[7]=(c.bodyVerses??100)+"%";
    const overlay=new IniFile(`[MECHANIC]
Engineer=no
Primary=MultipleMindControlFixture
CanPassiveAquire=no
Sight=9
[MultipleMindControlFixture]
Range=10
Damage=1
ROF=5
Speed=100
Warhead=ControlWH
Projectile=Flash
[ControlWH]
MindControl=yes
MindControl.Permanent=${c.permanent?"yes":"no"}
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
Shield.Penetrate=yes
[VAN]
Primary=Restore
CanPassiveAquire=no
Sight=9
[Restore]
Range=9
Damage=0
ROF=600
Speed=${c.delay?12:100}
Warhead=ReleaseWH
Projectile=${c.delay?"Slow":"Flash"}
[Flash]
Inviso=yes
AG=yes
[Slow]
Arcing=yes
AG=yes
[VehicleTypes]
1=SUBJECT
[SUBJECT]
Strength=500
Armor=steel
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Speed=5
Sight=3
Owner=Indigo,Ochre
CanPassiveAquire=no
${c.shield?"ShieldType=Barrier":""}
[ShieldTypes]
0=Barrier
[Barrier]
Strength=30
Armor=light
[DEPOT]
Strength=4000
SuperWeapon=ReleasePulse
[SuperWeaponTypes]
1=ReleasePulse
[ReleasePulse]
Type=GenericWarhead
Action=Custom
IsPowered=no
RechargeTime=1
SW.InitialReady=yes
DisableableFromShell=no
SW.AffectsHouse=all
SW.AffectsTarget=all
SW.Warhead=ReleaseWH
SW.Damage=0
SW.Deferment=0
[Warheads]
80=ControlWH
81=ReleaseWH
[ReleaseWH]
Verses=${verses.join(",")}
CellSpread=${c.area||c.splash?1.6:0}
PercentAtMax=1
RemoveMindControl=${c.disabled?"no":"yes"}
AffectsOwner=${c.noOwner?"no":"yes"}
AffectsEnemies=${c.noEnemies?"no":"yes"}
EffectsRequireVerses=${c.requireVerses===false?"no":"yes"}
EffectsRequireDamage=yes
Shield.Penetrate=${c.penetrate?"yes":"no"}`);
    const g=startBranchingCampaign(resume,undefined,1,s=>s.replace("[Structures]","[Structures]\n1=Lead,DEPOT,256,18,18,0,None,0,0,1,Guard,0,0,0,0,0")
        .replace("[Tags]","[Tags]"+(c.sourceChange?"\nRELEASETAG=0,Switch source,RELEASE":""))
        .replace("[Triggers]","[Triggers]"+(c.sourceChange?"\nRELEASE=Lead,<none>,Source lifecycle,0,1,1,1,0":""))
        .replace("[Events]","[Events]"+(c.sourceChange?"\nRELEASE=1,33,0,0":""))
        .replace("[Actions]","[Actions]"+(c.sourceChange?"\nRELEASE=1,"+(c.sourceChange==="capture"?"14,0,Guard":"32,0,0")+",0,0,0,0,0":""))+
        "\n[Units]\n0=Lead,VAN,256,19,22,64,Guard,"+(c.sourceChange?"RELEASETAG":"None")+",0,-1,0,0,0,-1,None,None,None,0"+
        "\n1=Guard,SUBJECT,256,23,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0"+
        "\n2=Guard,SUBJECT,256,24,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0"+
        "\n3=Guard,SUBJECT,256,28,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0",
        {edition:c.stock?"none":"0.4.0.2",rulesOverlay:overlay,artOverlay:new IniFile("[SUBJECT]\nVoxel=yes")});
    // The authored branching helper initializes a new recorder. Preserve the
    // complete prefix on resumed play, as shipping GameScreen does, so a
    // second cold save can reconstruct units and effects that preceded it.
    if(resume)g.replay.actionRecords=resume.actionRecords.map(record=>({...record}));
    const objs=g.game.world.getAllObjects() as any[];
    const controller=objs.find(o=>o.name==="MECHANIC"&&o.tile.ry===22),breaker=objs.find(o=>o.name==="VAN");
    const subjects=objs.filter(o=>o.name==="SUBJECT").sort((a,b)=>a.tile.rx-b.tile.rx);
    const events={releases:0,impacts:0};
    g.game.events.subscribe(EventType.ObjectOwnerChange,e=>{if(subjects.includes(e.target)&&e.target.owner!==g.local)events.releases++;});
    g.game.events.subscribe(EventType.WarheadDetonate,()=>events.impacts++);
    const read=()=>({tick:g.game.currentTick,hash:g.game.getHash(),
        controlled:subjects.map(o=>o.owner===g.local),linked:subjects.map(o=>o.mindControllableTrait.getController()===controller),
        permanent:subjects.map(o=>o.mindControllableTrait.isPermanent()),hp:subjects.map(o=>o.healthTrait.getHitPoints()),
        shield:subjects.map(o=>o.phobosShieldTrait?.getHitPoints?.()??null),roster:controller.mindControllerTrait.getTargets().map((o:any)=>o.id),
        ids:subjects.map(o=>o.id),shots:g.game.world.getAllObjects().filter(o=>o.name==="Slow").length});
    const capture=(i=0)=>g.actions.orderUnits([controller.id],OrderType.Attack,subjects[i].id);
    return {...g,controller,breaker,subjects,events,read,capture,
        switchSource:()=>new UnitSelectionHandler(undefined,undefined,g.local,g.game.getUnitSelection(),undefined,2).selectSingleUnit(breaker),
        captureAll:()=>{for(let i=0;i<subjects.length;i++){capture(i);g.step(10);}},
        release:()=>c.area?g.actions.activateSuperWeapon("ReleasePulse",{rx:23,ry:22}):g.actions.orderUnits([breaker.id],OrderType.ForceAttack,subjects[0].id),
        snapshot(){const r=new Replay();Object.assign(r,{gameOpts:g.replay.gameOpts,actionRecords:g.replay.actionRecords.map(a=>({...a})),
            worldState:captureWorldState(g.game),extensionState:captureExtensionState(g.game)});r.finish(g.game.currentTick);return r.serialize();}
    };
}
