// Independent authored motion control: a genuine in-progress project Move
// is interrupted using normal Stop, then a second explicit Move resumes.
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
import { bindNativeStops,encodeBoundStopActions,type StopBindings,type BoundGroundStop } from '@/network/cncnet/CnCNetNativeStopPlan';
import { readNativeRecording } from '@/network/cncnet/CnCNetNativeReplay';
import { readNativeEvents } from '@/network/cncnet/CnCNetNativeEvents';
import { rules,art } from './AuthoredRelayContent';
import { moveMapText,moveLaunch,moveBindings } from './CnCNetNativeMoveScenario';

export const stopLaunch=moveLaunch.replace('Native move relay','Native Stop relay').replace('GameID=9871','GameID=9873');
export const stopMapText=()=>moveMapText().replace('Native move relay','Native Stop relay');
export const stopMoveBindings:MoveBindings={...moveBindings,map:'Native Stop relay',
    groundCells:[{x:29,y:25,ordinaryGround:true},{x:22,y:20,ordinaryGround:true}]};
export const stopBindings:StopBindings={format:'ra2-native-ground-stops-1',package:'Fixture 1.0',
    map:'Native Stop relay',seed:77,houses:moveBindings.houses,objects:moveBindings.objects};
type BoundCommand=BoundGroundStop|BoundGroundMove;
const oracle=[
    {tick:6,player:1,kind:'move',x:29,y:25},
    {tick:9,player:0,kind:'stop'},
    {tick:18,player:1,kind:'stop'},
    {tick:105,player:1,kind:'move',x:22,y:20},
    {tick:109,player:0,kind:'stop'},
];
export async function playNativeStopRehearsal(file:Blob,generated:Uint8Array,stops:StopBindings=stopBindings,moves:MoveBindings=stopMoveBindings) {
    const setup=await readNativeRecording(file),st=await readNativeEvents(file,undefined,'stop-orders'),mt=await readNativeEvents(file,undefined,'move-orders');
    if(setup.kind!=='setup'||st.kind!=='timeline'||mt.kind!=='timeline')throw new Error('Unexpected fixture version.');
    const stopPlan=bindNativeStops(setup,st,stops,generated),movePlan=bindNativeMoves(setup,mt,moves,generated);
    // Only this authored scenario deliberately rehearses the chosen schedule;
    // a native recording's frame number is NOT a generic project tick.
    const commands:BoundCommand[]=[...stopPlan.orders,...movePlan.orders].sort((a,b)=>a.scheduledFrame-b.scheduledFrame);
    return {stopPlan,movePlan,match:playStopFixture(generated,commands)};
}
export function playIndependentStopOracle() { return playStopFixture(new TextEncoder().encode(stopMapText())); }
function playStopFixture(generated:Uint8Array,mapped?:BoundCommand[]) {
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
    const at=(x:number,y:number)=>game.world.getAllObjects().find(o=>o.name==='MECHANIC'&&o.tile?.rx===x&&o.tile?.ry===y) as any;
    const scout=at(20,22),blueDecoy=at(24,22),amberDecoy=at(26,24);
    if(!scout||scout.owner!==blue||scout.id!==stopBindings.objects[0].engine||
        !blueDecoy||blueDecoy.owner!==blue||!amberDecoy||amberDecoy.owner!==amber)
        throw new Error('Independent authored identity mismatch.');
    const factory=new ActionFactory(),queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,blue.name);
    const turns=new SoloPlayTurnManager(game,blue,queue,undefined,{recordActions(){}});
    turns.init();
    const payloads:{tick:number;player:number;bytes:number[]}[]=[],trace:number[][]=[];
    const process=(a:any,tick:number)=>{payloads.push({tick,player:a.player.playerListIndex,bytes:[...a.serialize()]});a.process();};
    const preselect=(o:any)=>{const a=factory.create(ActionType.SelectUnits);a.player=o.owner;a.unitIds=[o.id];a.process();};
    const report=()=>[game.currentTick,scout.tile.rx,scout.tile.ry,
        +scout.unitOrderTrait.getTasks().some((t:any)=>t.isMoveTask&&!t.isCancelling()),+scout.moveTrait.isMoving(),
        blueDecoy.tile.rx,blueDecoy.tile.ry,amberDecoy.tile.rx,amberDecoy.tile.ry];
    try {
        preselect(blueDecoy);preselect(amberDecoy);
        for(let i=0;i<180;i++){
            trace.push(report());
            if(mapped){
                for(const o of mapped.filter(v=>v.scheduledFrame===game.currentTick)){
                    const commands=o.kind==='stop-ground'?encodeBoundStopActions(o):encodeBoundMoveActions(o);
                    for(const cmd of commands){
                        const a=factory.create(cmd.type);a.unserialize(cmd.bytes);a.player=game.getPlayer(cmd.player);
                        process(a,game.currentTick);
                    }
                }
            }else{
                for(const o of oracle.filter(v=>v.tick===game.currentTick)){
                    const api=new ActionsApi(game as any,factory,queue,game.getPlayer(o.player));
                    if(o.kind==='stop')api.orderUnits([scout.id],OrderType.Stop);
                    else api.orderUnits([scout.id],OrderType.Move,o.x,o.y,false);
                    for(const a of queue.dequeueAll())process(a,game.currentTick);
                }
            }
            turns.doGameTurn(game.currentTick*turns.getTurnMillis());
        }
        trace.push(report());
        return {trace,payloads,checkpoints:[0,6,9,10,17,18,19,40,100,105,109,110,180].map(t=>trace[t])};
    }finally{turns.dispose();game.dispose();}
}
