// Independent authored map; no installed art or original game files.
// Uses real TechnoRules, GameFactory, Production, actions, and match ticks.
import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { ObjectType } from "@/engine/type/ObjectType";
import { TerrainType } from "@/engine/type/TerrainType";
import { GameFactory } from "@/game/GameFactory";
import { GameModes } from "@/game/ini/GameModes";
import { BoxedVar } from "@/util/BoxedVar";
import { ActionsApi } from "@/game/api/ActionsApi";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { QueueType } from "@/game/player/production/ProductionQueue";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { rules, art, solidOverlayPack } from "./AuthoredRelayContent";

export type PrerequisiteCase = "permit-a" | "permit-b" | "blocked" | "wrong-theater" |
    "stolen-required" | "stolen-acquired" | "no-permit" | "no-factory" | "normal";

export function startPrerequisiteScenario(testCase: PrerequisiteCase) {
    const config = rules.clone();
    const authoredArt = art.clone();
    config.getSection("General")!.set("BuildSpeed", "0.01");
    config.getSection("General")!.set("MaximumQueuedObjects", "5");
    config.getSection("DEPOT")!.set("Factory", "InfantryType");
    config.getSection("DEPOT")!.set("Power", "100");
    const flags = ["PERMITA", "PERMITB", "BLOCKER", "LAB"];
    const ini = new IniFile(flags.map(name => `[${name}]\nStrength=100\nArmor=steel\nOwner=Indigo,Ochre\nSight=4\n`).join("\n"));
    config.mergeWith(ini);
    for (let i=0;i<flags.length;i++) {
        config.getSection("BuildingTypes")!.set(String(i+1),flags[i]);
        authoredArt.mergeWith(new IniFile(`[${flags[i]}]\nFoundation=1x1`));
    }
    config.getSection("InfantryTypes")!.set("1","SCOUT");
    config.mergeWith(new IniFile(`[SCOUT]
Strength=50
Speed=6
Cost=20
Sight=4
TechLevel=${testCase === "normal" ? 1 : 11}
RequiredHouses=${testCase === "normal" ? "Indigo" : "Ochre"}
Owner=Indigo,Ochre
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Prerequisite=LAB
PrerequisiteOverride=PERMITA,PERMITB
Prerequisite.Negative=BLOCKER
Prerequisite.RequiredTheaters=${testCase === "wrong-theater" ? "TEMPERATE" : "SNOW"}
Prerequisite.StolenTechs=${testCase.startsWith("stolen-") ? 4 : -1}`));
    authoredArt.mergeWith(new IniFile("[SCOUT]"));
    const marker = testCase === "normal" ? "LAB" : testCase === "permit-b" ? "PERMITB" :
        testCase === "no-permit" ? undefined : "PERMITA";
    const objects = ["Amber,LAB,256,24,26,0,None,0,0,1,Guard,0,0,0,0,0"];
    if (testCase !== "no-factory") objects.push("Blue,DEPOT,256,20,22,0,None,0,0,1,Guard,0,0,0,0,0");
    if (marker) objects.push(`Blue,${marker},256,19,20,0,None,0,0,1,Guard,0,0,0,0,0`);
    if (testCase === "blocked") objects.push("Blue,BLOCKER,256,18,21,0,None,0,0,1,Guard,0,0,0,0,0");
    const map = new MapFile().fromString(`[Basic]
Name=Permit test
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
${objects.map((obj,i)=>`${i}=${obj}`).join("\n")}
[Infantry]
0=Blue,MECHANIC,256,20,23,1,Guard,0,None,0,0,0,0
1=Amber,MECHANIC,256,26,24,1,Guard,0,None,0,0,0,0
`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),
        isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes = new GameModes(new IniFile("[Battle]\n0=Battle,Permit test,local.ini,standard,yes"), () => config);
    const humanPlayers=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const game=GameFactory.create(map as any, terrain, config, authoredArt, new IniFile(), new IniFile(), [],
        71,1,{gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,
            multiEngineer:true,cratesAppear:false,superWeapons:false,humanPlayers,aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"ares-authored");
    const local=game.getPlayerByName("Blue");
    game.init(local); game.start();
    if(testCase==="stolen-acquired") local.production.addStolenTech(4);
    const factory=new ActionFactory(), queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,local.name);
    const turns=new SoloPlayTurnManager(game,local,queue,undefined,{recordActions(){}});
    turns.init();
    const api=new ActionsApi(game as any,factory,queue,local);
    const productionQueue=local.production.getQueue(QueueType.Infantry);
    const read=()=>({visible:local.production.getAvailableObjects().some(o=>o.name==="SCOUT"),
        queued:productionQueue.find(game.rules.getObject("SCOUT",ObjectType.Infantry)).reduce((n,item)=>n+item.quantity,0),
        produced:game.world.getAllObjects().filter(o=>o.owner===local && o.name==="SCOUT").length,
        tick:game.currentTick});
    return {
        read,
        build(){api.queueForProduction(QueueType.Infantry,ObjectType.Infantry,"SCOUT",1);},
        step(n=1){for(let i=0;i<n;i++) turns.doGameTurn(game.currentTick*turns.getTurnMillis()); return read();},
        dispose(){turns.dispose();game.dispose();},
    };
}
