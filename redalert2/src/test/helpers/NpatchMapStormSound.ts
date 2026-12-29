import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {BoxedVar} from "@/util/BoxedVar";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {EventType} from "@/game/event/EventType";
import {WarheadDetonateFxHandler} from "@/engine/renderable/fx/handler/WarheadDetonateFxHandler";
import {SuperWeaponFxHandler} from "@/engine/renderable/fx/handler/SuperWeaponFxHandler";
import {LightingDirector} from "@/engine/gfx/lighting/LightingDirector";
import {Lighting} from "@/engine/Lighting";
import {SoundHandler} from "@/gui/screen/game/SoundHandler";
import {Sound} from "@/engine/sound/Sound";
import {WorldSound} from "@/engine/sound/WorldSound";
import {ChannelType} from "@/engine/sound/ChannelType";
import {EventDispatcher} from "@/util/event";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";

export const mapStormSoundCases=["map-only","layered","inherited","stock","absent","wrong-section","dual","canonical-only","disabled","multiple"] as const;
export type MapStormSoundCase=typeof mapStormSoundCases[number];
const noop=()=>{};
/** Real map-only custom SW admission through GameFactory's normal rule
 * layers, actual player's queued activation and genuine strike events.
 * The optional presentation path stops at symbolic sound-spec dispatch. */
