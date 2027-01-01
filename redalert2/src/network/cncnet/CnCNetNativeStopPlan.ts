/** Explicit ordinary ground Stop rehearsal. YRRP v1 c69d7d7 and native
 * YRpp 5118a57; no assumptions about IDLE/Sleep or live execution. */
import { sameMapBytes, type NativeSetup } from './CnCNetNativeReplay';
import { requireNoDroppedHouseInputs,requireNoSelectionTriggerInputs, type NativeTarget, type NativeTimeline } from './CnCNetNativeEvents';
import type { MoveBindings } from './CnCNetNativeMovePlan';
import { DataStream } from '@/data/DataStream';
import { ActionType } from '@/game/action/ActionType';
import { OrderType } from '@/game/order/OrderType';

export interface StopBindings extends Omit<MoveBindings,'format'|'groundCells'> {
    format:'ra2-native-ground-stops-1';
}
export interface BoundGroundStop {
    kind:'stop-ground';
    capturedFrame:number;
    scheduledFrame:number;
    nativeHouse:number;
    nativeObject:number;
    enginePlayer:number;
    engineObject:number;
}
const int=(v:unknown,lo:number,hi:number):v is number=>
    typeof v==='number'&&Number.isSafeInteger(v)&&v>=lo&&v<=hi;
const nil=(t:NativeTarget)=>t?.id===0&&t?.rtti===0;
function bindIds(rows:unknown,max:number,min:number,maxStock:number,minEngine:number,maxEngine:number,mover=false) {
    if(!Array.isArray(rows)||rows.length<1||rows.length>max)throw new Error('Invalid explicit Stop identities.');
    const result=new Map<number,number>(),used=new Set<number>();
    for(const row of rows) {
        if(!row||!int(row.stock,min,maxStock)||!int(row.engine,minEngine,maxEngine)||
            result.has(row.stock)||used.has(row.engine)||(mover&&row.ordinaryGroundMover!==true))
            throw new Error('Invalid, duplicate or unqualified Stop identity.');
        result.set(row.stock,row.engine);used.add(row.engine);
    }
    return result;
}
export function bindNativeStops(setup:NativeSetup,timeline:NativeTimeline,b:StopBindings,generatedMap:Uint8Array) {
    if(!setup.closedCleanly||!timeline.clean)throw new Error('Use a cleanly finished native recording.');
    requireNoDroppedHouseInputs(timeline);
    requireNoSelectionTriggerInputs(timeline);
    if(!setup.launch||setup.scenarioKind==='campaign')throw new Error('Require a verified multiplayer launch setup.');
    if(!setup.effectiveMap||!generatedMap?.length||!sameMapBytes(setup.effectiveMap,generatedMap))
        throw new Error('Generated map differs from recording; no Stop plan emitted.');
    if(b?.format!=='ra2-native-ground-stops-1'||typeof b.package!=='string'||!b.package||b.package!==setup.packageLabel||
        typeof b.map!=='string'||!b.map||b.map!==setup.mapLabel||!Number.isSafeInteger(b.seed)||b.seed!==setup.seed)
        throw new Error('Stop binding package, map or seed does not match recording.');
    const houses=bindIds(b.houses,32,0,31,0,31),objects=bindIds(b.objects,4096,1,0x7fffffff,1,0xffffffff,true);
    const expected=timeline.stopOrderCount;
    if(!int(expected,1,1024)||timeline.preview.length!==expected)
        throw new Error('No complete bounded Stop order projection (maximum 1024).');
    const orders:BoundGroundStop[]=timeline.preview.map(o=>{
        const a=o.action;
        if(o.type!==4||a.kind!=='mission'||a.mission!==13||a.planning!==0||
            !nil(a.target)||!nil(a.destination)||!nil(a.follow))
            throw new Error('Unsupported native Stop variant at frame '+o.capture+' (formation, planning, target, destination or follow).');
        if(a.unit.rtti!==52||!int(a.unit.id,1,0x7fffffff))
            throw new Error('Native Stop requires a generic object handle at frame '+o.capture+'.');
        const player=houses.get(o.house),object=objects.get(a.unit.id);
        if(player===undefined||object===undefined)
            throw new Error('Missing explicit house or ground mover at frame '+o.capture+'.');
        return {kind:'stop-ground',capturedFrame:o.capture,scheduledFrame:o.execute,nativeHouse:o.house,
            nativeObject:a.unit.id,enginePlayer:player,engineObject:object};
    });
    return {orders,otherEvents:timeline.events-orders.length};
}
/** A native Whom handle is not the project's existing selection. Issue a
 * scoped singleton select then the ordinary non-targeted Stop action. */
export function encodeBoundStopActions(o:BoundGroundStop) {
    if(o?.kind!=='stop-ground'||!int(o.enginePlayer,0,31)||!int(o.engineObject,1,0xffffffff))
        throw new Error('Invalid bound ground Stop.');
    const select=new DataStream(4);select.dynamicSize=false;select.writeUint32(o.engineObject);
    return [
        {type:ActionType.SelectUnits,player:o.enginePlayer,bytes:select.toUint8Array()},
        {type:ActionType.OrderUnits,player:o.enginePlayer,bytes:Uint8Array.of(OrderType.Stop,0)},
    ];
}
