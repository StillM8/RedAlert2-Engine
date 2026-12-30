import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {DeathType} from "@/game/gameobject/common/DeathType";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {StanceType} from "@/game/gameobject/infantry/StanceType";
import {ActionsApi} from "@/game/api/ActionsApi";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {resolveAresCrushDamage} from "@/extensions/ares/AresCrush";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
import type {PhobosEdition} from "@/extensions/phobos/MissionVariables";

export type CrushProfile="ordinary"|"npatch"|"phobos"|"mixed";
export type CrushMode="base"|"explicit-warhead"|"spread-warhead"|"zero-verses"|"omitted"|"zero"|"malformed"|"list"|"ranked"|"layer-reset"|"layer-same-rank"|"layer-rank-only"|"layer-zero"|"layer-malformed"|"lethal"|"negative"|"special-deployed"|"special-harvester"|"special-cloak"|"special-convert"|"layer-special-deployer"|"layer-special-convert";
export interface CrushOptions {mode:CrushMode;rank?:0|1|2;profile?:CrushProfile;}
export function runOrdinaryCrushScenario(options:CrushOptions) {
    const {mode,rank=0,profile="ordinary"}=options,np:NpatchEdition=profile==="npatch"||profile==="mixed"?"extended-169":"none",ph:PhobosEdition=profile==="phobos"||profile==="mixed"?"0.4.0.2":"none";
    const ranked=mode==="ranked"||mode.startsWith("layer-");
    const deployVictim=mode==="special-deployed"||mode==="layer-special-deployer",harvesterCrusher=mode==="special-harvester";
    const cloakVictim=mode==="special-cloak",convertVictim=mode==="special-convert"||mode==="layer-special-convert";
    let authored=ranked?"CrushDamage=20\nCrushDamage.Rookie=5\nCrushDamage.Veteran=9\nCrushDamage.Elite=13":mode==="omitted"?"":mode==="list"?"CrushDamage[]=20\nCrushDamage[]=30":"CrushDamage="+(mode==="zero"?"0":mode==="malformed"?"nonsense":mode==="lethal"?"220":mode==="negative"?"-20":"20");
    if(mode==="explicit-warhead"||mode==="spread-warhead"||mode==="zero-verses")authored+="\nCrushDamage.Warhead="+(mode==="zero-verses"?"NOHURT":mode==="spread-warhead"?"SPREAD":"BACKLASH");
    const mapOverlay=(mode==="layer-reset"||mode.startsWith("layer-special-"))?"CrushDamage=30":mode==="layer-same-rank"?"CrushDamage=30\nCrushDamage.Veteran=7":mode==="layer-rank-only"?"CrushDamage.Veteran=17":mode==="layer-zero"?"CrushDamage=0":mode==="layer-malformed"?"CrushDamage=nonsense":"";
    const config=rules.clone().mergeWith(new IniFile(`[General]
VeteranRatio=1
VeteranCap=2
VeteranArmor=1
CloseEnough=0
CloakDelay=0.01
Degrade.Enabled=no
[VehicleTypes]
1=RAMMER
[RAMMER]
Strength=200
Cost=100
Armor=heavy
Owner=Indigo,Ochre
Speed=6
ROT=15
Sight=8
Crusher=yes
SpeedType=Track
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
Trainable=no
${harvesterCrusher?"Harvester=yes\nStorage=8":""}
[InfantryTypes]
1=THORN
2=WITNESS
[THORN]
Strength=100
Cost=100
Armor=none
Owner=Indigo,Ochre
Speed=5
Sight=6
Crushable=yes
Trainable=yes
CanPassiveAquire=no
CanRetaliate=no
SpeedType=Foot
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
${authored}
${deployVictim?"Deployer=yes":""}
${cloakVictim?"Cloakable=yes":""}
${convertVictim?"Convert.Script=WITNESS":""}
[WITNESS]
Strength=150
Cost=100
Armor=none
Owner=Indigo,Ochre
Speed=5
Sight=6
Crushable=no
CanPassiveAquire=no
CanRetaliate=no
SpeedType=Foot
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
[Warheads]
1=BACKLASH
2=SPREAD
3=NOHURT
[BACKLASH]
Verses=50%,50%,50%,50%,50%,50%,50%,50%,50%,50%,50%
[SPREAD]
Verses=50%,50%,50%,50%,50%,50%,50%,50%,50%,50%,50%
CellSpread=1.5
PercentAtMax=100%
[NOHURT]
Verses=0%,0%,0%,0%,0%,0%,0%,0%,0%,0%,0%
[Clear]
Track=100%
Foot=100%`));
    const graphics=art.clone().mergeWith(new IniFile("[RAMMER]\nVoxel=yes\n[THORN]\n[WITNESS]"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored ordinary crush damage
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
0=Blue,DEPOT,256,18,21,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,28,23,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,RAMMER,256,20,22,64,Guard,None,0,0,0,0,0,0
[Infantry]
0=Amber,THORN,256,24,22,1,Guard,0,None,${rank},0,0,0
1=Amber,WITNESS,256,24,23,1,Guard,0,None,0,0,0,0
${mapOverlay?"[THORN]\n"+mapOverlay:""}`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(config,map,np,graphics,false,ph);
    const amber=game.getPlayerByName("Amber");
    let remote:SoloPlayTurnManager|undefined,remoteApi:ActionsApi|undefined;
    if(deployVictim){
        const factory=new ActionFactory(),queue=new ActionQueue();
        new ActionFactoryReg().register(factory,game,local.name);
        remote=new SoloPlayTurnManager(game,amber,queue,undefined,{recordActions(){}});remote.init();
        remoteApi=new ActionsApi(game as any,factory,queue,amber);
    }
    const rammer=game.world.getAllObjects().find(o=>o.name==="RAMMER")!,victim=game.world.getAllObjects().find(o=>o.name==="THORN")!,witness=game.world.getAllObjects().find(o=>o.name==="WITNESS")!;
    const tile=(o:any)=>[o.tile.rx,o.tile.ry],hp=(o:any)=>o.healthTrait.getHitPoints();
    const damages:{actor:string;amount:number;source:number|null;tick:number}[]=[],deaths:{actor:string;source:number|null;owner:string|null;crush:boolean;tick:number}[]=[],tiles:{tick:number;tile:number[]}[]=[];
    game.events.subscribe(EventType.InflictDamage,(e:any)=>{if([rammer,victim,witness].includes(e.target))damages.push({actor:e.target.name,amount:e.damageHitPoints,source:e.attacker?.obj?.id??null,tick:game.currentTick});});
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if([rammer,victim,witness].includes(e.target))deaths.push({actor:e.target.name,source:e.attackerInfo?.obj?.id??null,owner:e.attackerInfo?.player?.name??null,crush:e.target.deathType===DeathType.Crush,tick:game.currentTick});});
    const deployEvents:{id:number;deployed:boolean;tick:number}[]=[],cloakEvents:{id:number;cloaked:boolean;tick:number}[]=[];
    game.events.subscribe(EventType.UnitDeployUndeploy,(e:any)=>{if(e.unit===victim)deployEvents.push({id:victim.id,deployed:!!victim.deployerTrait?.isDeployed(),tick:game.currentTick});});
    game.events.subscribe(EventType.ObjectCloakChange,(e:any)=>{if(e.target===victim)cloakEvents.push({id:victim.id,cloaked:!!victim.cloakableTrait?.isCloaked(),tick:game.currentTick});});
    const tick=(actor=turns)=>{if(!actor.doGameTurn(game.currentTick*actor.getTurnMillis()))throw Error("Authored crush turn refused");if(rammer.isSpawned)tiles.push({tick:game.currentTick,tile:tile(rammer)});};
    try {
        for(let i=0;i<20;i++)tick();
        if(deployVictim){
            if(!remote||!remoteApi||victim.owner!==amber||!victim.deployerTrait||victim.deployerTrait.isDeployed())throw Error("Wrong genuine deployment setup");
            remoteApi.orderUnits([victim.id],OrderType.DeploySelected);
            for(let i=0;i<120&&(!victim.deployerTrait.isDeployed()||deployEvents.length!==1);i++)tick(remote);
            if(!victim.deployerTrait.isDeployed()||victim.stance!==StanceType.Deployed||deployEvents.length!==1||deployEvents[0].id!==victim.id||!deployEvents[0].deployed)throw Error("Actual held victim did not deploy");
        }
        if(cloakVictim){
            for(let i=0;i<90&&!victim.cloakableTrait?.isCloaked();i++)tick();
            if(!victim.cloakableTrait?.isCloaked()||!cloakEvents.some(e=>e.id===victim.id&&e.cloaked))throw Error("Actual held victim did not cloak");
        }
        if(harvesterCrusher&&(!rammer.rules.harvester||!rammer.harvesterTrait))throw Error("Actual held tracked harvester missing");
        if(convertVictim&&(!victim.aresConvertTrait||victim.rules.aresAntaresType?.convert.script!=="WITNESS"))throw Error("Actual held scripted-conversion trait missing");
        const special={
            deployed:victim.deployerTrait?.isDeployed()===true,stance:victim.stance,
            deployedEvents:deployEvents.slice(),cloaked:victim.cloakableTrait?.isCloaked()===true,cloakEvents:cloakEvents.slice(),
            harvester:!!rammer.harvesterTrait&&rammer.rules.harvester===true,
            convert:!!victim.aresConvertTrait&&victim.rules.aresAntaresType?.convert.script==="WITNESS",
        };
        tiles.length=0;
        if(!rammer?.isSpawned||!victim?.isSpawned||!witness?.isSpawned||!rammer.crusher||rammer.zone!==ZoneType.Ground||victim.zone!==ZoneType.Ground||victim.veteranLevel!==rank)throw Error("Wrong real crush/rank setup");
        const before={crusher:{id:rammer.id,hp:hp(rammer),tile:tile(rammer)},victim:{id:victim.id,hp:hp(victim),tile:tile(victim),rank:victim.veteranLevel,parsed:resolveAresCrushDamage(victim.rules,victim.veteranLevel),allRanks:victim.rules.aresUnit?.crush?.damage??null},witness:{id:witness.id,hp:hp(witness)},killed:local.getUnitsKilled?.(victim.type)??null};
        // First ordinary coordinate Move deliberately requests the occupied
        // crushable victim cell. Then a separate ordinary Move proves the
        // same living crusher can leave that cell and settle normally.
        actions.orderUnits([rammer.id],OrderType.Move,24,22);
        for(let i=0;i<300&&(!victim.isDestroyed||rammer.moveTrait.isMoving()||rammer.unitOrderTrait.hasTasks());i++)tick();
        if(!victim.isDestroyed||!rammer.isSpawned||rammer.moveTrait.isMoving()||rammer.unitOrderTrait.hasTasks()||tile(rammer).join(",")!=="24,22")throw Error("Actual ordinary crush movement did not settle");
        const arrived={tick:game.currentTick,tile:tile(rammer),hp:hp(rammer)};
        actions.orderUnits([rammer.id],OrderType.Move,26,22);
        tick();
        for(let i=0;i<160&&(rammer.moveTrait.isMoving()||rammer.unitOrderTrait.hasTasks());i++)tick();
        if(!rammer.isSpawned||rammer.moveTrait.isMoving()||rammer.unitOrderTrait.hasTasks()||tile(rammer).join(",")!=="26,22")throw Error("Actual ordinary follow-up movement did not settle");
        for(let i=0;i<8;i++)tick();
        return {profile,special,before,arrived,after:{crusher:{id:rammer.id,hp:hp(rammer),tile:tile(rammer),live:rammer.isSpawned&&!rammer.isDestroyed},victimDestroyed:victim.isDestroyed,witnessHp:hp(witness),witnessLive:witness.isSpawned&&!witness.isDestroyed,killed:local.getUnitsKilled?.(victim.type)??null},damages,deaths,crossed:tiles.some(x=>x.tile[0]===before.victim.tile[0]&&x.tile[1]===before.victim.tile[1]),ticks:tiles.length,hash:game.getHash(),prng:game.prng.getHash()};
    } finally {remote?.dispose();turns.dispose();game.dispose();}
}
