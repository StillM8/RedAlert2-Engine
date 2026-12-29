// Headless gameplay observation: real mod rules and the matching user's original art
// table on an authored flat map. This is not a retail map, renderer, AI or native parity gate.
import { IniFile } from "../src/data/IniFile";
import { MapFile } from "../src/data/MapFile";
import { TerrainType } from "../src/engine/type/TerrainType";
import { GameFactory } from "../src/game/GameFactory";
import { GameModes } from "../src/game/ini/GameModes";
import { Rules } from "../src/game/rules/Rules";
import { ActionFactory } from "../src/game/action/ActionFactory";
import { ActionFactoryReg } from "../src/game/action/ActionFactoryReg";
import { ActionQueue } from "../src/game/action/ActionQueue";
import { ActionsApi } from "../src/game/api/ActionsApi";
import { OrderType } from "../src/game/order/OrderType";
import { SoloPlayTurnManager } from "../src/network/gamestate/SoloPlayTurnManager";
import { BoxedVar } from "../src/util/BoxedVar";
import { solidOverlayPack } from "../src/test/helpers/AuthoredRelayContent";
export interface RunningRulesScenario {
    game: ReturnType<typeof GameFactory.create>;
    player: ReturnType<RunningRulesScenario["game"]["getPlayerByName"]>;
    unit: any;
    actions: ActionsApi;
    step: () => void;
}
export function exerciseRulesRelease(ini:IniFile, art:IniFile, country:string, vehicle:string, opponent = country.toLowerCase()==="americans"?"russians":"americans", observe?: (ctx: RunningRulesScenario) => void) {
    const countries=new Rules(ini).getMultiplayerCountries();
    const i=countries.findIndex(x=>x.id===country);
    const j=countries.findIndex((x,n)=>n!==i&&x.id.toLowerCase()===opponent.toLowerCase());
    if(i<0||j<0)throw Error("Selected release or comparison country missing");
    const map=new MapFile().fromString(`[Basic]
Name=Local rules qualification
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
`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modeIni=new IniFile();
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Local availability,local.ini,standard,yes"),()=>modeIni);
    const players=[i,j].map((n,k)=>({name:`P${k}`,countryId:n,colorId:k,startPos:k,teamId:k}));
    const game=GameFactory.create(map as any, terrain, ini, art, modeIni,new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:10000,unitCount:0,maxSlots:2,shortGame:false,
        cratesAppear:false,superWeapons:false,humanPlayers:players,aiPlayers:[]} as any,modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1));
    const p=game.getPlayerByName("P0");
    game.init(p);game.start();
    const m=p.getOwnedObjects().find((o:any)=>o.isSpawned&&o.name===vehicle);
    if(!m||m.owner!==p)throw Error("Country did not receive its named starting vehicle");
    const f=new ActionFactory(),q=new ActionQueue();new ActionFactoryReg().register(f,game,p.name);
    const t=new SoloPlayTurnManager(game,p,q);t.init();
    const original={x:m.tile.rx,y:m.tile.ry},target={x:original.x+2,y:original.y};
    const actions = new ActionsApi(game as any,f,q,p);
    actions.orderUnits([m.id],OrderType.Move,target.x,target.y,false);
    try{
        for(let n=0;n<400&&(m.tile.rx!==target.x||m.tile.ry!==target.y);n++)t.doGameTurn(game.currentTick*t.getTurnMillis());
        if(m.tile.rx!==target.x||m.tile.ry!==target.y||!m.isSpawned||m.owner!==p)throw Error("Named starting vehicle did not complete its ordinary move");
        const movement={country,vehicle,id:m.id,original,target,tick:game.currentTick,hp:m.healthTrait.getHitPoints()};
        observe?.({game, player:p, unit:m, actions, step:() => t.doGameTurn(game.currentTick*t.getTurnMillis())});
        return movement;
    }finally{t.dispose();}
}
