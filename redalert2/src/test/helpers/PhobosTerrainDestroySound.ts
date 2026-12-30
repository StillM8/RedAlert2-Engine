import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {EventType} from "@/game/event/EventType";
import {OrderType} from "@/game/order/OrderType";
import {SoundHandler} from "@/gui/screen/game/SoundHandler";
import {Sound} from "@/engine/sound/Sound";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";

export type TerrainSoundCase = "ordinary"|"stock"|"mixed"|"unset"|"none"|"nonlethal"|"crumbling"|"animated"|"direct-removal"|"flammable"|"malformed-crumble"|"malformed-flammable"|"repeated-crumble"|"repeated-flammable";
const cue="AuthoredTerrainDestroyed";
export function terrainDestroySoundBattle(mode:TerrainSoundCase){
    const cfg=rules.clone().mergeWith(new IniFile(`[General]
CloseEnough=0
[AudioVisual]
DestroySound=WrongGlobalCue
[DEPOT]
Sight=15
Strength=500
[TerrainTypes]
0=GROVE
1=ROCK
[GROVE]
Strength=${mode==="nonlethal"?300:25}
SnowOccupationBits=7
TemperateOccupationBits=7
${mode==="unset"?"":mode==="none"?"DestroySound=<none>":"DestroySound="+cue}
${mode==="crumbling"?"HasCrumblingFrames=yes":mode==="malformed-crumble"?"HasCrumblingFrames=Ycustom":mode==="repeated-crumble"?"HasCrumblingFrames[]=no\nHasCrumblingFrames[]=yes":""}
${mode==="flammable"?"IsFlammable=yes":mode==="malformed-flammable"?"IsFlammable=ambiguous":mode==="repeated-flammable"?"IsFlammable[]=no\nIsFlammable[]=yes":""}
IsAnimated=${mode==="animated"?"yes":"no"}
[ROCK]
Strength=300
SnowOccupationBits=7
TemperateOccupationBits=7
DestroySound=OtherTerrainCue
[VehicleTypes]
1=DRIVER
[DRIVER]
Strength=200
Cost=100
Owner=Indigo,Ochre
Speed=6
ROT=10
Sight=12
SpeedType=Track
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
Primary=Probe
[Probe]
Damage=25
ROF=300
Range=10
Projectile=Flash
Warhead=DAMAGE
FireOnce=yes
[Flash]
Inviso=yes
AG=yes
[DAMAGE]
Wood=yes
Wall=yes
CellSpread=0
[Clear]
Wheel=100%
Track=100%
Foot=100%`));
    const graphics=art.clone().mergeWith(new IniFile("[DRIVER]\nVoxel=yes\n[GROVE]\n[ROCK]"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored terrain destruction cue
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
1=36036
[Structures]
0=Blue,DEPOT,256,20,20,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
[Terrain]
22022=GROVE
24026=ROCK
[Units]
0=Blue,DRIVER,256,19,22,0,Guard,None,0,0,0,0,0
`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,mode==="mixed"?"extended-169":"none",graphics,false,mode==="stock"?"none":"0.4.0.2");
    const amber=game.getPlayerByName("Amber");
    const actor=local.getOwnedObjects().find(o=>o.name==="DRIVER")!;
    const grove=game.world.getAllObjects().find(o=>o.isTerrain()&&o.name==="GROVE")!;
    const rock=game.world.getAllObjects().find(o=>o.isTerrain()&&o.name==="ROCK")!;
    if(!actor||!grove||!rock)throw Error("Authored terrain scenario missing real subjects");
    const point=(p:any)=>[p.x,p.y,p.z];
    const beforePoint=point(grove.position.worldPosition);
    const relevant=(id:string)=>[cue,"OtherTerrainCue","WrongGlobalCue","<none>","none"].includes(id);
    const handlers:SoundHandler[]=[];
    const spatial:{listener:string;id:string;point:number[];tick:number;owner:string|null}[]=[];
    const nonspatial:{listener:string;id:string}[]=[];
    const shots:{source:number;name:string;tick:number}[]=[];
    const deaths:{id:number;tick:number;source:number|null;weapon:string|null;ordinary:boolean;spawned:boolean;destroyed:boolean;hp:number}[]=[];
    const read=(o:any)=>({id:o.id,hp:o.healthTrait.getHitPoints(),present:game.world.hasObjectId(o.id),spawned:o.isSpawned,destroyed:o.isDestroyed});
    for(const listener of [local,amber]){
        // Resolve authored symbolic sound IDs only. No audio asset, device,
        // sample bytes, playback, or synthesized sound is accessed.
        const resolver=new Sound(undefined as any,undefined as any,{getSpec:(name:string)=>({name})} as any,game.rules.audioVisual as any,undefined as any);
        const handler=new SoundHandler(game,{playEffect:(id:string,target:any,owner:any)=>{
            // Observe only the named authored terrain probes; unrelated
            // stock sound keys may be unconfigured in this synthetic map.
            if(relevant(id))spatial.push({listener:listener.name,id:resolver.getSoundSpec(id)!.name,point:point(target.position?.worldPosition??target),tick:game.currentTick,owner:owner?.name??null});
        }},{play:(id:string)=>nonspatial.push({listener:listener.name,id})},
            {play:(id:string)=>nonspatial.push({listener:listener.name,id})},game.events,{}, {},listener);
        handler.init();handlers.push(handler);
    }
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===actor)shots.push({source:actor.id,name:e.weapon.name,tick:game.currentTick});});
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target===grove)deaths.push({id:grove.id,tick:game.currentTick,
        source:e.attackerInfo?.obj?.id??null,weapon:e.attackerInfo?.weapon?.name??null,ordinary:e.attackerInfo?.ordinaryProjectileImpact===true,
        spawned:grove.isSpawned,destroyed:grove.isDestroyed,hp:grove.healthTrait.getHitPoints()});});
    const step=(n=1)=>{while(n-->0)if(!turns.doGameTurn(game.currentTick*turns.getTurnMillis()))throw Error("Terrain sound turn failed");};
    try{
        step(5);
        const before={tick:game.currentTick,grove:read(grove),rock:read(rock),point:beforePoint};
        if(mode==="direct-removal")game.destroyObject(grove);
        else actions.orderUnits([actor.id],OrderType.ForceAttack,grove.id);
        step(100);
        const after={tick:game.currentTick,grove:read(grove),rock:read(rock),hash:game.getHash(),
            credits:[local.credits,amber.credits],scores:[local.score,amber.score]};
        return {flags:{crumble:grove.rules.ini.get("HasCrumblingFrames"),flammable:grove.rules.ini.get("IsFlammable")},before,after,actorId:actor.id,shots,deaths,spatial:spatial.filter(s=>relevant(s.id)),nonspatial:nonspatial.filter(s=>relevant(s.id))};
    }finally{for(const handler of handlers)handler.dispose();turns.dispose();game.dispose();}
}
