import { expect, test } from "bun:test";
import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { ObjectType } from "@/engine/type/ObjectType";
import { TerrainType } from "@/engine/type/TerrainType";
import { GameFactory } from "@/game/GameFactory";
import { GameModes } from "@/game/ini/GameModes";
import { BoxedVar } from "@/util/BoxedVar";
import { ActionsApi } from "@/game/api/ActionsApi";
import { GameApi } from "@/game/api/GameApi";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { QueueType, QueueStatus } from "@/game/player/production/ProductionQueue";
import { BuildStatus } from "@/game/gameobject/Building";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { rules, art, solidOverlayPack } from "@/test/helpers/AuthoredRelayContent";

function scenario(allowed="",disallowed="", prevent=false, ally?: { canBuild: boolean; eligible: boolean }) {
    const cfg=rules.clone(), artwork=art.clone();
    cfg.getSection("General")!.set("BuildSpeed","0.01");
    cfg.getSection("MultiplayerDialogSettings")!.set("AlliesAllowed","yes");
    cfg.getSection("DEPOT")!.set("Factory","BuildingType");
    cfg.getSection("DEPOT")!.set("ConstructionYard","yes");
    cfg.getSection("DEPOT")!.set("Power","100");
    for (const [i,name] of ["ANCHOR","POD","ANNEX"].entries()) {
        cfg.getSection("BuildingTypes")!.set(String(i+1),name);
        cfg.mergeWith(new IniFile(`[${name}]
Strength=100
Armor=steel
Owner=Indigo,Ochre
TechLevel=1
Cost=20
Prerequisite=DEPOT
Sight=4
Adjacent=1
BuildCat=Power
`));
        artwork.mergeWith(new IniFile(`[${name}]\nFoundation=1x1`));
    }
    cfg.getSection("ANCHOR")!.set("EligibileForAllyBuilding",ally?.eligible?"yes":"no");
    cfg.getSection("POD")!.set("Adjacent.Allowed",allowed);
    cfg.getSection("POD")!.set("Adjacent.Disallowed",disallowed);
    cfg.getSection("POD")!.set("NoBuildAreaOnBuildup",prevent?"yes":"no");
    // This fixture needs both sides of the transition, not a long animation.
    // Keep enough simulation frames to prove same-tick behavior in all three worlds.
    cfg.getSection("POD")!.set("BuildupTime","0.04");
    cfg.getSection("ANNEX")!.set("Adjacent.Allowed","POD");
    const map = new MapFile().fromString(`[Basic]
Name=Authored building area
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
2=19027
[Structures]
0=Blue,DEPOT,256,19,20,0,None,0,0,1,Guard,0,0,0,0,0
1=Blue,ANCHOR,256,23,22,0,None,0,0,1,Guard,0,0,0,0,0
2=Amber,ANCHOR,256,26,25,0,None,0,0,1,Guard,0,0,0,0,0
`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),
        isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Placement,local.ini,standard,yes"),()=>cfg);
    const humanPlayers=(ally?["Blue","Amber","Gold"]:["Blue","Amber"]).map((name,i)=>({name,countryId:i%2,colorId:i,startPos:i,teamId:ally&&i===0?1:i}));
    const game=GameFactory.create(map as any,terrain,cfg,artwork,new IniFile(),new IniFile(),[],
        71,1,{gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:ally?3:2,shortGame:false,multiEngineer:true,
            cratesAppear:false,superWeapons:false,buildOffAlly:ally?.canBuild??false,humanPlayers,aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1));
    const local=game.getPlayerByName("Blue");
    game.init(local);game.start();
    const factory=new ActionFactory(),queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,local.name);
    const turns=new SoloPlayTurnManager(game,local,queue,undefined,{recordActions(){}});
    turns.init();
    const api=new ActionsApi(game as any,factory,queue,local);
    const readApi=new GameApi(game,true),worker=game.getConstructionWorker(local);
    const production=local.production.getQueue(QueueType.Structures);
    const step=(n=1)=>{for(let i=0;i<n;i++)turns.doGameTurn(game.currentTick*turns.getTurnMillis());};
    const canPlace=(name:string,rx:number,ry:number)=>readApi.canPlaceBuilding(local.name,name,{rx,ry});
    const preview=(name:string,x:number,y:number)=>{
        const tiles=worker.getPlacementPreview(name,game.map.tiles.getByMapCoords(x,y),{normalizedTile:true});
        return tiles.length===1 && tiles[0].buildable;
    };
    const own=(name:string)=>game.world.getAllObjects().find(o=>o.owner===local && o.name===name);
    return {game,local,canPlace,preview,own,production,step,
        build(name:string){
            api.queueForProduction(QueueType.Structures,ObjectType.Building,name,1);
            for(let n=0;n<200 && production.status!==QueueStatus.Ready;n++)step();
            expect(production.status).toBe(QueueStatus.Ready);
        },
        place(name:string,x:number,y:number){api.placeBuilding(name,x,y); step(2);},
        dispose(){turns.dispose();game.dispose();}
    };
}

