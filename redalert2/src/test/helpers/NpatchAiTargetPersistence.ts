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
import {BuiltInBotAdapter} from "@/game/ai/thirdpartbot/builtIn/BuiltInBotAdapter";
import {AiDifficulty} from "@/game/gameopts/GameOpts";
import {BoxedVar} from "@/util/BoxedVar";
import {OrderType} from "@/game/order/OrderType";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
export type PersistenceKind="tower"|"prism"|"mobile"|"mobile-retaliate";
export function runAiTargetPersistence(stock=false,kind:PersistenceKind="tower"){
    const mobile=kind.startsWith("mobile"),prism=kind==="prism",retaliateOnly=kind==="mobile-retaliate";
    const cfg=rules.clone().mergeWith(new IniFile(`[General]
NormalTargetingDelay=1
GuardAreaTargetingDelay=1
${prism?"PrismType=WATCH\nPrismSupportMax=3\nPrismSupportDelay=20\nPrismSupportModifier=150%":""}
[DEPOT]
Strength=4000
TechLevel=-1
ConstructionYard=yes
Factory=BuildingType
Sight=15
[BuildingTypes]
1=WATCH
[WATCH]
Strength=3000
Armor=steel
Owner=Indigo,Ochre
TechLevel=-1
Sight=12
Primary=GUARDPING
IsBaseDefense=yes
Turret=no
Powered=no
CanPassiveAquire=yes
CanRetaliate=yes
[VehicleTypes]
1=CHALLENGER
2=RESPONDER
[VAN]
Strength=1000
Armor=steel
Owner=Indigo,Ochre
TechLevel=-1
Speed=6
ROT=15
Sight=12
Passengers=2
SizeLimit=2
OpenTopped=yes
TrainPassengers=yes
Turret=yes
CanPassiveAquire=no
CanRetaliate=no
[CHALLENGER]
Strength=${mobile?320:1000}
Armor=steel
Owner=Indigo,Ochre
TechLevel=-1
Speed=8
ROT=15
Sight=12
Primary=CHALLENGEPING
Turret=yes
ThreatPosed=10
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
[RESPONDER]
Strength=3000
Armor=steel
Owner=Indigo,Ochre
TechLevel=-1
Speed=3
ROT=15
Sight=12
Primary=GUARDPING
Turret=yes
IsSelectableCombatant=yes
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=${retaliateOnly?"no":"yes"}
CanRetaliate=yes
[InfantryTypes]
1=RIDER
[RIDER]
Strength=100
Armor=steel
Owner=Indigo,Ochre
TechLevel=-1
Size=1
Speed=6
Sight=6
Primary=RIDERPING
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
[CombatDamage]
OpenToppedDamageMultiplier=1
OpenToppedRangeBonus=1
[GUARDPING]
Damage=20
ROF=8
Range=6
Speed=100
Projectile=MARK
Warhead=PING
[CHALLENGEPING]
Damage=5
ROF=5
Range=6
Speed=100
Projectile=MARK
Warhead=PING
[RIDERPING]
Damage=4
ROF=6
Range=5
Speed=100
Projectile=MARK
Warhead=PING
[MARK]
Inviso=yes
AG=yes
AA=no
[Warheads]
1=PING
[PING]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
AffectsOwner=no
AffectsAllies=no
PreventScatter=yes
[Clear]
Foot=100%
Track=100%
Wheel=100%`));
    const graphics=art.clone().mergeWith(new IniFile("[WATCH]\nFoundation=1x1\nFireUp=20\n[CHALLENGER]\nVoxel=yes\n[RESPONDER]\nVoxel=yes\n[RIDER]"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored AI target persistence
MultiplayerOnly=yes
[Map]
Size=0,0,32,32
LocalSize=2,3,27,26
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=19019
1=34034
[Structures]
0=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Spawn2,DEPOT,256,34,30,0,None,0,0,1,Guard,0,0,0,0,0
${mobile?"":"2=Spawn2,WATCH,256,28,24,0,None,0,0,1,Guard,0,0,0,0,0"}
[Units]
${mobile?`0=Blue,CHALLENGER,256,24,22,64,Guard,None,0,0,0,0,0,0
1=Blue,CHALLENGER,256,24,26,64,Guard,None,0,0,0,0,0,0
2=Spawn2,RESPONDER,256,28,24,192,Guard,None,0,0,0,0,0,0`:`0=Blue,VAN,256,20,24,64,Guard,None,0,0,0,0,0,0
1=Blue,CHALLENGER,256,20,28,64,Guard,None,0,0,0,0,0,0`}
${mobile?"":`[Infantry]
0=Blue,RIDER,256,19,24,1,Guard,0,None,0,0,0,0,0
1=Blue,RIDER,256,20,23,1,Guard,0,None,0,0,0,0,0`}
`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Persistence fixture,fixture.ini,standard,yes"),()=>cfg);
    const aiPlayers=[{countryId:1,colorId:1,startPos:1,teamId:1,difficulty:AiDifficulty.Brutal}];
    const game=GameFactory.create(map as any,terrain,cfg,graphics,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:0,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,
            superWeapons:false,humanPlayers:[{name:"Blue",countryId:0,colorId:0,startPos:0,teamId:0}],aiPlayers} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",stock?"none":"extended-169");
    const local=game.getPlayerByName("Blue"),bot=game.getPlayerByName(game.getAiPlayerName(aiPlayers[0]));
    game.init(local);game.start();
    const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,local.name);
    const records:any[]=[];
    const turns=new SoloPlayTurnManager(game,local,queue,undefined,{recordActions(tick,actions){
        records.push(...actions.map(a=>({tick,who:a.player.name,type:(a as any).actionType,print:a.print(),bytes:Array.from(a.serialize())})));
    }});turns.init();
    const api=new ActionsApi(game as any,factory,queue,local);
    const challengers=local.getOwnedObjects().filter(o=>o.name==="CHALLENGER"),
        a=mobile?challengers[0]:local.getOwnedObjects().find(o=>o.name==="VAN")!,
        b=mobile?challengers[1]:challengers[0],riders=local.getOwnedObjects().filter(o=>o.name==="RIDER"),
        defender=bot.getOwnedObjects().find(o=>o.name===(mobile?"RESPONDER":"WATCH"))!;
    const ids={a:a.id,b:b.id,defender:defender.id,riders:riders.map(r=>r.id)};
    const members=[a,b,defender],fires:any[]=[],hits:any[]=[],deaths:any[]=[];
    const id=(o:any)=>o?.id??null;
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{
        if(!members.includes(e.gameObject))return;
        const actor=e.gameObject,proxy=actor.openToppedTrait?.isPassengerWeapon(e.weapon)??false;
        fires.push({tick:game.currentTick,source:actor.id,owner:actor.owner.name,
            target:actor.attackTrait.captureState().currentTargetId,weapon:e.weapon.rules.name,proxy,
            passenger:proxy?id(actor.openToppedTrait.getPassenger()):null,
            roster:proxy?actor.transportTrait.units.map((o:any)=>o.id):[]});
    });
    game.events.subscribe(EventType.InflictDamage,(e:any)=>{
        if(members.includes(e.target)&&members.includes(e.attacker?.obj))
            hits.push({tick:game.currentTick,source:id(e.attacker.obj),target:e.target.id,damage:e.damageHitPoints,weapon:e.attacker.weapon?.rules.name??null});
    });
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(members.includes(e.target))deaths.push({tick:game.currentTick,id:e.target.id,killer:e.attackerInfo?.obj?.id??null});});
    const sample=()=>{
        const t=defender.unitOrderTrait.getCurrentTask(),state:any=t?.getDeterministicState(),wait=state?.children?.find?.((c:any)=>c.type==="wait-ticks");
        return {tick:game.currentTick,hash:game.getHash(),prng:game.prng.getHash(),target:defender.attackTrait.captureState().currentTargetId,
            retaliate:defender.attackTrait.captureState().retaliateTargetId,state:defender.attackTrait.attackState,
            task:t?.constructor.name??null,taskState:state??null,wait:wait?.ticks??null,cancellable:wait?.cancellable??null,
            cooldown:defender.primaryWeapon.getCooldownTicks(),prism:defender.prismSupportTrait?.captureState()??null,
            units:members.map(o=>({id:o.id,owner:o.owner.name,at:o.tile?[o.tile.rx,o.tile.ry]:null,hp:o.healthTrait.getHitPoints(),spawned:o.isSpawned,
                task:o.unitOrderTrait?.getCurrentTask()?.constructor.name??null})),
            held:a.transportTrait?.units.map((o:any)=>o.id)??[],armed:a.openToppedTrait?.getArmedPassengerCount()??0,
            riders:riders.map(o=>({id:o.id,spawned:o.isSpawned,limbo:!!o.limboData})),fires:fires.length,hits:hits.length};
    };
    const trace:ReturnType<typeof sample>[]=[];
    const step=()=>{turns.doGameTurn(game.currentTick*turns.getTurnMillis());trace.push(sample());};
    const until=(p:()=>boolean,label:string,limit=300)=>{for(let i=0;i<limit&&!p();i++)step();if(!p())throw Error(label+" "+JSON.stringify(sample()));};
    const dispatch=(targets:number[],order:OrderType,x?:number,y?:number)=>{
        api.orderUnits(targets,order,x,y);
        // Canonical wire roundtrip of each actual user input.
        for(const out of queue.dequeueAll()){
            const input=factory.create((out as any).actionType);input.unserialize(out.serialize());queue.push(input);
        }
    };
    try{
        const meta={adapter:(game.botManager as any).bots.get(bot) instanceof BuiltInBotAdapter,ai:bot.isAi,human:!local.isAi,
            aOwner:a.owner.name,bOwner:b.owner.name,defenderOwner:defender.owner.name,building:defender.isBuilding(),unit:defender.isVehicle(),
            passive:defender.rules.canPassiveAquire,retaliate:defender.rules.canRetaliate,fireUp:defender.art.fireUp,prism:!!defender.prismSupportTrait,open:!!a.openToppedTrait,ordinary:!defender.rules.spawned};
        for(let i=0;i<(mobile?10:35);i++)step();
        let boarded:ReturnType<typeof sample>|null=null;
        if(!mobile){
            dispatch(ids.riders,OrderType.EnterTransport,a.id);
            until(()=>a.transportTrait.units.length===2&&a.openToppedTrait.getArmedPassengerCount()===2,"Genuine boarding and proxy arm");
            boarded=sample();
        }
        const attackAt=game.currentTick;
        dispatch(mobile?[a.id,b.id]:[a.id],OrderType.Attack,defender.id);
        until(()=>fires.filter(f=>f.source===defender.id&&f.tick>=attackAt).length>=3,"Defender never completed three actual shots",300);
        const sustained=sample();
        const original=defender.attackTrait.captureState().currentTargetId;
        const withdrawing=original===b.id?b:a,other=withdrawing===a?b:a;
        const phaseAt=game.currentTick;
        if(mobile){
            until(()=>withdrawing.isDestroyed,"Actual initially targeted unit destruction",300);
        }else{
            dispatch([withdrawing.id],OrderType.Move,17,24);
            dispatch([other.id],OrderType.Attack,defender.id);
            until(()=>withdrawing.tile.rx<=19,"Actual initial target withdrawal",300);
        }
        const withdrawn=sample();
        until(()=>fires.some(f=>f.source===defender.id&&f.target===other.id&&f.tick>=phaseAt),"No genuine reacquired fire",300);
        for(let i=0;i<40;i++)step();
        return {stock,kind,ids,meta,boarded,attackAt,sustained,original,other:other.id,withdrawing:withdrawing.id,phaseAt,withdrawn,
            trace,fires,hits,deaths,records,after:sample()};
    }finally{turns.dispose();game.dispose();}
}
