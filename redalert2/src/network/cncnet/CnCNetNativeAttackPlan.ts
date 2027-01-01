/** Local fictional RTS object-attack rehearsal projection for the pinned
 * YRRP v1 writer (c69d7d7) and YRpp 5118a57. No live action queue. */
import { sameMapBytes, type NativeSetup } from './CnCNetNativeReplay';
import { requireNoDroppedHouseInputs,requireNoSelectionTriggerInputs, type NativeTarget, type NativeTimeline } from './CnCNetNativeEvents';
import { DataStream } from '@/data/DataStream';
import { ActionType } from '@/game/action/ActionType';
import { OrderType } from '@/game/order/OrderType';

export interface AttackBindings {
    format:'ra2-native-target-attacks-1';
    package:string;
    map:string;
    seed:number;
    houses:{stock:number;engine:number}[];
    attackers:{stock:number;engine:number;ordinaryGroundAttacker:true}[];
    /** Independently identified stationary non-bridge ground target object and
     * its actual map cell; a native generic handle contains no tile coordinate. */
    targets:{stock:number;engine:number;stationaryGroundTarget:true;x:number;y:number}[];
}
export interface BoundTargetAttack {
    kind:'attack-target';
    capturedFrame:number;
    scheduledFrame:number;
    nativeHouse:number;
    nativeAttacker:number;
    nativeTarget:number;
    enginePlayer:number;
    engineAttacker:number;
    engineTarget:number;
    targetCell:{x:number;y:number};
}
const int=(v:unknown,lo:number,hi:number):v is number=>
    typeof v==='number'&&Number.isSafeInteger(v)&&v>=lo&&v<=hi;
function bindIds<T extends {stock:number;engine:number}>(rows:T[],limit:number,min:number,max:number,engineMin:number,engineMax:number,
    valid:(row:T)=>boolean) {
    if(!Array.isArray(rows)||rows.length<1||rows.length>limit)throw new Error('Invalid explicit attack identities.');
    const result=new Map<number,T>(),used=new Set<number>();
    for(const row of rows) {
        if(!row||!int(row.stock,min,max)||!int(row.engine,engineMin,engineMax)||
            result.has(row.stock)||used.has(row.engine)||!valid(row))
            throw new Error('Invalid, duplicate or unqualified attack identity.');
        result.set(row.stock,row);used.add(row.engine);
    }
    return result;
}
const nil=(t:NativeTarget)=>t?.id===0&&t?.rtti===0;

export function bindNativeAttacks(setup:NativeSetup,timeline:NativeTimeline,b:AttackBindings,generatedMap:Uint8Array) {
    if(!setup.closedCleanly||!timeline.clean)throw new Error('Use a cleanly finished native recording.');
    requireNoDroppedHouseInputs(timeline);
    requireNoSelectionTriggerInputs(timeline);
    if(!setup.launch||setup.scenarioKind==='campaign')throw new Error('Require a verified multiplayer launch setup.');
    if(!setup.effectiveMap||!generatedMap?.length||!sameMapBytes(setup.effectiveMap,generatedMap))
        throw new Error('Generated map differs from recording; no attack plan emitted.');
    if(b?.format!=='ra2-native-target-attacks-1'||typeof b.package!=='string'||!b.package||b.package!==setup.packageLabel||
        typeof b.map!=='string'||!b.map||b.map!==setup.mapLabel||!Number.isSafeInteger(b.seed)||b.seed!==setup.seed)
        throw new Error('Attack binding package, map or seed does not match recording.');
    const houses=bindIds(b.houses,32,0,31,0,31,()=>true);
    const attackers=bindIds(b.attackers,4096,1,0x7fffffff,1,0xffffffff,r=>r.ordinaryGroundAttacker===true);
    const targets=bindIds(b.targets,4096,1,0x7fffffff,1,0xffffffff,r=>r.stationaryGroundTarget===true&&int(r.x,0,511)&&int(r.y,0,511));
    const engineAttackers=new Set([...attackers.values()].map(r=>r.engine));
    if([...targets.values()].some(r=>attackers.has(r.stock)||engineAttackers.has(r.engine)))
        throw new Error('Overlapping attacker and stationary target bindings.');
    const expected=timeline.attackOrderCount;
    if(!int(expected,1,1024)||timeline.preview.length!==expected)
        throw new Error('No complete bounded attack order projection (maximum 1024).');
    const orders:BoundTargetAttack[]=timeline.preview.map(o=>{
        const a=o.action;
        if(o.type!==4||a.kind!=='mission'||a.mission!==1||a.planning!==0||!nil(a.follow)||!nil(a.destination))
            throw new Error('Unsupported native Attack variant at frame '+o.capture+' (formation, planning, follow or nonempty destination).');
        if(a.unit.rtti!==52||a.target.rtti!==52||!int(a.unit.id,1,0x7fffffff)||!int(a.target.id,1,0x7fffffff)||a.unit.id===a.target.id)
            throw new Error('Native Attack requires two distinct generic object handles at frame '+o.capture+'.');
        const h=houses.get(o.house),unit=attackers.get(a.unit.id),target=targets.get(a.target.id);
        if(!h||!unit||!target)throw new Error('Missing explicit house, attacker or stationary target at frame '+o.capture+'.');
        return {kind:'attack-target',capturedFrame:o.capture,scheduledFrame:o.execute,
            nativeHouse:o.house,nativeAttacker:a.unit.id,nativeTarget:a.target.id,
            enginePlayer:h.engine,engineAttacker:unit.engine,engineTarget:target.engine,
            targetCell:{x:target.x,y:target.y}};
    });
    return {orders,otherEvents:timeline.events-orders.length};
}
/** Exactly the normal project selection plus unqueued object-target Attack
 * serialization. The tile is a separately observed stationary target cell,
 * not derived from or confused with the native handle. */
export function encodeBoundAttackActions(o:BoundTargetAttack) {
    const cell=o?.targetCell;
    if(o?.kind!=='attack-target'||!int(o.enginePlayer,0,31)||!int(o.engineAttacker,1,0xffffffff)||
        !int(o.engineTarget,1,0xffffffff)||o.engineAttacker===o.engineTarget||!int(cell?.x,0,511)||!int(cell?.y,0,511))
        throw new Error('Invalid bound target attack.');
    const select=new DataStream(4);select.dynamicSize=false;select.writeUint32(o.engineAttacker);
    const attack=new DataStream(11);attack.dynamicSize=false;
    attack.writeUint8(OrderType.Attack);attack.writeUint8(4); // explicit object ID, normal unqueued mode
    attack.writeUint16(cell.x);attack.writeUint16(cell.y);
    attack.writeUint8(0);attack.writeUint32(o.engineTarget);
    return [
        {type:ActionType.SelectUnits,player:o.enginePlayer,bytes:select.toUint8Array()},
        {type:ActionType.OrderUnits,player:o.enginePlayer,bytes:attack.toUint8Array()},
    ];
}
