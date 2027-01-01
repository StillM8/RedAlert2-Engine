/** Bounded offline ordinary ground-move projection for pinned YRRP v1
 * (writer c69d7d7, YRpp 5118a57). No live game, socket or timing controller. */
import { sameMapBytes, type NativeSetup } from './CnCNetNativeReplay';
import { requireNoDroppedHouseInputs,requireNoSelectionTriggerInputs, type NativeTarget, type NativeTimeline } from './CnCNetNativeEvents';
import { DataStream } from '@/data/DataStream';
import { ActionType } from '@/game/action/ActionType';
import { OrderType } from '@/game/order/OrderType';
import { TargetBridgeMode } from '@/game/Target';

export interface MoveBindings {
    format: 'ra2-native-ground-moves-1';
    package: string;
    map: string;
    seed: number;
    houses: {stock:number;engine:number}[];
    /** Independently observed ordinary ground-mobile object identities. */
    objects: {stock:number;engine:number;ordinaryGroundMover:true}[];
    /** Independently verified non-bridge ground destination cells of this map. */
    groundCells: {x:number;y:number;ordinaryGround:true}[];
}
export interface BoundGroundMove {
    kind: 'move-ground';
    capturedFrame: number;
    scheduledFrame: number;
    nativeHouse: number;
    nativeObject: number;
    nativeCell: number;
    enginePlayer: number;
    engineObject: number;
    destination: {x:number;y:number};
}
const int=(x:unknown,min:number,max:number):x is number=>
    typeof x==='number' && Number.isSafeInteger(x) && x>=min && x<=max;
function bindIds(rows:unknown,max:number,stockMin:number,stockMax:number,engineMin:number,engineMax:number,mover=false) {
    if(!Array.isArray(rows) || rows.length<1 || rows.length>max) throw new Error('Invalid explicit move identities.');
    const result=new Map<number,number>(),used=new Set<number>();
    for(const r of rows) {
        if(!r || !int(r.stock,stockMin,stockMax) || !int(r.engine,engineMin,engineMax) ||
            result.has(r.stock) || used.has(r.engine) || (mover && r.ordinaryGroundMover!==true))
            throw new Error('Invalid, duplicate or unqualified move identity.');
        result.set(r.stock,r.engine);used.add(r.engine);
    }
    return result;
}
function nil(target:NativeTarget) {return target?.id===0 && target?.rtti===0;}
/** YRpp TargetClass Cell encodes X + 1000*Y; the pinned MapClass has a
 * 512-cell stride and 0x40000 cells. Do not interpret it as the heap index. */
function cell(id:number) {
    const x=id%1000,y=Math.floor(id/1000);
    if(!int(id,0,511511) || x>511 || y>511) throw new Error('Native move destination is not a bounded map cell.');
    return {x,y};
}

export function bindNativeMoves(setup:NativeSetup,timeline:NativeTimeline,b:MoveBindings,generatedMap:Uint8Array) {
    if(!setup.closedCleanly || !timeline.clean) throw new Error('Use a cleanly finished native recording.');
    requireNoDroppedHouseInputs(timeline);
    requireNoSelectionTriggerInputs(timeline);
    if(!setup.launch || setup.scenarioKind==='campaign') throw new Error('Require a verified multiplayer launch setup.');
    if(!setup.effectiveMap || !generatedMap?.length || !sameMapBytes(setup.effectiveMap,generatedMap))
        throw new Error('Generated map differs from recording; no move plan emitted.');
    if(b?.format!=='ra2-native-ground-moves-1' || typeof b.package!=='string' || !b.package || b.package!==setup.packageLabel ||
        typeof b.map!=='string' || !b.map || b.map!==setup.mapLabel ||
        !Number.isSafeInteger(b.seed) || b.seed!==setup.seed)
        throw new Error('Move binding package, map or seed does not match recording.');
    const houses=bindIds(b.houses,32,0,31,0,31);
    const objects=bindIds(b.objects,4096,1,0x7fffffff,1,0xffffffff,true);
    const destinations=new Set<number>();
    if(!Array.isArray(b.groundCells) || b.groundCells.length<1 || b.groundCells.length>1024)
        throw new Error('Independently verified ground destination cells are required.');
    for(const c of b.groundCells) {
        if(!c || !int(c.x,0,511) || !int(c.y,0,511) || c.ordinaryGround!==true || destinations.has(c.x+1000*c.y))
            throw new Error('Invalid, duplicate or unqualified ground destination cell.');
        destinations.add(c.x+1000*c.y);
    }
    const relevant=timeline.moveOrderCount;
    if(!int(relevant,1,1024) || timeline.preview.length!==relevant)
        throw new Error('No complete bounded move order projection (maximum 1024).');
    const orders:BoundGroundMove[]=timeline.preview.map(o=>{
        const a=o.action;
        if(o.type!==4 || a.kind!=='mission' || a.mission!==2 || a.planning!==0 ||
            !nil(a.follow) || !nil(a.target))
            throw new Error('Unsupported native Move variant at frame '+o.capture+' (formation, planning, follow or nonempty target).');
        if(a.unit.rtti!==52 || !int(a.unit.id,1,0x7fffffff) || a.destination.rtti!==11)
            throw new Error('Native Move requires a generic object and explicit cell destination at frame '+o.capture+'.');
        const dest=cell(a.destination.id);
        if(!destinations.has(a.destination.id))
            throw new Error('Missing independently verified ground destination at frame '+o.capture+'.');
        const player=houses.get(o.house),object=objects.get(a.unit.id);
        if(player===undefined || object===undefined)throw new Error('Missing explicit house or mover at frame '+o.capture+'.');
        return {kind:'move-ground',capturedFrame:o.capture,scheduledFrame:o.execute,
            nativeHouse:o.house,nativeObject:a.unit.id,nativeCell:a.destination.id,
            enginePlayer:player,engineObject:object,destination:dest};
    });
    return {orders,otherEvents:timeline.events-orders.length};
}
/** Match the project factories' actual wire payload: select one explicit
 * object, then an unqueued Move to the independently identified ground cell.
 * Never inject into an existing session or presume native event timing. */
export function encodeBoundMoveActions(o:BoundGroundMove) {
    const d=o?.destination;
    if(o?.kind!=='move-ground' || !int(o.enginePlayer,0,31) || !int(o.engineObject,1,0xffffffff) ||
        !int(d?.x,0,511) || !int(d?.y,0,511))throw new Error('Invalid bound ground move.');
    const select=new DataStream(4);select.dynamicSize=false;select.writeUint32(o.engineObject);
    const move=new DataStream(12);move.dynamicSize=false;
    move.writeUint8(OrderType.Move);
    move.writeUint8(5); // explicit bridge-mode, no object, unqueued
    move.writeUint16(d.x);move.writeUint16(d.y);
    move.writeUint8(0);move.writeUint32(0);move.writeUint8(TargetBridgeMode.Ground);
    return [
        {type:ActionType.SelectUnits,player:o.enginePlayer,bytes:select.toUint8Array()},
        {type:ActionType.OrderUnits,player:o.enginePlayer,bytes:move.toUint8Array()},
    ];
}
