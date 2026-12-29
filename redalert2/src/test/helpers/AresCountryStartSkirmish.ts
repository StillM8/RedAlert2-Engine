import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { TerrainType } from "@/engine/type/TerrainType";
import { GameFactory } from "@/game/GameFactory";
import { GameStatus } from "@/game/Game";
import { ActionsApi } from "@/game/api/ActionsApi";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { GameModes } from "@/game/ini/GameModes";
import { BoxedVar } from "@/util/BoxedVar";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";

export function countryStartSkirmish(blueTags:string, amberTags:string, globalTags="", unitCount=2, blueFoundation="1x1", sellStartingYard=false) {
    const cfg=rules.clone(), ar=art.clone();
    cfg.mergeWith(new IniFile(`[AI]
BuildConst=OCHREHQ,INDIGOHQ
[General]
RefundPercent=50%
${globalTags}
[Indigo]
${blueTags}
[Ochre]
${amberTags}
[BuildingTypes]
1=INDIGOHQ
2=OCHREHQ
[INDIGOHQ]
Owner=Indigo
Strength=900
Cost=450
TechLevel=1
ConstructionYard=yes
Factory=BuildingType
[OCHREHQ]
Owner=Ochre
Strength=700
Cost=350
TechLevel=1
ConstructionYard=yes
Factory=BuildingType
[MECHANIC]
AllowedToStartInMultiplayer=yes
Cost=100
TechLevel=1
[InfantryTypes]
1=RUNNER
[RUNNER]
Strength=50
Cost=50
TechLevel=12
Owner=Ochre
AllowedToStartInMultiplayer=no
Speed=7
Sight=5
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
[MultiplayerDialogSettings]
MaxUnitCount=10
[VAN]
Cost=200
AllowedToStartInMultiplayer=no
[Clear]
Buildable=yes
Track=100%
Foot=100%`));
    ar.mergeWith(new IniFile("[INDIGOHQ]\nFoundation="+blueFoundation+"\n[OCHREHQ]\nFoundation=1x1\n[RUNNER]"));
    const m=new MapFile().fromString(`[Basic]
Name=Two starting forces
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
1=26026`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Starting forces,fixture.ini,standard,yes"),()=>cfg);
    const players=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const game=GameFactory.create(m as any,terrain,cfg,ar,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:1000,unitCount,maxSlots:2,shortGame:true,multiEngineer:true,cratesAppear:false,superWeapons:false,humanPlayers:players,aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1));
    try {
        const blue=game.getPlayerByName("Blue");game.init(blue);game.start();
        for(let i=0;i<50;i++)game.update();
        const read=(name:string)=>{
            const player=game.getPlayerByName(name);
            const owned=player.getOwnedObjects();
            const units=owned.filter((o:any)=>o.isUnit()).map(o=>o.name).sort();
            const yards=owned.filter((o:any)=>o.isBuilding()).map((o:any)=>({name:o.name,rx:o.tile.rx,ry:o.tile.ry,status:o.buildStatus}));
            return {units,yards,defeated:player.defeated};
        };
        const result={blue:read("Blue"),amber:read("Amber"),soldYardEnded:false};
        if (sellStartingYard) {
            const yard = blue.getOwnedObjects().find(o=>o.name==="INDIGOHQ");
            if (!yard) throw Error("Missing authored starting yard");
            const factory=new ActionFactory(), queue=new ActionQueue();
            new ActionFactoryReg().register(factory,game,blue.name);
            const turns=new SoloPlayTurnManager(game,blue,queue,undefined,{recordActions(){}});
            turns.init();
            try {
                const api=new ActionsApi(game as any,factory,queue,blue);
                api.sellBuilding(yard.id);
                for(let n=0;n<200 && game.status!==GameStatus.Ended;n++) turns.doGameTurn(game.currentTick*turns.getTurnMillis());
                result.soldYardEnded=game.status===GameStatus.Ended && blue.defeated && !game.world.hasObjectId(yard.id);
            } finally {turns.dispose();}
        }
        return result;
    } finally {game.dispose();}
}
