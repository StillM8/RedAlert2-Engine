import {expect,test} from "bun:test";
import {MapFile} from "@/data/MapFile";
import {IniFile} from "@/data/IniFile";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {BoxedVar} from "@/util/BoxedVar";
import {FactoryType} from "@/game/rules/TechnoRules";
import {UnitSelectionHandler} from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import {SelectByTypeCmd} from "@/gui/screen/game/worldInteraction/keyboard/command/SelectTypeByCmd";
import {rules,art,solidOverlayPack} from "@/test/helpers/AuthoredRelayContent";
import type {NpatchEdition} from "@/extensions/npatch/Edition";

function scenario(edition:NpatchEdition) {
    const config=rules.clone(), graphics=art.clone();
    const definitions=[
        ["PFAB","Factory=UnitType"],["NFAB","Factory=UnitType"],["OFAB","Factory=UnitType"],
        ["PORT","Factory=UnitType\nNaval=yes"],["BARR","Factory=InfantryType"],["CLONE","Cloning=yes"],
        ["LABA","GroupAs=Labs"],["LABB","GroupAs=Labs"],
        ["GFAB","Factory=UnitType\nGroupAs=NPatch169GroundFactory"],["MARK","GroupAs=NPatch169GroundFactory"],
    ];
    config.mergeWith(new IniFile("[BuildingTypes]\n"+definitions.map(([id],i)=>`${i+1}=${id}`).join("\n")+"\n"+
        definitions.map(([id,fields])=>`[${id}]\n${fields}\nStrength=200\nSight=10\nOwner=Indigo,Ochre`).join("\n")));
    graphics.mergeWith(new IniFile(definitions.map(([id])=>`[${id}]\nFoundation=1x1`).join("\n")));
    config.mergeWith(new IniFile("[Clear]\nTrack=100%\n[Water]\nFloat=100%"));
    const structures=[
        ["Blue","PFAB",23,20],["Blue","NFAB",24,21],["Blue","OFAB",29,24],
        ["Blue","PORT",21,22],["Blue","BARR",24,24],["Blue","CLONE",25,24],
        ["Blue","LABA",25,22],["Blue","LABB",26,22],["Amber","PFAB",28,25],
        ["Blue","GFAB",27,23],["Blue","MARK",28,23],
    ];
    const map=new MapFile().fromString(`[Basic]
Name=Authored type selection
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
${structures.map(([house,id,x,y],i)=>`${i}=${house},${id},256,${x},${y},0,None,0,0,1,Guard,0,0,0,0,0`).join("\n")}
`);
    for(const tile of map.tiles) if(tile.rx<=22)tile.tileNum=1;
    map.maxTileNum=1;
    const terrain={getTileImage:(n:number)=>({terrainType:n?TerrainType.Water:TerrainType.Clear,rampType:0,height:0}),
        isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const mode=new GameModes(new IniFile("[Battle]\n0=Battle,Selection,local.ini,standard,yes"),()=>config);
    const humanPlayers=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const game=GameFactory.create(map,terrain,config,graphics,new IniFile(),new IniFile(),[],76,1,
        {gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,superWeapons:false,humanPlayers,aiPlayers:[]} as any,
        mode,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",edition);
    const player=game.getPlayerByName("Blue");game.init(player);game.start();
    const world=game.world.getAllObjects();
    const local=(name:string)=>world.find(x=>x.name===name&&x.owner===player) as any;
    const visible=world.filter(x=>x.name!=="OFAB");
    const selection=new UnitSelectionHandler({viewport:{x:0,y:0,width:1024,height:768}},undefined,player,
        game.getUnitSelection(),{getEntitiesAtScreenBox:()=>visible.map(gameObject=>({gameObject}))},
        game.rules.general.veteran.veteranCap,game.rules.npatchEdition);
    const command=new SelectByTypeCmd(selection);command.init();
    function press(){command.execute(false);command.execute(true);return selection.getSelectedUnits().map(x=>x.name).sort();}
    return {local,selection,press,dispose(){command.dispose();selection.dispose();game.dispose();}};
}

test("NPatch #169 Type Select groups ground war factories from different authored types and leaves ports/enemies out",()=>{
    const g=scenario("extended-169");
    try {
        expect(g.local("PFAB").factoryTrait.type).toBe(FactoryType.UnitType);
        expect(g.local("PORT").factoryTrait.type).toBe(FactoryType.NavalUnitType);
        g.selection.selectSingleUnit(g.local("PFAB"));
        expect(g.press()).toEqual(["NFAB","PFAB"]);
        expect(g.press()).toEqual(["NFAB","OFAB","PFAB"]);
        g.selection.getSelectedUnits().forEach(x=>expect(x.owner).toBe(g.local("PFAB").owner));
        g.selection.selectSingleUnit(g.local("GFAB"));expect(g.press()).toEqual(["GFAB","MARK"]);
    }finally{g.dispose();}
});
test("NPatch #169 barracks and cloning factories group together in either direction",()=>{
    const g=scenario("extended-169");
    try {
        expect(g.local("CLONE").factoryTrait.isCloningVats).toBe(true);
        g.selection.selectSingleUnit(g.local("BARR"));expect(g.press()).toEqual(["BARR","CLONE"]);
        g.selection.selectSingleUnit(g.local("CLONE"));expect(g.press()).toEqual(["BARR","CLONE"]);
        g.selection.selectSingleUnit(g.local("LABA"));expect(g.press()).toEqual(["LABA","LABB"]);
    }finally{g.dispose();}
});
test("Non-#169 group selection retains authored GroupAs but does not create new factory groups",()=>{
    const g=scenario("none");
    try {
        g.selection.selectSingleUnit(g.local("PFAB"));expect(g.press()).toEqual(["PFAB"]);expect(g.press()).toEqual(["PFAB"]);
        g.selection.selectSingleUnit(g.local("BARR"));expect(g.press()).toEqual(["BARR"]);
        g.selection.selectSingleUnit(g.local("LABA"));expect(g.press()).toEqual(["LABA","LABB"]);
    }finally{g.dispose();}
});
