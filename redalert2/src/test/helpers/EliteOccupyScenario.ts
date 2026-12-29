// Authored skirmish. Original game data and art are deliberately not used.
import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { TerrainType } from "@/engine/type/TerrainType";
import { GameFactory } from "@/game/GameFactory";
import { GameModes } from "@/game/ini/GameModes";
import { BoxedVar } from "@/util/BoxedVar";
import { ActionsApi } from "@/game/api/ActionsApi";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { OrderType } from "@/game/order/OrderType";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import { rules, art, solidOverlayPack } from "./AuthoredRelayContent";

export type OccupyCase = "rookie"|"veteran"|"elite"|"elite-fallback"|"mixed-case"|"promoted"|"reset"|"denied";
export function startEliteOccupyScenario(testCase: OccupyCase) {
    const config=rules.clone();
    const authoredArt=art.clone();
    config.mergeWith(new IniFile(`[BuildingTypes]
1=SHELTER
[SHELTER]
Strength=200
Sight=6
Armor=steel
Owner=Indigo,Ochre
CanBeOccupied=yes
MaxNumberOccupants=3
CanPassiveAquire=no
CanBeOccupiedBy=${testCase==="denied"?"OTHER": "SENTRY"}
[InfantryTypes]
1=SENTRY
[SENTRY]
Strength=100
Armor=steel
Sight=4
Speed=6
Owner=Indigo,Ochre
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
MovementZone=Infantry
Cost=100
Occupier=yes
Trainable=yes
OccupyWeapon=RookieShot
${testCase==="elite-fallback"?"":testCase==="mixed-case"?"EliteOccupyWeapon=eLiTeShOt":"EliteOccupyWeapon=EliteShot"}
[RookieShot]
Damage=20
ROF=300
Range=8
Speed=100
Projectile=TestInstant
Warhead=DAMAGE
[EliteShot]
Damage=50
ROF=300
Range=8
Speed=100
Projectile=TestInstant
Warhead=DAMAGE
[TestInstant]
Inviso=yes
AG=yes
AA=no
[DEPOT]
Strength=1000
`));
    authoredArt.mergeWith(new IniFile("[SHELTER]\nFoundation=1x1\n[SENTRY]\n"));
    const rank=testCase==="veteran"?1:["elite","elite-fallback","mixed-case","reset"].includes(testCase)?2:0;
    const map=new MapFile().fromString(`[Basic]
Name=Garrison rank test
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
0=Blue,SHELTER,256,22,22,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,27,22,0,None,0,0,1,Guard,0,0,0,0,0
[Infantry]
0=Blue,SENTRY,256,20,22,1,Guard,0,None,${rank},0,0,0,0
1=Amber,MECHANIC,256,26,24,1,Guard,0,None,0,0,0,0,0
`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Garrison test,local.ini,standard,yes"),()=>config);
    const humanPlayers=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const game=GameFactory.create(map as any,terrain,config,authoredArt,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,superWeapons:false,humanPlayers,aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"ares-authored");
    const local=game.getPlayerByName("Blue");game.init(local);game.start();
    const all=game.world.getAllObjects();
    const sentry=all.find(o=>o.name==="SENTRY") as any, shelter=all.find(o=>o.name==="SHELTER") as any,
        target=all.find(o=>o.name==="DEPOT" && o.owner!==local) as any;
    if(!sentry||!shelter||!target)throw Error("Authored objects missing");
    const factory=new ActionFactory(), queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,local.name);
    const turns=new SoloPlayTurnManager(game,local,queue,undefined,{recordActions(){}});
    turns.init();
    const actions=new ActionsApi(game as any,factory,queue,local);
    // Avoid passive acquisition before the explicit combat control is clicked.
    // This uses the shipped object's normal guard/attack capability toggles.
    const read=()=>({rank:sentry.veteranLevel,occupants:shelter.garrisonTrait.getOccupantCount(),
        weapon:shelter.primaryWeapon?.name??null, damage:shelter.primaryWeapon?.rules.damage??0,
        hp:target.healthTrait.health, tick:game.currentTick});
    function step(n=1){for(let i=0;i<n;i++)turns.doGameTurn(game.currentTick*turns.getTurnMillis());return read();}
    return {read,step,
        occupy(){actions.orderUnits([sentry.id],OrderType.Occupy,shelter.id);},
        applyRank(){if(testCase==="promoted")sentry.veteranTrait.promoteToRank(VeteranLevel.Elite);
            if(testCase==="reset")sentry.veteranTrait.resetToRookie();},
        attack(){actions.orderUnits([shelter.id],OrderType.Attack,target.id);},
        evacuate(){actions.orderUnits([shelter.id],OrderType.DeploySelected);},
        dispose(){turns.dispose();game.dispose();},
    };
}
