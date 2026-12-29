import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {EventType} from "@/game/event/EventType";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {BoxedVar} from "@/util/BoxedVar";
import {OrderType} from "@/game/order/OrderType";
import {AttackState} from "@/game/gameobject/trait/AttackTrait";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
export type RankedAttachment="none"|"short-system"|"long-system"|"short-maxec"|"long-maxec";
export type AuthoredRank=0|1|2;
/**
 * Diagnostic only. The weapon-level AttachedParticleSystem route is not
 * implemented on B71; prove the actual authored input, parsed particle
 * definitions and ordinary shot timing WITHOUT calling a particle spawn
 * helper or substituting the unrelated projectile AttachedSystem trail.
 */
export function runRankedParticleCooldownProbe(stock=false,rank:AuthoredRank=1,attachment:RankedAttachment="none",bonus=true){
    const attached=attachment!=="none",long=attachment.startsWith("long"),system=attachment.endsWith("system"),
        lifetime=long?60:5;
    const cfg=rules.clone().mergeWith(new IniFile(`[General]
VeteranRatio=1
VeteranROF=0.5
[DEPOT]
Strength=1000
ConstructionYard=yes
Factory=BuildingType
Sight=15
TechLevel=-1
[VehicleTypes]
1=PROBER
[PROBER]
Strength=300
Cost=100
Owner=Indigo,Ochre
Armor=steel
TechLevel=-1
Trainable=yes
${bonus?"VeteranAbilities=ROF\nEliteAbilities=ROF":""}
Primary=VISUALPROBE
Speed=6
ROT=15
Sight=12
Turret=yes
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
[VISUALPROBE]
Damage=10
ROF=30
Burst=1
Range=8
Speed=100
Projectile=PROBEMARK
Warhead=DAMAGE
UseSparkParticles=no
${attached?"AttachedParticleSystem=MarkerSystem":""}
[PROBEMARK]
Inviso=yes
AG=yes
AA=no
[ParticleSystems]
0=MarkerSystem
[Particles]
0=MarkerParticle
[MarkerSystem]
HoldsWhat=MarkerParticle
BehavesLike=Spark
ParticleCap=1
SparkSpawnFrames=1
${system?"Lifetime="+lifetime:""}
[MarkerParticle]
BehavesLike=Spark
MaxEC=${lifetime}
Damage=0
[Clear]
Track=100%
Foot=100%
Wheel=100%`));
    const graphics=art.clone().mergeWith(new IniFile("[PROBER]\nVoxel=yes\nFireUp=4"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored ranked particle cooldown diagnostic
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
1=26030
[Structures]
0=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,27,22,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,PROBER,256,22,22,64,Guard,None,${rank},0,0,0,0,0
`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Rank cooldown diagnostic,fixture.ini,standard,yes"),()=>cfg);
    const game=GameFactory.create(map as any,terrain,cfg,graphics,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,superWeapons:false,
            humanPlayers:["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i})),aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",stock?"none":"extended-169");
    const local=game.getPlayerByName("Blue"),enemy=game.getPlayerByName("Amber");
    game.init(local);game.start();
    const actor=local.getOwnedObjects().find(o=>o.name==="PROBER")!,target=enemy.getOwnedObjects().find(o=>o.name==="DEPOT")!;
    const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,local.name);
    const records:any[]=[];
    const turns=new SoloPlayTurnManager(game,local,queue,undefined,{recordActions(tick,actions){
        records.push(...actions.map(a=>({tick,who:a.player.name,type:(a as any).actionType,print:a.print(),bytes:Array.from(a.serialize())})));
    }});turns.init();
    const api=new ActionsApi(game as any,factory,queue,local);
    const shots:any[]=[],impacts:any[]=[],hits:any[]=[];
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===actor)shots.push({tick:game.currentTick,source:actor.id,
        rank:actor.veteranLevel,rof:e.weapon.rof,cooldown:e.weapon.getCooldownTicks(),name:e.weapon.rules.name,target:actor.attackTrait.captureState().currentTargetId});});
    game.events.subscribe(EventType.WarheadDetonate,(e:any)=>{if(e.sourceObject===actor)impacts.push({tick:game.currentTick,at:[e.centerTile.rx,e.centerTile.ry]});});
    game.events.subscribe(EventType.InflictDamage,(e:any)=>{if(e.attacker?.obj===actor)hits.push({tick:game.currentTick,target:e.target.id,damage:e.damageHitPoints});});
    const sample=()=>{
        const task=actor.unitOrderTrait.getCurrentTask(),d=task?.getDeterministicState() as any;
        const wait=d?.children?.find((c:any)=>c.type==="wait-ticks");
        return {tick:game.currentTick,hash:game.getHash(),prng:game.prng.getHash(),rank:actor.veteranLevel,
            hp:target.healthTrait.getHitPoints(),actorHp:actor.healthTrait.getHitPoints(),at:[actor.tile.rx,actor.tile.ry],
            state:actor.attackTrait.attackState,target:actor.attackTrait.captureState().currentTargetId,task:task?.constructor.name??null,
            taskState:d??null,wait:wait?.ticks??null,cancellable:wait?.cancellable??null,weapon:actor.primaryWeapon.captureState(),
            particles:game.aresParticleRuntime.serialize(),particleDamage:game.aresParticleDamageRuntime.serialize()};
    };
    const trace:ReturnType<typeof sample>[]=[];
    const step=()=>{turns.doGameTurn(game.currentTick*turns.getTurnMillis());trace.push(sample());};
    const until=(p:()=>boolean,label:string,limit=300)=>{for(let i=0;i<limit&&!p();i++)step();if(!p())throw Error(label+" "+JSON.stringify(sample()));};
    const issue=(order:OrderType,id?:number)=>{
        api.orderUnits([actor.id],order,id);
        for(const out of queue.dequeueAll()){const input=factory.create((out as any).actionType);input.unserialize(out.serialize());queue.push(input);}
    };
    try{
        const weapon=actor.primaryWeapon.rules,ruleSystem=game.rules.aresParticleSystemRules.get("markersystem"),
            authoritativeWeapon=game.rules.getWeapon("VISUALPROBE");
        const meta={actor:actor.id,target:target.id,sourceOwner:actor.owner.name,targetOwner:target.owner.name,
            actualRank:actor.veteranLevel,rankMultiplier:actor.veteranTrait.getVeteranRofMultiplier(),baseRof:weapon.rof,effectiveRof:actor.primaryWeapon.rof,fireUp:actor.art.fireUp,
            rawAttached:(authoritativeWeapon as any).rules.getString("AttachedParticleSystem")||null,
            typedAttached:(authoritativeWeapon as any).attachedParticleSystem??null,
            weaponRuleIdentity:weapon===authoritativeWeapon,projectileAttached:actor.primaryWeapon.projectileRules.attachedSystem??null,
            useSparkParticles:weapon.useSparkParticles,systemId:ruleSystem?.id??null,held:ruleSystem?.holdsWhat??null,
            lifetime:ruleSystem?.lifetime??null,maxEC:ruleSystem?.particle?.maxEC??null,
            systemBehavior:ruleSystem?.behavesLike??null,particleBehavior:ruleSystem?.particle?.behavesLike??null,
            registryTypes:game.rules.aresParticleTypeRules.size};
        for(let i=0;i<35;i++)step();
        const before=sample();issue(OrderType.Attack,target.id);
        until(()=>shots.length===4,"Actual four ranked shots");
        const lastShot=sample();issue(OrderType.Stop);
        until(()=>actor.unitOrderTrait.isIdle()&&actor.attackTrait.attackState===AttackState.Idle,"Actual Stop did not settle");
        const stopped=sample();
        for(let i=0;i<70;i++)step();
        return {stock,rank,attachment,bonus,meta,before,lastShot,stopped,shots,impacts,hits,records,trace,after:sample()};
    }finally{turns.dispose();game.dispose();}
}
