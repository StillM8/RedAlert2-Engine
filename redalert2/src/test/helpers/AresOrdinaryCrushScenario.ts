import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {DeathType} from "@/game/gameobject/common/DeathType";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {resolveAresCrushDamage} from "@/extensions/ares/AresCrush";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
import type {PhobosEdition} from "@/extensions/phobos/MissionVariables";

export type CrushProfile="ordinary"|"npatch"|"phobos"|"mixed";
export type CrushMode="base"|"explicit-warhead"|"spread-warhead"|"zero-verses"|"omitted"|"zero"|"malformed"|"list"|"ranked"|"layer-reset"|"layer-same-rank"|"layer-rank-only"|"layer-zero"|"layer-malformed"|"lethal"|"negative";
export interface CrushOptions {mode:CrushMode;rank?:0|1|2;profile?:CrushProfile;}
export function runOrdinaryCrushScenario(options:CrushOptions) {
    const {mode,rank=0,profile="ordinary"}=options,np:NpatchEdition=profile==="npatch"||profile==="mixed"?"extended-169":"none",ph:PhobosEdition=profile==="phobos"||profile==="mixed"?"0.4.0.2":"none";
    const ranked=mode==="ranked"||mode.startsWith("layer-");
    let authored=ranked?"CrushDamage=20\nCrushDamage.Rookie=5\nCrushDamage.Veteran=9\nCrushDamage.Elite=13":mode==="omitted"?"":mode==="list"?"CrushDamage[]=20\nCrushDamage[]=30":"CrushDamage="+(mode==="zero"?"0":mode==="malformed"?"nonsense":mode==="lethal"?"220":mode==="negative"?"-20":"20");
    if(mode==="explicit-warhead"||mode==="spread-warhead"||mode==="zero-verses")authored+="\nCrushDamage.Warhead="+(mode==="zero-verses"?"NOHURT":mode==="spread-warhead"?"SPREAD":"BACKLASH");
    const mapOverlay=mode==="layer-reset"?"CrushDamage=30":mode==="layer-same-rank"?"CrushDamage=30\nCrushDamage.Veteran=7":mode==="layer-rank-only"?"CrushDamage.Veteran=17":mode==="layer-zero"?"CrushDamage=0":mode==="layer-malformed"?"CrushDamage=nonsense":"";
    const config=rules.clone().mergeWith(new IniFile(`[General]
VeteranRatio=1
VeteranCap=2
VeteranArmor=1
CloseEnough=0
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
    const rammer=game.world.getAllObjects().find(o=>o.name==="RAMMER")!,victim=game.world.getAllObjects().find(o=>o.name==="THORN")!,witness=game.world.getAllObjects().find(o=>o.name==="WITNESS")!;
    const tile=(o:any)=>[o.tile.rx,o.tile.ry],hp=(o:any)=>o.healthTrait.getHitPoints();
    const damages:{actor:string;amount:number;source:number|null;tick:number}[]=[],deaths:{actor:string;source:number|null;owner:string|null;crush:boolean;tick:number}[]=[],tiles:{tick:number;tile:number[]}[]=[];
    game.events.subscribe(EventType.InflictDamage,(e:any)=>{if([rammer,victim,witness].includes(e.target))damages.push({actor:e.target.name,amount:e.damageHitPoints,source:e.attacker?.obj?.id??null,tick:game.currentTick});});
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if([rammer,victim,witness].includes(e.target))deaths.push({actor:e.target.name,source:e.attackerInfo?.obj?.id??null,owner:e.attackerInfo?.player?.name??null,crush:e.target.deathType===DeathType.Crush,tick:game.currentTick});});
    const tick=()=>{if(!turns.doGameTurn(game.currentTick*turns.getTurnMillis()))throw Error("Authored crush turn refused");if(rammer.isSpawned)tiles.push({tick:game.currentTick,tile:tile(rammer)});};
    try {
        for(let i=0;i<20;i++)tick();tiles.length=0;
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
        return {profile,before,arrived,after:{crusher:{id:rammer.id,hp:hp(rammer),tile:tile(rammer),live:rammer.isSpawned&&!rammer.isDestroyed},victimDestroyed:victim.isDestroyed,witnessHp:hp(witness),witnessLive:witness.isSpawned&&!witness.isDestroyed,killed:local.getUnitsKilled?.(victim.type)??null},damages,deaths,crossed:tiles.some(x=>x.tile[0]===before.victim.tile[0]&&x.tile[1]===before.victim.tile[1]),ticks:tiles.length,hash:game.getHash(),prng:game.prng.getHash()};
    } finally {turns.dispose();game.dispose();}
}
