import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {TerrainType} from "@/engine/type/TerrainType";
import {rules,art,solidOverlayPack} from "@/test/helpers/AuthoredRelayContent";
import type {YrAreaArmorProfile} from "@/game/rules/YrOrdinaryAreaArmorPolicy";
import type {MultiEngineerPolicy} from "@/game/rules/MultiEngineerPolicy";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
import type {PhobosEdition} from "@/extensions/phobos/MissionVariables";
export interface AircraftRepairCase {
 kind:"both"|"ammo-only"|"damage-only";
 selected:boolean;profile?:YrAreaArmorProfile|null;engineer?:MultiEngineerPolicy;npatch?:NpatchEdition;phobos?:PhobosEdition;
 reloadOverride?:boolean;rawPrice?:number;rawStrength?:number;damage?:number;discount?:boolean;rawPriceText?:string;probeCheckpoint?:boolean;
 capture?:boolean;preplaced?:boolean;
}
export function aircraftRepairContent(c:AircraftRepairCase){
    const raw=c.rawPrice??400,price=c.discount?raw/2:raw,maxHp=c.rawStrength??100;
    const cfg=rules.clone().mergeWith(new IniFile(`[General]
BuildSpeed=0.01
MaximumQueuedObjects=8
PadAircraft=WING
FlightLevel=256
ReloadRate=0.02
RepairStep=5
RepairPercent=25%
[DEPOT]
Strength=300
Power=100
Sight=18
${c.discount?"FactoryPlant=yes\nAircraftCostBonus=0.5":""}
[BuildingTypes]
1=FIELD
[FIELD]
Strength=400
Armor=steel
Owner=Indigo,Ochre
Sight=15
Factory=AircraftType
Helipad=yes
UnitReload=yes
NumberOfDocks=1
Powered=yes
Power=-5
${c.capture?"Capturable=yes":""}
[AircraftTypes]
0=WING
[WING]
Owner=Indigo,Ochre
Strength=${maxHp}
Cost=${c.rawPriceText??raw}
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
ManualReload=yes
CanPassiveAquire=no
CanRetaliate=no
Trainable=no
Primary=FLIGHTTAP
${c.reloadOverride?"ReloadRate=0.03":""}
[VAN]
Strength=100
Owner=Indigo,Ochre
Speed=6
ROT=15
Sight=16
Armor=steel
Turret=yes
Primary=PREPAA
CanPassiveAquire=no
CanRetaliate=no
[FLIGHTTAP]
Range=4
Damage=25
ROF=120
Speed=100
Projectile=GROUNDPROJ
Warhead=TESTWH
[PREPAA]
Range=14
Damage=${c.damage??50}
ROF=600
Speed=100
Projectile=AIRPROJ
Warhead=TESTWH
[GROUNDPROJ]
Inviso=yes
AG=yes
ROT=4
[AIRPROJ]
Inviso=yes
AA=yes
AG=no
[Warheads]
1=TESTWH
[TESTWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
CellSpread=0
AffectsOwner=no
AffectsAllies=no
PreventScatter=yes
[Clear]
Track=100%
Wheel=100%
Foot=100%
Winged=100%`));
    const mapText=`[Basic]
Name=Authored ordinary airfield service priority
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
0=Blue,DEPOT,256,18,18,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,28,24,0,None,0,0,1,Guard,0,0,0,0,0
2=Blue,FIELD,256,21,21,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Amber,VAN,256,25,20,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0
${c.capture?"[Infantry]\n0=Amber,MECHANIC,256,24,21,0,Guard,0,None,0,0,0,0,-1,0":""}
${c.preplaced?"[Aircraft]\n0=Blue,WING,256,22,21,0,None,None,0,0,0,Guard,None,0":""}`;
    const map=new MapFile().fromString(mapText);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};

    const opts={gameSpeed:5,gameMode:1,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,
        cratesAppear:false,superWeapons:false,humanPlayers:["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i})),aiPlayers:[]};
    const graphics=art.clone().mergeWith(new IniFile("[FIELD]\nFoundation=1x1\nDockingOffset0=0,0,0\n[WING]\nVoxel=yes"));
    return {cfg,graphics,map,mapText,terrain,opts,price,maxHp};
}
