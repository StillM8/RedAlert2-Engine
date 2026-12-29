// Independent asset-free map and explicit normal-project move controls.
// Native order bytes are produced separately by the pinned public writer.
import { IniFile } from '@/data/IniFile';
import { VirtualFile } from '@/data/vfs/VirtualFile';
import { MapFile } from '@/data/MapFile';
import { GameFactory } from '@/game/GameFactory';
import { GameModeType } from '@/game/ini/GameModeType';
import { BoxedVar } from '@/util/BoxedVar';
import { TerrainType } from '@/engine/type/TerrainType';
import { ActionsApi } from '@/game/api/ActionsApi';
import { ActionFactoryReg } from '@/game/action/ActionFactoryReg';
import { ActionFactory } from '@/game/action/ActionFactory';
import { ActionQueue } from '@/game/action/ActionQueue';
import { ActionType } from '@/game/action/ActionType';
import { OrderType } from '@/game/order/OrderType';
import { SoloPlayTurnManager } from '@/network/gamestate/SoloPlayTurnManager';
import { bindNativeMoves,encodeBoundMoveActions,type MoveBindings,type BoundGroundMove } from '@/network/cncnet/CnCNetNativeMovePlan';
import { readNativeRecording } from '@/network/cncnet/CnCNetNativeReplay';
import { readNativeEvents } from '@/network/cncnet/CnCNetNativeEvents';
import { rules,art,solidOverlayPack } from './AuthoredRelayContent';

export const moveLaunch = `[Settings]
Name=Blue
GamePackageVersion=Fixture 1.0
Side=0
Color=1
IsSpectator=False
Scenario=spawnmap.ini
UIGameMode=Battle
UIMapName=Native move relay
PlayerCount=2
AIPlayers=0
Seed=77
Protocol=2
GameID=9871
Host=True
Port=48010
[Other1]
Name=Amber
Side=1
Color=4
IsSpectator=False
Port=48011
[SpawnLocations]
Multi1=1
Multi2=0
`;
export function moveMapText() {
    return `[Basic]
Name=Native move relay
NewINIFormat=4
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
[Infantry]
0=Blue,MECHANIC,256,20,22,1,Guard,0,None,0,0,0,0,0
1=Blue,MECHANIC,256,24,22,1,Guard,0,None,0,0,0,0,0
2=Amber,MECHANIC,256,26,24,1,Guard,0,None,0,0,0,0,0
`;
}
export const moveBindings:MoveBindings={
    format:'ra2-native-ground-moves-1',package:'Fixture 1.0',map:'Native move relay',seed:77,
    houses:[{stock:0,engine:1},{stock:1,engine:0}],
    objects:[{stock:66051,engine:1,ordinaryGroundMover:true}],
    groundCells:[{x:21,y:21,ordinaryGround:true},{x:23,y:23,ordinaryGround:true},{x:22,y:20,ordinaryGround:true}],
};
const oracle=[
    {tick:6,player:1,x:21,y:21},
    {tick:47,player:0,x:23,y:23},
    {tick:105,player:1,x:22,y:20},
];
export async function playNativeMoveRehearsal(file:Blob,generated:Uint8Array,b:MoveBindings=moveBindings) {
    const setup=await readNativeRecording(file),timeline=await readNativeEvents(file,undefined,'move-orders');
    if(setup.kind!=='setup'||timeline.kind!=='timeline')throw new Error('Unexpected fixture version.');
    const plan=bindNativeMoves(setup,timeline,b,generated);
    return {plan,match:playMoveFixture(generated,plan.orders)};
}
export function playIndependentMoveOracle() {
    return playMoveFixture(new TextEncoder().encode(moveMapText()));
}
function playMoveFixture(generated:Uint8Array,mapped?:BoundGroundMove[]) {
    const map=new MapFile(VirtualFile.fromBytes(generated,'spawnmap.ini'));
    const game=GameFactory.create(map as any,{getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),
        isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false},rules.clone(),art.clone(),new IniFile(),new IniFile(),[],
        77,1,{gameMode:0,gameSpeed:5,credits:1000,unitCount:0,maxSlots:2,shortGame:false,cratesAppear:false,
            superWeapons:false,humanPlayers:[
                {name:'Amber',countryId:1,colorId:4,startPos:0,teamId:0},
                {name:'Blue',countryId:0,colorId:1,startPos:1,teamId:1}],aiPlayers:[]} as any,
        {getById:()=>({type:GameModeType.Battle})},true,{},undefined,new BoxedVar(false),new BoxedVar(-1));
    const blue=game.getPlayerByName('Blue'),amber=game.getPlayerByName('Amber');
    game.init(blue);game.start();
    const at=(x:number,y:number)=>game.world.getAllObjects().find(o=>o.name==='MECHANIC'&&o.tile?.rx===x&&o.tile?.ry===y);
    const scout=at(20,22),blueDecoy=at(24,22),amberDecoy=at(26,24);
    if(!scout || scout.owner!==blue || scout.id!==moveBindings.objects[0].engine ||
        !blueDecoy || !amberDecoy || blueDecoy.owner!==blue || amberDecoy.owner!==amber)
        throw new Error('Independent authored object identity mismatch: '+JSON.stringify(game.world.getAllObjects().map(o=>[o.id,o.name,o.tile?.rx,o.tile?.ry])));
    const factory=new ActionFactory(),queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,blue.name);
    const turns=new SoloPlayTurnManager(game,blue,queue,undefined,{recordActions(){}});
    turns.init();
    const trace:number[][]=[],payloads:{tick:number;player:number;bytes:number[]}[]=[];
    const process=(action:any,tick:number)=>{
        payloads.push({tick,player:action.player.playerListIndex,bytes:[...action.serialize()]});
        action.process();
    };
    const preselect=(actor:any)=>{
        const action=factory.create(ActionType.SelectUnits);action.player=actor.owner;action.unitIds=[actor.id];
        action.process();
    };
    const report=()=>[game.currentTick,scout.tile.rx,scout.tile.ry,blueDecoy.tile.rx,blueDecoy.tile.ry,amberDecoy.tile.rx,amberDecoy.tile.ry];
    try {
        preselect(blueDecoy);preselect(amberDecoy);
        for(let i=0;i<180;i++) {
            trace.push(report());
            if(mapped) {
                for(const o of mapped.filter(v=>v.scheduledFrame===game.currentTick)) {
                    for(const bytes of encodeBoundMoveActions(o)) {
                        const a=factory.create(bytes.type);a.unserialize(bytes.bytes);a.player=game.getPlayer(bytes.player);
                        process(a,game.currentTick);
                    }
                }
            } else {
                // Hand-authored project action sequence, independent of native
                // writer record decoding and destination/identity projection.
                for(const order of oracle.filter(v=>v.tick===game.currentTick)) {
                    new ActionsApi(game as any,factory,queue,game.getPlayer(order.player))
                        .orderUnits([scout.id],OrderType.Move,order.x,order.y,false);
                    for(const action of queue.dequeueAll())process(action,game.currentTick);
                }
            }
            turns.doGameTurn(game.currentTick*turns.getTurnMillis());
        }
        trace.push(report());
        return {trace,payloads,checkpoints:[0,6,46,47,100,105,180].map(t=>trace[t])};
    } finally {turns.dispose();game.dispose();}
}