test("adjacency allow/deny lists govern real placement preview, bot API and production action",()=>{
    const run=scenario("aNcHoR,DEPOT","DEPOT");
    try{
        expect(run.canPlace("POD",20,20)).toBe(false);
        expect(run.preview("POD",20,20)).toBe(false);
        expect(run.canPlace("POD",24,22)).toBe(true);
        expect(run.preview("POD",24,22)).toBe(true);
        expect(run.canPlace("POD",25,25)).toBe(false); // enemy is not a construction anchor
        run.build("POD");
        run.place("POD",20,20);
        expect(run.own("POD")).toBeUndefined();
        expect(run.production.status).toBe(QueueStatus.Ready);
        run.place("POD",24,22);
        expect(run.own("POD")?.tile.rx).toBe(24);
    } finally { run.dispose(); }
},20000);

test("no extension lists preserves ordinary proximity; allowing only a nonexistent source blocks both",()=>{
    for (const [allowed,disallowed,expected] of [["","",true],["UNKNOWN","",false],["","DEPOT",false]] as const) {
        const run=scenario(allowed,disallowed);
        try{
            expect(run.canPlace("POD",20,20)).toBe(expected);
            expect(run.canPlace("POD",24,22)).toBe(allowed!=="UNKNOWN");
        } finally {run.dispose();}
    }
});

function buildupTrace(prevent:boolean,warmCache:boolean) {
    const run=scenario("ANCHOR","",prevent);
    try{
        run.build("POD");
        run.place("POD",24,22);
        expect(run.own("POD")?.buildStatus).toBe(BuildStatus.BuildUp);
        // Only the under-construction POD is a valid type here.
        const trace: (number | boolean)[][] = [];
        const sample = () => {
            if (warmCache) {
                const pending=run.own("POD")?.buildStatus===BuildStatus.BuildUp;
                expect(run.canPlace("ANNEX",25,22)).toBe(!(prevent && pending));
                expect(run.preview("ANNEX",25,22)).toBe(!(prevent && pending));
            }
            trace.push([run.game.currentTick,run.game.getHash()]);
        };
        sample();
        for(let i=0;i<300 && run.own("POD")?.buildStatus!==BuildStatus.Ready;i++){run.step();sample();}
        expect(run.own("POD")?.buildStatus).toBe(BuildStatus.Ready);
        expect(run.canPlace("ANNEX",25,22)).toBe(true);
        expect(run.preview("ANNEX",25,22)).toBe(true);
        expect(trace.length).toBeGreaterThan(10);
        return trace;
    }finally{run.dispose();}
}
test("buildup completion enables live adjacency; preview and bot reads cannot change lockstep state",()=>{
    expect(buildupTrace(true,true)).toEqual(buildupTrace(true,false));
    // Stock behavior without the restriction allows adjacency during construction.
    buildupTrace(false,true);
},20000);
test("Phobos type filters cannot bypass the vanilla alliance and build-off-ally permissions",()=>{
    for(const [canBuild,eligible,result] of [[true,true,true],[false,true,false],[true,false,false]]) {
        const run=scenario("ANCHOR","",false,{canBuild,eligible});
        try {
            expect(run.game.alliances.areAllied(run.local,run.game.getPlayerByName("Amber"))).toBe(true);
            expect(run.canPlace("POD",25,25)).toBe(result);
        }finally{run.dispose();}
    }
});
