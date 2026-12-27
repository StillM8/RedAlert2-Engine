import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import type {NpatchEdition} from "@/extensions/npatch/Edition";

export interface SecondaryEffectOptions {
    edition?:NpatchEdition; slot?:"primary"|"secondary"; explodes?:boolean;
    normal?:boolean; enemyKills?:boolean; named?:boolean|string;
}
/** Fully fictional game-rules fixture. The normal player attack action chooses
 * the declared weapon; no direct effect or object-destruction API is called. */
export function startSecondaryEffect({edition="extended-169",slot="secondary",explodes=false,normal=false,enemyKills=false,named=true}:SecondaryEffectOptions={}){
    const cfg=rules.clone(),graphics=art.clone();
    cfg.mergeWith(new IniFile(`[VAN]
Strength=100
Armor=steel
Speed=7
ROT=8
Sight=12
CanPassiveAquire=no
CanRetaliate=no
Primary=${slot==="primary"?"TRIGGER":"NO_GROUND"}
Secondary=${slot==="secondary"?"TRIGGER":"NO_GROUND"}
Explodes=${explodes?"yes":"no"}
${named?"DeathWeapon="+(typeof named==="string"?named:"AREA_EFFECT"):""}
[TRIGGER]
Damage=5
ROF=600
Range=5
Speed=100
Projectile=GROUND_MARK
Warhead=DAMAGE
Suicide=${normal?"no":"yes"}
[NO_GROUND]
Damage=2
ROF=600
Range=5
Speed=100
Projectile=AIR_MARK
Warhead=NO_TARGET
[GROUND_MARK]
Inviso=yes
AG=yes
AA=no
[AIR_MARK]
Inviso=yes
AG=no
AA=yes
[AREA_EFFECT]
Damage=40
ROF=600
Range=1
Speed=100
Projectile=GROUND_MARK
Warhead=AREAWH
[Warheads]
2=NO_TARGET
1=AREAWH
[NO_TARGET]
Verses=0%,0%,0%,0%,0%,0%,0%,0%,0%,0%,0%
[AREAWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
CellSpread=3
PercentAtMax=100%
AffectsAllies=no
AffectsOwner=no
[DEPOT]
Strength=100
Armor=steel
Sight=6
[VehicleTypes]
1=HITTER
[HITTER]
Strength=100
Owner=Indigo,Ochre
Sight=10
Primary=ENEMY_HIT
ROT=8
Speed=7
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
[ENEMY_HIT]
Damage=150
ROF=600
Range=5
Speed=100
Projectile=GROUND_MARK
Warhead=DAMAGE
[Clear]
Track=100%
Wheel=100%`));
    graphics.mergeWith(new IniFile("[HITTER]\nVoxel=yes"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored selected weapon effect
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
1=26026
[Structures]
0=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,25,22,0,None,0,0,1,Guard,0,0,0,0,0
2=Amber,DEPOT,256,23,24,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,VAN,256,23,22,0,Guard,None,0,0,0,0,0,0
${enemyKills?"1=Amber,HITTER,256,26,22,0,Guard,None,0,0,0,0,0,0":""}
`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
    const amber=game.getPlayerByName("Amber"),factory=new ActionFactory(),queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,amber.name);
    const otherTurns=new SoloPlayTurnManager(game,amber,queue,undefined,{recordActions(){}});otherTurns.init();
    const other=new ActionsApi(game as any,factory,queue,amber);
    const actor=local.getOwnedObjects().find(o=>o.name==="VAN")!;
    const target=amber.getOwnedObjects().find(o=>o.name==="DEPOT"&&o.tile.rx===25)!;
    const witness=amber.getOwnedObjects().find(o=>o.name==="DEPOT"&&o.tile.rx===23)!;
    const events:any[]=[],impacts:any[]=[];
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===actor)events.push({event:"fire",tick:game.currentTick,name:e.weapon.name});});
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target===actor)events.push({event:"destroy",tick:game.currentTick,
        calledBySelf:e.attackerInfo?.obj===actor,weapon:e.attackerInfo?.weapon?.name});});
    game.events.subscribe(EventType.WarheadDetonate,(e:any)=>{if(e.sourceObject===actor)impacts.push({tick:game.currentTick,wh:e.target.rules.name,cell:[e.centerTile?.rx,e.centerTile?.ry]});});
    const read=()=>({tick:game.currentTick,actor:actor.id,present:game.world.hasObjectId(actor.id),dead:actor.isDestroyed,
        actorHP:actor.healthTrait.getHitPoints(),targetHP:target.healthTrait.getHitPoints(),witnessHP:witness.healthTrait.getHitPoints(),
        armedDeath:actor.armedTrait?.deathWeapon?.name??null,events:events.slice(),impacts:impacts.slice()});
    const tick=()=> (enemyKills?otherTurns:turns).doGameTurn(game.currentTick*turns.getTurnMillis());
    const step=(n=1)=>{while(n-->0)tick();};
    const selection=()=>{const picked=actor.attackTrait.selectWeaponVersus(actor,game.createTarget(target,target.tile),game);
        return {name:picked?.name??null,type:picked?.type??null};};
    const order=()=>{
        if(enemyKills){
            const hitter=amber.getOwnedObjects().find(o=>o.name==="HITTER")!;
            other.orderUnits([hitter.id],OrderType.Attack,actor.id);
        }else actions.orderUnits([actor.id],OrderType.Attack,target.id);
    };
    return {game,read,step,selection,order,dispose(){otherTurns.dispose();turns.dispose();game.dispose();}};
}
export function runSecondaryEffect(o:SecondaryEffectOptions={}){
    const g=startSecondaryEffect(o);
    try{
        g.step(45);const before=g.read(),selection=g.selection();g.order();
        for(let i=0;i<160&&!g.read().dead&&!g.read().impacts.length;i++)g.step();
        g.step(40);return {before,selection,after:g.read()};
    }finally{g.dispose();}
}
export function rebindSecondaryEffect(){
    const a=startSecondaryEffect(),b=startSecondaryEffect();
    try{
        for(const g of [a,b]){g.step(45);g.order();g.step(3);}
        const pre=a.read(),snap=JSON.parse(JSON.stringify(captureExtensionState(a.game)));
        restoreExtensionState(b.game,snap,{strict:true,superWeaponWorld:b.game});
        const initialEqual=a.game.getHash()===b.game.getHash()&&JSON.stringify(a.read())===JSON.stringify(b.read());
        let equal=initialEqual;
        for(let i=0;i<60;i++){
            a.step();b.step();
            if(a.game.getHash()!==b.game.getHash()||JSON.stringify(a.read())!==JSON.stringify(b.read()))equal=false;
        }
        return {pre,post:a.read(),equal,compared:60};
    }finally{a.dispose();b.dispose();}
}
