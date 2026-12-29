import { expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { ObjectType } from "@/engine/type/ObjectType";
import { TerrainType } from "@/engine/type/TerrainType";
import { ArmorRegistry } from "@/extensions/ares/AresArmor";
import { GameFactory } from "@/game/GameFactory";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { ActionsApi } from "@/game/api/ActionsApi";
import { GameModes } from "@/game/ini/GameModes";
import { OrderType } from "@/game/order/OrderType";
import { TechnoRules } from "@/game/rules/TechnoRules";
import { LocomotorType } from "@/game/type/LocomotorType";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { BoxedVar } from "@/util/BoxedVar";
import { rules, art, solidOverlayPack } from "@/test/helpers/AuthoredRelayContent";

const pairs: [string,string][] = [
    ["Drive","{4A582741-9839-11d1-B709-00A024DDAFD1}"],
    ["Jumpjet","{92612C46-F71F-11d1-AC9F-006008055BB5}"],
    ["Hover","{4A582742-9839-11d1-B709-00A024DDAFD1}"],
    ["Rocket","{B7B49766-E576-11d3-9BD9-00104B972FE8}"],
    ["Tunnel","{4A582743-9839-11d1-B709-00A024DDAFD1}"],
    ["Walk","{4A582744-9839-11d1-B709-00A024DDAFD1}"],
    ["DropPod","{4A582745-9839-11d1-B709-00A024DDAFD1}"],
    ["Fly","{4A582746-9839-11d1-B709-00A024DDAFD1}"],
    ["Teleport","{4A582747-9839-11d1-B709-00A024DDAFD1}"],
    ["Mech","{55D141B8-DB94-11d1-AC98-006008055BB5}"],
    ["Ship","{2BEA74E1-7CCA-11d3-BE14-00104B62A16C}"],
];
function parsed(value: string) {
    const ini = new IniSection("TEST");
    ini.set("Locomotor",value);
    return new TechnoRules(ObjectType.Vehicle,ini,0,{},new ArmorRegistry());
}
test("all documented Phobos names yield the original movement type and default speed", () => {
    for (const [name,clsid] of pairs) {
        const original=parsed(clsid);
        expect(original.locomotor).not.toBe(LocomotorType.Unsupported);
        for (const spelling of [name,name.toLowerCase(),name.toUpperCase()]) {
            const actual=parsed(spelling);
            expect(actual.locomotor).toBe(original.locomotor);
            expect(actual.speedType).toBe(original.speedType);
            expect(actual.locomotorClsId).toBe(spelling);
        }
    }
    expect(parsed("Chrono").locomotor).toBe(LocomotorType.Unsupported);
    expect(parsed("not-a-locomotor").locomotor).toBe(LocomotorType.Unsupported);
});

function simulate(aliases:boolean) {
    const config=rules.clone();
    config.getSection("Clear")!.set("Track","100%");
    config.getSection("Clear")!.set("Wheel","100%");
    config.getSection("VAN")!.set("ROT","8");
    if(aliases){
        config.getSection("VAN")!.set("Locomotor","Drive");
        config.getSection("MECHANIC")!.set("Locomotor","Walk");
    }
    const map=new MapFile().fromString(`[Basic]
Name=Movement reference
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
0=Amber,DEPOT,256,27,22,0,None,0,0,1,Guard,0,0,0,0,0
[Infantry]
0=Blue,MECHANIC,256,20,22,1,Guard,0,None,0,0,0,0
`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Movement,local.ini,standard,yes"),()=>config);
    const humanPlayers=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const game=GameFactory.create(map as any,terrain,config,art,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:0,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,
            cratesAppear:false,superWeapons:false,humanPlayers,aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1));
    const local=game.getPlayerByName("Blue");
    game.init(local);game.start();
    const van=game.world.getAllObjects().find(o=>o.name==="VAN"&&o.owner===local)!;
    const man=game.world.getAllObjects().find(o=>o.name==="MECHANIC"&&o.owner===local)!;
    const factory=new ActionFactory(), queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,local.name);
    const turns=new SoloPlayTurnManager(game,local,queue,undefined,{recordActions(){}});
    turns.init();
    try{
        const actions=new ActionsApi(game as any,factory,queue,local);
        actions.orderUnits([man.id],OrderType.Move,22,22);
        actions.orderUnits([van.id],OrderType.Move,21,19);
        const trace=[];
        const sample=()=>[game.currentTick,man.tile.rx,man.tile.ry,van.tile.rx,van.tile.ry,game.getHash()];
        trace.push(sample());
        for(let n=0;n<140;n++){turns.doGameTurn(game.currentTick*turns.getTurnMillis());trace.push(sample());}
        expect(trace.at(-1)?.slice(1,5)).toEqual([22,22,21,19]);
        return trace;
    }finally{turns.dispose();game.dispose();}
}
test("Walk and Drive execute regular movement orders with the same simulation hashes as CLSIDs",()=>{
    const reference=simulate(false);
    expect(simulate(true)).toEqual(reference);
},20000);
