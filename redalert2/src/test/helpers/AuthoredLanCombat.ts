// A purely authored, fictional game-content acceptance fixture. No installed
// sprites, audio, retail data or physical combat models are involved.
import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { VirtualFile } from "@/data/vfs/VirtualFile";
import { MapDigest } from "@/engine/MapDigest";
import { TerrainType } from "@/engine/type/TerrainType";
import { GameFactory } from "@/game/GameFactory";
import { GameModes } from "@/game/ini/GameModes";
import { BoxedVar } from "@/util/BoxedVar";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { ActionsApi } from "@/game/api/ActionsApi";
import { OrderType } from "@/game/order/OrderType";
import { EventType } from "@/game/event/EventType";
import { GameStatus } from "@/game/Game";
import { CombatantUi } from "@/gui/screen/game/CombatantUi";
import { CombatantSidebarModel } from "@/gui/screen/game/component/hud/viewmodel/CombatantSidebarModel";
import { EventDispatcher } from "@/util/event";
import { uint8ArrayToBase64String } from "@/util/string";
import { rules,art,solidOverlayPack } from "./AuthoredRelayContent";

export const combatProducts=["RANGER","TRACKER","SKIFF","WING"] as const;
export const combatPrices={RANGER:100,TRACKER:220,SKIFF:240,WING:300};
const config=rules.clone().mergeWith(new IniFile(`[General]
BuildSpeed=0.12
MaximumQueuedObjects=8
PadAircraft=WING
FlightLevel=256
RepairStep=10
RepairPercent=20%
URepairRate=0.02
[DEPOT]
Strength=180
Armor=wood
Factory=InfantryType
Power=200
Sight=15
TechLevel=-1
[MECHANIC]
TechLevel=-1
[VAN]
TechLevel=-1
Strength=100
Sight=10
[BuildingTypes]
1=GARAGE
2=YARD
3=FIELD
4=DOCK
[GARAGE]
Owner=Indigo,Ochre
Strength=200
Armor=steel
Factory=UnitType
WeaponsFactory=yes
Sight=12
TechLevel=-1
[YARD]
Owner=Indigo,Ochre
Strength=200
Armor=steel
Factory=UnitType
Naval=yes
WaterBound=yes
Sight=12
TechLevel=-1
[FIELD]
Owner=Indigo,Ochre
Strength=200
Armor=steel
Factory=AircraftType
Helipad=yes
NumberOfDocks=1
Sight=12
TechLevel=-1
[DOCK]
Owner=Indigo,Ochre
Strength=180
Armor=steel
UnitRepair=yes
NumberOfDocks=1
Naval=yes
WaterBound=yes
Sight=12
TechLevel=-1
[InfantryTypes]
1=RANGER
[RANGER]
Owner=Indigo,Ochre
Strength=100
Cost=100
Armor=none
Speed=6
Sight=15
TechLevel=1
Prerequisite=DEPOT
MovementZone=Infantry
SpeedType=Foot
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
Trainable=no
Primary=SmallTap
[VehicleTypes]
1=TRACKER
2=SKIFF
[TRACKER]
Owner=Indigo,Ochre
Strength=180
Cost=220
Armor=heavy
Speed=6
ROT=15
Sight=15
TechLevel=1
Prerequisite=GARAGE
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
Trainable=no
Primary=GroundTap
Turret=yes
[SKIFF]
Owner=Indigo,Ochre
Strength=160
Cost=240
Armor=steel
Speed=8
ROT=15
Sight=15
TechLevel=1
Prerequisite=YARD
Naval=yes
MovementZone=Water
SpeedType=Float
Locomotor={2BEA74E1-7CCA-11d3-BE14-00104B62A16C}
CanPassiveAquire=no
CanRetaliate=no
Trainable=no
Dock=DOCK
Primary=SeaTap
Turret=yes
[AircraftTypes]
0=WING
[WING]
Owner=Indigo,Ochre
Strength=100
Cost=300
Armor=light
TechLevel=1
Prerequisite=FIELD
Speed=12
ROT=15
Sight=15
MovementZone=Fly
SpeedType=Winged
Locomotor={4A582746-9839-11d1-B709-00A024DDAFD1}
Landable=yes
AirportBound=yes
Fighter=yes
Dock=FIELD
FlightLevel=256
Ammo=3
CanPassiveAquire=no
CanRetaliate=no
Trainable=no
Primary=AirTap
[SmallTap]
Range=12
Damage=12
ROF=40
Speed=100
Projectile=FixtureFlash
Warhead=DAMAGE
[GroundTap]
Range=12
Damage=30
ROF=50
Speed=100
Projectile=FixtureFlash
Warhead=ArmorFixture
[SeaTap]
Range=12
Damage=40
ROF=50
Speed=100
Projectile=FixtureFlash
Warhead=DAMAGE
[AirTap]
Range=4
Damage=25
ROF=50
Speed=100
Projectile=FixtureFlash
Warhead=DAMAGE
[FixtureFlash]
Inviso=yes
AG=yes
AA=yes
[Warheads]
1=ArmorFixture
[ArmorFixture]
Verses=100%,100%,100%,100%,100%,50%,100%,100%,100%,100%,100%
AffectsAllies=no
AffectsOwner=no
PreventScatter=yes
[DAMAGE]
AffectsAllies=no
AffectsOwner=no
PreventScatter=yes
[Clear]
Track=100%
Wheel=100%
Foot=100%
Float=0%
Winged=100%
[Water]
Float=100%
Track=0%
Wheel=0%
Foot=0%
Winged=100%`));
const graphics=art.clone().mergeWith(new IniFile(`[GARAGE]
Foundation=3x2
[YARD]
Foundation=1x1
[FIELD]
Foundation=1x1
DockingOffset0=0,0,0
[DOCK]
Foundation=1x1
DockingOffset0=-256,0,0
[RANGER]
Cameo=fixtureinf
[TRACKER]
Voxel=yes
Cameo=fixturetank
[SKIFF]
Voxel=yes
Cameo=fixtureboat
[WING]
Voxel=yes
Cameo=fixtureair`));
export function authoredCombatModes(){return new GameModes(new IniFile("[Battle]\n0=Battle,Authored mixed force match,fixture.ini,standard,yes"),()=>config);}
const objects=[
    ["Spawn1","DEPOT",17,19],["Spawn1","GARAGE",19,17],["Spawn1","FIELD",23,18],["Spawn1","YARD",19,25],["Spawn1","DOCK",22,25],
    ["Spawn2","DEPOT",29,20],["Spawn2","GARAGE",27,17],["Spawn2","FIELD",25,18],["Spawn2","YARD",30,25],["Spawn2","DOCK",27,25]
];
// Authored Format5 tile table with literal LZO blocks understood by the
// production loader. The water/land cells are part of the actual transmitted
// raw map file, not injected via mutation into either game world.
function mapTilePack(){
    const w=24,h=24,stride=w*2-1,bytes=new Uint8Array(stride*h*11+4),view=new DataView(bytes.buffer);
    let offset=0;
    for(let row=0;row<h;row++)for(let dx=0;dx<stride;dx++){
        const dy=2*row+(dx%2),rx=(dx+dy)/2+1,ry=dy-rx+w+1;
        view.setUint16(offset,rx,true);view.setUint16(offset+2,ry,true);
        view.setUint16(offset+4,rx>=18&&rx<=31&&ry>=23&&ry<=26?1:0,true);
        offset+=11;
    }
    const blocks:number[]=[];
    for(let i=0;i<bytes.length;i+=8192){
        const part=bytes.slice(i,i+8192),body=[0];
        let extra=part.length-18;
        while(extra>255){body.push(0);extra-=255;}
        if(extra<=0)throw Error("Fixture literal block unexpectedly small");
        body.push(extra,...part,17,0,0);
        blocks.push(body.length&255,body.length>>8,part.length&255,part.length>>8,...body);
    }
    return uint8ArrayToBase64String(Uint8Array.from(blocks));
}
export function authoredCombatMap(){
    const text=`[Basic]
Name=Authored mixed force match
NewINIFormat=4
MultiplayerOnly=yes
GameMode=standard
[Map]
Size=0,0,24,24
LocalSize=2,3,19,18
Theater=SNOW
[IsoMapPack5]
1=${mapTilePack()}
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=19019
1=20029
[Structures]
${objects.map(([owner,type,x,y],i)=>`${i}=${owner},${type},256,${x},${y},0,None,0,0,1,Guard,0,0,0,0,0`).join("\n")}
`;
    return VirtualFile.fromBytes(new TextEncoder().encode(text),"authored-mixed-force.map");
}
export function authoredCombatGameOpts(f=authoredCombatMap()){
    return {gameMode:0,gameSpeed:5,credits:2000,unitCount:0,shortGame:false,superWeapons:false,buildOffAlly:false,mcvRepacks:true,
        cratesAppear:false,hostTeams:false,destroyableBridges:true,multiEngineer:false,noDogEngiKills:false,mapName:f.filename,mapTitle:"Authored mixed force match",
        mapDigest:MapDigest.compute(f),mapSizeBytes:f.getSize(),mapOfficial:false,maxSlots:2,
        humanPlayers:[{name:"Blue",countryId:0,colorId:0,startPos:0,teamId:0},{name:"Amber",countryId:1,colorId:1,startPos:1,teamId:1}],aiPlayers:new Array(8).fill(undefined)};
}
export function createAuthoredCombatGame(file:VirtualFile,opts:any,gameId:string|number,stamp:number){
    const map=MapFile.fromProfileFile(file.freshReader(),"none");
    const waterCells=map.tiles.filter(t=>t.tileNum===1).length;
    if(waterCells<40)throw Error("Encoded authored water cells missing");
    const terrain={getTileImage:(n:number)=>({terrainType:n===1?TerrainType.Water:TerrainType.Clear,rampType:0,height:0}),
        isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const game=GameFactory.create(map,terrain as any,config.clone(),graphics.clone(),new IniFile(),new IniFile(),[],gameId,stamp,
        structuredClone(opts),authoredCombatModes(),false,{},undefined,new BoxedVar(false),new BoxedVar(-1));
    return {game,waterCells};
}
export function createAuthoredCombatPlayer(game:any,name:string){
    const player=game.getPlayerByName(name),queue=new ActionQueue(),factory=new ActionFactory();
    new ActionFactoryReg().register(factory,game,name,game.getLanOrderActionContext?.("match"));
    const actions=new ActionsApi(game,factory,queue,player);
    const model=new CombatantSidebarModel(player,game),noop=()=>{},renderer={onFrame:new EventDispatcher<any,any>()};
    const ui:any=new CombatantUi(game,player,true,queue,factory,model,renderer,{},{handleAvailableObjectsUpdate:noop},
        {},{play:noop},{play:noop},{},{},{},{},{},{},{},{},{},{});
    ui.worldInteraction={isEnabled:()=>true,getLastKeyModifiers:()=>({ctrlKey:false})};
    ui.initGameEventListeners();model.updateAvailableObjects(game.art);
    const owned=(owner:string,type:string)=>game.getPlayerByName(owner).getOwnedObjects(true).find((o:any)=>o.name===type&&!o.isDestroyed&&!o.isDisposed);
    const unit=(owner:string,type:string)=>{const obj=owned(owner,type);if(!obj)throw Error("Missing live "+owner+" "+type);return obj;};
    return {player,queue,factory,actions,model,ui,
        slots:()=>model.tabs.flatMap(t=>t.items).filter(i=>i.target.rules?.name).map(i=>({name:i.target.rules.name,disabled:i.disabled})),
        buy(type:string){const item=model.tabs.flatMap(t=>t.items).find(i=>i.target.rules?.name===type);
            if(!item||item.disabled)throw Error("Unavailable production: "+name+" "+type+" "+JSON.stringify(model.tabs.flatMap(t=>t.items).map(i=>i.target.rules?.name)));
            ui.handleSidebarSlotClick({target:item.target,button:0,ctrlKey:false,shiftKey:false,isTouch:false});},
        attack(type:string,owner:string,target:string){actions.orderUnits([unit(name,type).id],OrderType.Attack,unit(owner,target).id);},
        move(type:string,x:number,y:number){actions.orderUnits([unit(name,type).id],OrderType.Move,x,y);},
        stop(type:string){actions.orderUnits([unit(name,type).id],OrderType.Stop);},
        dock(type:string,target:string){actions.orderUnits([unit(name,type).id],OrderType.Dock,unit(name,target).id);},
        dispose:()=>ui.dispose()};
}
export function observeAuthoredCombat(game:any){
    const births:any[]=[],damage:any[]=[],repair:any[]=[],losses:any[]=[];
    game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{
        const o=e.target;births.push({tick:game.currentTick,id:o.id,owner:o.owner.name,name:o.name,price:o.purchaseValue,
            hp:o.healthTrait.getHitPoints(),terrain:o.tile.terrainType,cell:[o.tile.rx,o.tile.ry]});
    });
    game.events.subscribe(EventType.InflictDamage,(e:any)=>{
        const target=e.target??e.gameObject,source=e.attacker?.obj??e.attacker?.object??e.attacker;
        if(target?.owner&&source?.owner)damage.push({tick:game.currentTick,target:target.name,owner:target.owner.name,source:source.name,sourceOwner:source.owner.name,sourceZone:source.zone??null,targetZone:target.zone??null,hp:target.healthTrait?.getHitPoints(),amount:e.damageHitPoints??e.amount??null});
    });
    game.events.subscribe(EventType.UnitRepairStart,(e:any)=>repair.push({tick:game.currentTick,kind:"start",name:(e.target??e.unit??e.gameObject)?.name}));
    game.events.subscribe(EventType.UnitRepairFinish,(e:any)=>repair.push({tick:game.currentTick,kind:"finish",name:(e.target??e.unit??e.gameObject)?.name}));
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target?.owner)losses.push({tick:game.currentTick,id:e.target.id,name:e.target.name,owner:e.target.owner.name});});
    const read=()=>({tick:game.currentTick,hash:game.getHash(),ended:game.status===GameStatus.Ended,births:births.slice(),damage:damage.slice(),repair:repair.slice(),losses:losses.slice(),
        sides:["Blue","Amber"].map(name=>{const p=game.getPlayerByName(name);return {name,credits:p.credits,defeated:p.defeated,
            objects:p.getOwnedObjects(true).filter((o:any)=>!o.isDestroyed&&!o.isDisposed).map((o:any)=>({id:o.id,name:o.name,hp:o.healthTrait?.getHitPoints(),max:o.healthTrait?.getMaxHitPoints(),
                armor:o.rules.armor,spawned:o.isSpawned,cell:[o.tile?.rx,o.tile?.ry],zone:o.zone,altitude:o.position?.worldPosition?.y,task:o.unitOrderTrait?.getCurrentTask()?.constructor.name,
                docked:[...(p.buildings??[])].some((b:any)=>b.dockTrait?.isDocked(o))})).sort((a:any,b:any)=>a.id-b.id)};})});
    return {read,births,damage,repair,losses};
}
