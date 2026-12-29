import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {SoundHandler} from "@/gui/screen/game/SoundHandler";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";

export interface MindClearedCase {stock?:boolean;missing?:boolean;keyMode?:"blank"|"none"|"bracket-none"|"padded";permanent?:boolean;thirdHostile?:boolean;release?:"replacement"|"controller-kill"|"subject-kill"|"none"}
export function runMindClearedVoice(cfg:MindClearedCase={}){
    const key=cfg.keyMode==="blank"?"   ":cfg.keyMode==="none"?"NoNe":cfg.keyMode==="bracket-none"?"<NONE>":cfg.keyMode==="padded"?"  ReleaseNotice  ":"ReleaseNotice";
    const defs=rules.clone().mergeWith(new IniFile(`[AudioVisual]
${cfg.missing?"":"MindClearedSound="+key}
[General]
VeteranRatio=100
[MultiplayerDialogSettings]
AlliesAllowed=yes
[MECHANIC]
Engineer=no
Strength=120
Sight=12
Primary=ControlPulse
CanPassiveAquire=no
CanRetaliate=no
[VAN]
Strength=120
Armor=steel
Sight=12
CanPassiveAquire=no
CanRetaliate=no
[ControlPulse]
Range=10
ROF=5
Damage=1
Speed=100
FireOnce=yes
Projectile=Instant
Warhead=ControlWH
[ControlWH]
MindControl=yes
MindControl.Permanent=${cfg.permanent?"yes":"no"}
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
[Warheads]
1=ControlWH
[Instant]
Inviso=yes
AG=yes
[VehicleTypes]
1=SHOOTER
[SHOOTER]
Strength=300
Armor=steel
Owner=Indigo,Ochre
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
SpeedType=Track
MovementZone=Normal
Speed=6
ROT=15
Turret=yes
Sight=14
Primary=KillGun
CanPassiveAquire=no
CanRetaliate=no
[KillGun]
Range=12
ROF=600
Damage=500
Speed=100
FireOnce=yes
Projectile=Instant
Warhead=DAMAGE
[Clear]
Track=100%
Wheel=100%
Foot=100%`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored mind release notice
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
1=27024
2=19025
[Structures]
0=Blue,DEPOT,256,18,21,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,27,24,0,None,0,0,1,Guard,0,0,0,0,0
2=Azure,DEPOT,256,19,25,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Amber,VAN,256,23,22,0,Guard,None,0,0,0,0,0,0
1=Amber,VAN,256,24,23,0,Guard,None,0,0,0,0,0,0
2=Amber,SHOOTER,256,27,22,0,Guard,None,0,0,0,0,0,0
[Infantry]
0=Blue,MECHANIC,256,21,22,1,Guard,0,None,0,0,0,0,0
`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(defs,map,cfg.stock?"none":"extended-169",art.clone().mergeWith(new IniFile("[SHOOTER]\nVoxel=yes")),true);
    const enemy=game.getPlayerByName("Amber"),ally=game.getPlayerByName("Azure");
    if(cfg.thirdHostile){
        game.alliances.setFixedAlliance(false);
        if(game.alliances.areAllied(local,ally))game.alliances.breakAlliance(local,ally);
    }else game.alliances.forceAlliance(local,ally);
    const objects=game.world.getAllObjects() as any[], controller=objects.find(o=>o.name==="MECHANIC"),
        subjects=objects.filter(o=>o.name==="VAN"&&o.owner===enemy&&((o.tile.rx===23&&o.tile.ry===22)||(o.tile.rx===24&&o.tile.ry===23))).sort((a,b)=>a.tile.rx-b.tile.rx),shooter=objects.find(o=>o.name==="SHOOTER");
    const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,enemy.name);
    const remote=new SoloPlayTurnManager(game,enemy,queue,undefined,{recordActions(){}});remote.init();
    const enemyActions=new ActionsApi(game as any,factory,queue,enemy);
    const notices:{tick:number;house:string;id:string}[]=[],attemptedStrings:string[]=[],ownership:{tick:number;subject:number;house:string}[]=[],firing:{tick:number;source:string;weapon:string}[]=[];
    const sinks=[local,enemy,ally,{name:"Observer",isObserver:true}].map(player=>{
        const capture=(id:unknown)=>{if(typeof id==="string")attemptedStrings.push(id);if(id==="ReleaseNotice")notices.push({tick:game.currentTick,house:player.name,id});};
        const handler=new SoundHandler(game,{playEffect:capture},{play(){}},{play:capture,getSoundSpec(){return undefined;}},
            game.events,{addSystemMessage(){}},{get(){return "";}},player);
        handler.init();return handler;
    });
    game.events.subscribe(EventType.ObjectOwnerChange,(e:any)=>{if(subjects.includes(e.target))ownership.push({tick:game.currentTick,subject:e.target.id,house:e.target.owner.name});});
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{firing.push({tick:game.currentTick,source:e.gameObject.name,weapon:e.weapon.name});});
    const releaseEvents:{tick:number;controller:string;subject:string;restored:boolean;linkCleared:boolean}[]=[];
    game.events.subscribe(EventType.NpatchMindCleared,(e:any)=>releaseEvents.push({tick:game.currentTick,
        controller:e.controllerOwner.name,subject:e.subjectOwner.name,restored:subjects[0].owner===enemy,
        linkCleared:!subjects[0].mindControllableTrait.getController()}));
    let active=turns;
    const step=()=>active.doGameTurn(game.currentTick*active.getTurnMillis());
    const read=()=>({tick:game.currentTick,owners:subjects.map(s=>s.owner.name),
        linked:subjects.map(s=>s.mindControllableTrait.getController()===controller),
        permanent:subjects.map(s=>s.mindControllableTrait.isPermanent()),dead:subjects.map(s=>s.isDestroyed),
        controllerDead:controller.isDestroyed,hash:game.getHash()});
    const wait=(p:()=>boolean,max=200)=>{for(let i=0;i<max&&!p();i++)step();if(!p())throw Error("Condition timeout "+JSON.stringify(read()));};
    try{
        actions.orderUnits([controller.id],OrderType.Attack,subjects[0].id);
        wait(()=>subjects[0].owner===local);
        const captured=read(),beforeNotices=notices.slice();
        const release=cfg.release??"replacement";
        if(release==="replacement"){
            // Wait for the actual first attack task and gun cooldown.
            for(let i=0;i<12;i++)step();
            actions.orderUnits([controller.id],OrderType.Attack,subjects[1].id);
            wait(()=>subjects[1].owner===local);
            if(!cfg.permanent)wait(()=>subjects[0].owner===enemy);
        }else if(release==="controller-kill"||release==="subject-kill"){
            active=remote;
            enemyActions.orderUnits([shooter.id],OrderType.Attack,release==="controller-kill"?controller.id:subjects[0].id);
            wait(()=>release==="controller-kill"?controller.isDestroyed:subjects[0].isDestroyed);
            if(!cfg.permanent&&release==="controller-kill")wait(()=>subjects[0].owner===enemy);
        }
        const after=read(),hashes:number[]=[];
        for(let i=0;i<20;i++){step();hashes.push(game.getHash());}
        return {captured,beforeNotices,after,notices,attemptedStrings,ownership,firing,hashes,releaseEvents,ally:game.alliances.areAllied(local,ally),subjectIds:subjects.map(s=>s.id)};
    } finally {sinks.forEach(s=>s.dispose());remote.dispose();turns.dispose();game.dispose();}
}