export function runMapStormSound(mode:MapStormSoundCase,present=true){
    const edition=mode==="stock"?"none":"extended-169";
    const base=rules.clone().mergeWith(new IniFile(`[General]
LightningDeferment=3
LightningDamage=5
LightningWarhead=ProbeWH
LightningStormDuration=9
LightningHitDelay=4
LightningScatterDelay=0
LightningCellSpread=0
FlightLevel=400
[AudioVisual]
WeatherConClouds=ProbeCloud
WeatherConBolts=ProbeBolt
StormSound=GlobalIntro
LightningSounds=GlobalBolt
BuildingSlam=ProbeUnused
SellSound=ProbeUnused
BuildingGarrisonedSound=ProbeUnused
BuildingRepairedSound=ProbeUnused
SpySatActivationSound=ProbeUnused
SpySatDeactivationSound=ProbeUnused
[Animations]
1=ProbeCloud
2=ProbeBolt
[Warheads]
1=ProbeWH
[ProbeWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
CellSpread=0.5
PercentAtMax=100%
[DEPOT]
Strength=300
Armor=steel
Power=100
[SuperWeaponTypes]
0=BASE_STORM
[BASE_STORM]
Type=LightningStorm
IsPowered=no
LStormSounds=WrongOtherStorm
${mode==="layered"||mode==="inherited"?"[MAP_STORM]\nLStormSounds=BaseBolt":""}`));
    const mod=new IniFile(mode==="layered"||mode==="inherited"?"[MAP_STORM]\nLStormSounds=ModBolt":"");
    const extra=new IniFile(mode==="layered"||mode==="inherited"?"[MAP_STORM]\nLStormSounds=ExtraBolt":"");
    const graphics=art.clone().mergeWith(new IniFile("[ProbeCloud]\nRate=900\nStart=0\nEnd=1\n[ProbeBolt]\nRate=900\nStart=0\nEnd=1"));
    const legacy=mode==="map-only"||mode==="stock"||mode==="layered"?"lStOrMsOuNdS= MapBolt ":
        mode==="dual"?"LStormSounds=MapBolt\nLightning.Sounds=CanonicalBolt":
        mode==="canonical-only"?"Lightning.Sounds=CanonicalBolt":
        mode==="disabled"?"LStormSounds=<none>":
        mode==="multiple"?"LStormSounds=MapBolt,MapBoltTwo":"";
    const map=new MapFile().fromString(`[Basic]
Name=Authored map-only LightningStorm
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
0=Blue,DEPOT,256,20,20,0,None,0,0,1,Guard,0,0,0,0,0,0
1=Amber,DEPOT,256,26,23,0,None,0,0,1,Guard,0,0,0,0,0,0
[DEPOT]
SuperWeapon=MAP_STORM
[SuperWeaponTypes]
1=MAP_STORM
[MAP_STORM]
Type=LightningStorm
IsPowered=no
DisableableFromShell=no
RechargeTime=0.01
${legacy}
${mode==="wrong-section"?"[General]\nLStormSounds=WrongGeneral\n[AudioVisual]\nLStormSounds=WrongGlobal":""}`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Storm,fixture.ini,standard,yes"),()=>base);
    const humanPlayers=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    // MAP_STORM's type, list registration and provider come only from the
    // map, including the cases with lower-layer sound-only fields.
    const game=GameFactory.create(map as any,terrain,base,graphics,new IniFile(),mod,[extra],71,1,
        {gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,superWeapons:true,humanPlayers,aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",edition);
    const local=game.getPlayerByName("Blue");game.init(local);game.start();
    const target=game.world.getAllObjects().find((o:any)=>o.name==="DEPOT"&&o.owner!==local)!;
    const rulesDef=game.rules.getSuperWeapon("MAP_STORM");
    const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,local.name);
    const turns=new SoloPlayTurnManager(game,local,queue,undefined,{recordActions(){}});turns.init();
    const actions=new ActionsApi(game as any,factory,queue,local);
    const events:any[]=[],sounds:any[]=[],hashes:number[]=[],hitPoints:number[]=[],fxCalls:any[]=[];
    let active:any;
    // Observe first on the same any-event bus used by SoundHandler so each
    // actual synchronous dispatch is associated with its genuine strike.
    const unsub=game.events.subscribe((e:any)=>{
        if(e.type===EventType.SuperWeaponActivate){
            active={kind:"activate",tick:game.currentTick,owner:e.owner.name,source:e.rules?.name??null,x:e.atTile.rx,y:e.atTile.ry};
            events.push(active);
        }else if(e.type===EventType.LightningStormManifest){
            active={kind:"manifest",tick:game.currentTick,x:e.target.rx,y:e.target.ry};events.push(active);
        }else if(e.type===EventType.WarheadDetonate&&e.isLightningStrike){
            active={kind:"strike",tick:game.currentTick,owner:e.sourcePlayer?.name??null,x:e.centerTile.rx,y:e.centerTile.ry,
                position:e.position.toArray(),warhead:e.target.rules.name,authored:e.npatchLightningSounds??null,hp:target.healthTrait.getHitPoints()};
            events.push(active);
        }
    });
    let handler:SoundHandler|undefined,worldSound:WorldSound|undefined;
    let warheadFx:WarheadDetonateFxHandler|undefined,superWeaponFx:SuperWeaponFxHandler|undefined,lighting:Lighting|undefined,director:LightingDirector|undefined;
    const renderFrame=new EventDispatcher();
    if(present){
        const symbolic=new Map<string,any>();
        const resolver=new Sound(undefined as any,undefined as any,{getSpec(name:string){
            if(!symbolic.has(name))symbolic.set(name,{name,type:[],control:new Set(),volume:100,limit:0});
            return symbolic.get(name);
        }} as any,game.rules.audioVisual as any,undefined as any);
        let position:any;
        const sink={
            getSoundSpec:(id:any)=>resolver.getSoundSpec(id),
            playWithOptions(spec:any,channel:any,volume:number,_pan:number,_limit:number,loops:number){
                if(active?.kind==="manifest"||active?.kind==="strike")sounds.push({kind:active.kind,tick:game.currentTick,name:spec.name,
                    channel:ChannelType[channel],position:position?.toArray?.()??null,volume,loops,source:active.owner??null});
                return undefined;
            },play:noop
        };
        const frame=new EventDispatcher();
        worldSound=new WorldSound(sink as any,local,undefined as any,undefined as any,undefined as any,game.world as any,undefined as any,{onFrame:frame.asEvent()} as any);
        worldSound.init();
        const observed={playEffect(id:any,obj:any,owner:any,gain?:number,loopGain?:number){
            position=obj;try{return worldSound!.playEffect(id,obj,owner,gain,loopGain);}finally{position=undefined;}
        }};
        handler=new SoundHandler(game,observed,{play:noop},sink,game.events,{addSystemMessage:noop},{get:(key:string)=>key},local);
        handler.init();
        // Actual stock FX event handlers and lighting frame callbacks;
        // transient art leaves are symbolic. These paths draw independently
        // of the game PRNG and are fully absent in the detached control.
        const artSink={createTransientAnim(name:string,apply:(a:any)=>void){
            const anim={setPosition:(p:any)=>fxCalls.push({tick:game.currentTick,name,position:p.toArray()}),isAnimFinished:()=>true};
            apply(anim);return anim;
        }};
        lighting=new Lighting(game.mapLightingTrait);
        director=new LightingDirector(lighting,{onFrame:renderFrame.asEvent()},game.speed);
        director.init();
        warheadFx=new WarheadDetonateFxHandler(game as any,artSink as any);
        superWeaponFx=new SuperWeaponFxHandler(game as any,artSink as any,director as any);
        warheadFx.init();superWeaponFx.init();
    }
    const step=()=>{turns.doGameTurn(game.currentTick*turns.getTurnMillis());hashes.push(game.getHash());hitPoints.push(target.healthTrait.getHitPoints());if(present)renderFrame.dispatch("frame",game.currentTime);};
    try{
        for(let i=0;i<30;i++)step();
        const before={tick:game.currentTick,hp:target.healthTrait.getHitPoints(),hash:game.getHash(),events:events.length};
        actions.activateSuperWeapon("MAP_STORM",{rx:target.tile.rx,ry:target.tile.ry});
        for(let i=0;i<110;i++)step();
        const strikes=events.filter(e=>e.kind==="strike");
        if(!events.some(e=>e.kind==="activate")||!events.some(e=>e.kind==="manifest")||!strikes.length||target.healthTrait.getHitPoints()>=before.hp)
            throw Error("No real map storm activation/strike "+JSON.stringify({events,hp:target.healthTrait.getHitPoints()}));
        return {mode,edition,present,rule:{name:rulesDef.name,index:rulesDef.index,type:rulesDef.typeId,canonical:rulesDef.ares?.lightningSounds??null,
            aresPresent:!!rulesDef.ares,authored:rulesDef.npatchLightningSounds??null},before,events,sounds,hashes,hitPoints,fxCalls,finalHp:target.healthTrait.getHitPoints()};
    }finally{warheadFx?.dispose();superWeaponFx?.dispose();director?.dispose();lighting?.dispose();handler?.dispose();worldSound?.dispose();unsub();turns.dispose();game.dispose();}
}
