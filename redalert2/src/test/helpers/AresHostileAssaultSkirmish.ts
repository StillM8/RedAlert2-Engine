import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { OrderType } from "@/game/order/OrderType";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { ActionsApi } from "@/game/api/ActionsApi";
import { EventsApi, ApiEventType } from "@/game/api/EventsApi";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { captureWorldState, restoreWorldState } from "@/game/state/WorldStateSnapshot";
import { captureExtensionState, restoreExtensionState } from "@/game/state/ExtensionStateSnapshot";
import { rules,art,solidOverlayPack } from "./AuthoredRelayContent";
import { startAuthoredNpatchSkirmish } from "./AuthoredNpatchSkirmish";

export const hostileAssaultCases=["equal","higher","default","lower","negative","unflagged","empty",
    "own","allied","neutral","raidable","full","race-evacuate","dual"] as const;
type Mode=typeof hostileAssaultCases[number];
export const successfulAssaults=new Set<Mode>(["equal","higher","default","neutral","raidable","full"]);

export function hostileAssaultSkirmish(mode:Mode){
    const cfg=rules.clone(),graphics=art.clone();
    const targetLevel=mode==="default"?0:mode==="negative"?-1:3;
    const actorLevel=mode==="default"?0:mode==="equal"?3:mode==="lower"?2:15;
    const owner=mode==="neutral"?"Neutral":mode==="raidable"?"Amber":"Blue";
    const actorOwner=mode==="own"?"Blue":"Amber";
    cfg.mergeWith(new IniFile(`[BuildingTypes]
1=SHELTER
[SHELTER]
Strength=300
Sight=6
Armor=steel
Owner=Indigo,Ochre
CanBeOccupied=yes
MaxNumberOccupants=${mode==="full"?2:3}
CanPassiveAquire=no
CanRetaliate=no
CanBeOccupiedBy=SENTRY
${mode==="default"?"":"Assaulter.Level="+targetLevel}
${mode==="raidable"?"Bunker.Raidable=yes":""}
[InfantryTypes]
1=SENTRY
2=RAIDER
[SENTRY]
Strength=100
Armor=steel
Sight=4
Speed=6
Cost=100
Points=12
Owner=Indigo,Ochre
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
MovementZone=Infantry
Occupier=yes
OccupyWeapon=FixtureShot
CanPassiveAquire=no
CanRetaliate=no
[RAIDER]
Strength=100
Armor=steel
Sight=12
Speed=6
Cost=300
Trainable=yes
Owner=Indigo,Ochre
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
MovementZone=Infantry
Occupier=${mode==="dual"?"yes":"no"}
Assaulter=${mode==="unflagged"?"no":"yes"}
${mode==="default"?"":"Assaulter.Level="+actorLevel}
Primary=FixtureShot
CanPassiveAquire=no
CanRetaliate=no
[FixtureShot]
Damage=1
ROF=3000
Range=1
Speed=100
Projectile=FixtureInstant
Warhead=DAMAGE
[FixtureInstant]
Inviso=yes
AG=yes
AA=no`));
    graphics.mergeWith(new IniFile("[SHELTER]\nFoundation=1x1\n[SENTRY]\n[RAIDER]"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored hostile garrison assault
MultiplayerOnly=yes
[Map]
Size=0,0,42,42
LocalSize=2,3,37,36
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=26018
1=41039
${mode==="allied"?"2=38019":""}
[Structures]
0=Blue,DEPOT,256,21,30,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,39,33,0,None,0,0,1,Guard,0,0,0,0,0
2=${owner},SHELTER,256,26,25,0,None,0,0,1,Guard,0,0,0,0,0
${mode==="allied"?"3=Azure,DEPOT,256,21,35,0,None,0,0,1,Guard,0,0,0,0,0":""}
[Infantry]
0=Blue,SENTRY,256,24,25,1,Guard,0,None,0,0,0,0
1=Blue,SENTRY,256,26,27,1,Guard,0,None,0,0,0,0
2=${actorOwner},RAIDER,256,${mode==="race-evacuate"?"32,25":"28,27"},1,Guard,0,None,0,0,0,0`);
    const {game,local:blue,actions:blueApi,turns:blueTurns}=startAuthoredNpatchSkirmish(cfg,map,"none",graphics,mode==="allied");
    const amber=game.getPlayerByName("Amber");
    if(mode==="allied")game.alliances.forceAlliance(blue,amber); // third house remains hostile
    const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,amber.name);
    const amberTurns=new SoloPlayTurnManager(game,amber,queue,undefined,{recordActions(){}});amberTurns.init();
    const amberApi=new ActionsApi(game as any,factory,queue,amber);
    const initialOwner=(game.world.getAllObjects().find(o=>o.name==="SHELTER") as any).owner;
    const host=initialOwner.getOwnedObjects(true).find((o:any)=>o.name==="SHELTER") as any;
    const sentries=blue.getOwnedObjects(true).filter(o=>o.name==="SENTRY").sort((a,b)=>a.id-b.id) as any[];
    const actorPlayer=actorOwner==="Blue"?blue:amber,actor=actorPlayer.getOwnedObjects(true).find(o=>o.name==="RAIDER") as any;
    const actorApi=actorPlayer===blue?blueApi:amberApi;
    const events=new EventsApi(game.events);
    const observed:any[]=[];
    events.subscribe(ApiEventType.ObjectDestroy,e=>{
        if(e.type===ApiEventType.ObjectDestroy)observed.push({target:Number(e.target),attacker:e.attackerInfo?{
            player:e.attackerInfo.playerName,obj:e.attackerInfo.objId===undefined?null:Number(e.attackerInfo.objId),weapon:e.attackerInfo.weaponName??null}:null,
            tick:game.currentTick});
    });
    const readUnit=(u:any)=>({id:u.id,owner:u.owner.name,spawned:u.isSpawned,limbo:!!u.limboData,
        owned:u.owner.getOwnedObjects(true).includes(u),destroyed:u.isDestroyed,disposed:u.isDisposed,hp:u.healthTrait.getHitPoints(),tile:[u.tile.rx,u.tile.ry]});
    const stats=()=>[blue,amber].map(p=>({kills:p.getUnitsKilled(),lost:p.getUnitsLost(),score:p.score,credits:p.credits}));
    const read=()=>({tick:game.currentTick,hostOwner:host.owner.name,neutral:host.owner.isNeutral,hostHP:host.healthTrait.getHitPoints(),
        temporary:host.garrisonTrait.isTemporarilyOccupied(),roster:host.garrisonTrait.getOccupantsInEntryOrder().map((u:any)=>u.id),
        actor:readUnit(actor),victims:sentries.map(readUnit),stats:stats(),outside:!game.map.tileOccupation.isTileOccupiedBy(actor.tile,host)});
    const tick=(player=blue)=>{const t=player===blue?blueTurns:amberTurns;t.doGameTurn(game.currentTick*t.getTurnMillis());};
    const enter=(u:any)=>{blueApi.orderUnits([u.id],OrderType.Occupy,host.id);for(let i=0;i<150&&u.isSpawned;i++)tick();for(let i=0;i<5;i++)tick();};
    const active=()=>((actor.unitOrderTrait.captureState() as any).tasks as any[]).find(t=>t.kind==="ares-assault-garrison");
    try{
        for(let i=0;i<5;i++)tick();
        const before=read();
        if(mode!=="empty")for(const u of sentries)enter(u);
        const occupied=read();
        actorApi.orderUnits([actor.id],OrderType.Occupy,host.id);
        let activeTask:any=null,activeError:string|null=null,activeUnchanged=false;
        for(let i=0;i<15&&!active();i++)tick(actorPlayer);
        activeTask=active()??null;
        if(activeTask){
            const state=actor.unitOrderTrait.captureState(),hash=game.getHash();
            try{actor.unitOrderTrait.restoreState(state,{strict:true,game,resolveObjectById:(id:number)=>game.getObjectById(id)});}
            catch(e){activeError=String(e);activeUnchanged=game.getHash()===hash&&JSON.stringify(actor.unitOrderTrait.captureState())===JSON.stringify(state);}
        }
        if(mode==="race-evacuate"){
            blueApi.orderUnits([host.id],OrderType.DeploySelected);tick();
        }
        if(successfulAssaults.has(mode)||mode==="race-evacuate"){
            for(let i=0;i<180&&(actor.unitOrderTrait.hasTasks()||host.garrisonTrait.getOccupantCount()>0);i++)tick(actorPlayer);
        }else{
            // Observe the denied command on the actual world, including any
            // existing generic fallback approach. Stop that unrelated task
            // before the settled-checkpoint qualification.
            for(let i=0;i<45;i++)tick(actorPlayer);
            actorApi.orderUnits([actor.id],OrderType.Stop);for(let i=0;i<40&&actor.unitOrderTrait.hasTasks();i++)tick(actorPlayer);
        }
        for(let i=0;i<10;i++)tick(actorPlayer);
        const after=read(),settled=!actor.unitOrderTrait.hasTasks();
        const afterSnapshot=captureWorldState(game);
        const savedRoster=(afterSnapshot.objects.find(o=>o.id===host.id)?.traits.find(t=>t.key==="GarrisonTrait")?.state as any)?.occupantObjectIds;
        const savedLimbo=afterSnapshot.limboObjects.filter(o=>sentries.some(u=>u.id===o.id)).map(o=>o.id);
        // Keep the denied occupied state evidence intact. Its separately
        // reproduced pre-existing dynamic garrison weapon restore error is
        // outside assault scope. Evacuate normally before the strict settled
        // world checkpoint in these controls.
        let cleanup:any=null;
        if(after.roster.length){
            blueApi.orderUnits([host.id],OrderType.DeploySelected);tick();
            for(let i=0;i<150&&(host.garrisonTrait.getOccupantCount()>0||sentries.some(u=>u.unitOrderTrait.hasTasks()));i++)tick();
            for(let i=0;i<5;i++)tick();
            cleanup=read();
        }
        // Restore only a settled checkpoint; the unclassified active entry
        // graph is deliberately rejected rather than silently dropped.
        let restored=false,restoreError:string|null=null;
        if(settled){
            const state=JSON.parse(JSON.stringify({world:captureWorldState(game),extension:captureExtensionState(game)})),hash=game.getHash();
            try{
                restoreWorldState(game,state.world,{strict:true,unspawnObject:o=>game.restoreUnspawnedObject(o),spawnObject:(o,t)=>game.restoreSpawnedObject(o,t)});
                restoreExtensionState(game,state.extension,{strict:true,superWeaponWorld:game});
                restored=game.getHash()===hash;
            }catch(e){restoreError=String(e);}
        }
        return {before,occupied,after,savedRoster,savedLimbo,cleanup,settled,restored,restoreError,active:activeTask?.kind??null,activeTarget:activeTask?.targetId??null,target:host.id,
            activeError,activeUnchanged,observed,actorLevel:actor.rules.aresUnit?.assaulterLevel??0,targetLevel:host.rules.aresUnit?.assaulterLevel??0,flag:actor.rules.assaulter};
    }finally{events.dispose();amberTurns.dispose();blueTurns.dispose();game.dispose();}
}
