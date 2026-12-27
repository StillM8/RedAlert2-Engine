// Asset-free fictional RTS match. The original input bytes come from the
// pinned public writer; control uses the ordinary project action API instead.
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
import { EventType } from '@/game/event/EventType';
import { SoloPlayTurnManager } from '@/network/gamestate/SoloPlayTurnManager';
import { bindNativeAttacks,encodeBoundAttackActions,type AttackBindings,type BoundTargetAttack } from '@/network/cncnet/CnCNetNativeAttackPlan';
import { readNativeRecording } from '@/network/cncnet/CnCNetNativeReplay';
import { readNativeEvents } from '@/network/cncnet/CnCNetNativeEvents';
import { rules,art,solidOverlayPack } from './AuthoredRelayContent';
import { moveLaunch } from './CnCNetNativeMoveScenario';

export const attackLaunch=moveLaunch.replace('Native move relay','Native target relay').replace('GameID=9871','GameID=9872');
export function attackMapText() {
    return `[Basic]
Name=Native target relay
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
[Structures]
0=Amber,DEPOT,256,27,22,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,26,25,0,None,0,0,1,Guard,0,0,0,0,0
2=Amber,DEPOT,256,31,24,0,None,0,0,1,Guard,0,0,0,0,0
[Infantry]
0=Blue,MECHANIC,256,24,19,1,Guard,0,None,0,0,0,0,0
1=Amber,MECHANIC,256,27,24,1,Guard,0,None,0,0,0,0,0
[Units]
0=Blue,RELAY,256,20,22,0,Guard,None,0,0,0,0,0,0
`;
}
export const attackBindings:AttackBindings={
    format:'ra2-native-target-attacks-1',package:'Fixture 1.0',map:'Native target relay',seed:77,
    houses:[{stock:0,engine:1},{stock:1,engine:0}],
    attackers:[{stock:66051,engine:6,ordinaryGroundAttacker:true}],
    targets:[{stock:131844,engine:1,stationaryGroundTarget:true,x:27,y:22},
        {stock:131845,engine:2,stationaryGroundTarget:true,x:26,y:25}],
};
const oracle=[{tick:6,player:0,targetIndex:0},{tick:47,player:1,targetIndex:0},{tick:105,player:1,targetIndex:1}];
export async function playNativeAttackRehearsal(file:Blob,generated:Uint8Array,b:AttackBindings=attackBindings) {
    const setup=await readNativeRecording(file),timeline=await readNativeEvents(file,undefined,'attack-orders');
    if(setup.kind!=='setup'||timeline.kind!=='timeline')throw new Error('Unexpected fixture version.');
    const plan=bindNativeAttacks(setup,timeline,b,generated);
    return {plan,match:playAttackFixture(generated,plan.orders)};
}
export function playIndependentAttackOracle() { return playAttackFixture(new TextEncoder().encode(attackMapText())); }

function playAttackFixture(generated:Uint8Array,mapped?:BoundTargetAttack[]) {
    const config=rules.clone().mergeWith(new IniFile(`[General]
NormalTargetingDelay=4
GuardAreaTargetingDelay=4
[VehicleTypes]
1=RELAY
[RELAY]
Owner=Indigo,Ochre
Strength=200
Sight=12
Speed=6
ROT=12
Turret=yes
IsSelectableCombatant=yes
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Primary=RelayToken
CanPassiveAquire=no
[RelayToken]
Damage=11
ROF=20
Range=9
Speed=100
Projectile=RelayVisual
Warhead=DAMAGE
[RelayVisual]
Inviso=yes
AG=yes
[DEPOT]
Strength=2000
ThreatPosed=20
`));
    const graphics=art.clone().mergeWith(new IniFile('[RELAY]\nVoxel=yes'));
    const map=new MapFile(VirtualFile.fromBytes(generated,'spawnmap.ini'));
    const game=GameFactory.create(map as any,{getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),
        isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false},config,graphics,new IniFile(),new IniFile(),[],
        77,1,{gameMode:0,gameSpeed:5,credits:1000,unitCount:0,maxSlots:2,shortGame:false,cratesAppear:false,
            superWeapons:false,humanPlayers:[
                {name:'Amber',countryId:1,colorId:4,startPos:0,teamId:0},
                {name:'Blue',countryId:0,colorId:1,startPos:1,teamId:1}],aiPlayers:[]} as any,
        {getById:()=>({type:GameModeType.Battle})},true,{},undefined,new BoxedVar(false),new BoxedVar(-1));
    const blue=game.getPlayerByName('Blue'),amber=game.getPlayerByName('Amber');
    game.init(blue);game.start();
    const at=(name:string,x:number,y:number)=>game.world.getAllObjects().find(o=>o.name===name&&o.tile?.rx===x&&o.tile?.ry===y) as any;
    const actor=at('RELAY',20,22),first=at('DEPOT',27,22),second=at('DEPOT',26,25),unrelated=at('DEPOT',31,24);
    const blueDecoy=at('MECHANIC',24,19),amberDecoy=at('MECHANIC',27,24);
    if(!actor||actor.owner!==blue||actor.id!==attackBindings.attackers[0].engine||
        !first||first.owner!==amber||first.id!==attackBindings.targets[0].engine||
        !second||second.owner!==amber||second.id!==attackBindings.targets[1].engine||
        !unrelated||!blueDecoy||!amberDecoy)
        throw new Error('Independent authored identity mismatch: '+JSON.stringify(game.world.getAllObjects().map(o=>[o.id,o.name,o.tile?.rx,o.tile?.ry])));
    const factory=new ActionFactory(),queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,blue.name);
    const turns=new SoloPlayTurnManager(game,blue,queue,undefined,{recordActions(){}});
    turns.init();
    const payloads:{tick:number;player:number;bytes:number[]}[]=[],trace:number[][]=[];
    let shots=0;
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===actor)shots++;});
    const process=(action:any,tick:number)=>{
        payloads.push({tick,player:action.player.playerListIndex,bytes:[...action.serialize()]});action.process();
    };
    const preselect=(o:any)=>{const a=factory.create(ActionType.SelectUnits);a.player=o.owner;a.unitIds=[o.id];a.process();};
    const report=()=>[game.currentTick,first.healthTrait.getHitPoints(),second.healthTrait.getHitPoints(),
        unrelated.healthTrait.getHitPoints(),shots,actor.tile.rx,actor.tile.ry,
        blueDecoy.tile.rx,blueDecoy.tile.ry,amberDecoy.tile.rx,amberDecoy.tile.ry];
    try {
        preselect(blueDecoy);preselect(amberDecoy);
        for(let i=0;i<180;i++){
            trace.push(report());
            if(mapped){
                for(const o of mapped.filter(v=>v.scheduledFrame===game.currentTick)){
                    for(const cmd of encodeBoundAttackActions(o)){
                        const a=factory.create(cmd.type);a.unserialize(cmd.bytes);a.player=game.getPlayer(cmd.player);
                        process(a,game.currentTick);
                    }
                }
            }else{
                for(const order of oracle.filter(v=>v.tick===game.currentTick)){
                    const target=[first,second][order.targetIndex];
                    new ActionsApi(game as any,factory,queue,game.getPlayer(order.player)).orderUnits([actor.id],OrderType.Attack,target.id);
                    for(const a of queue.dequeueAll())process(a,game.currentTick);
                }
            }
            turns.doGameTurn(game.currentTick*turns.getTurnMillis());
        }
        trace.push(report());
        return {trace,payloads,checkpoints:[0,6,46,47,100,105,180].map(t=>trace[t])};
    }finally{turns.dispose();game.dispose();}
}
