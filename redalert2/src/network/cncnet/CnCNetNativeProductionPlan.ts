/** Offline, strict ordinary land-structure native action projection for the
 * pinned YRRP v1 writer c69d7d7 and YRpp 5118a57. No native timing, live input,
 * simulation import, network packet, or stock-client compatibility claim. */
import { sameMapBytes, type NativeRecordedStart, type NativeSetup } from './CnCNetNativeReplay';
import { requireNoDroppedHouseInputs,requireNoSelectionTriggerInputs, type NativeOrder, type NativeTimeline } from './CnCNetNativeEvents';
import { ActionType } from '@/game/action/ActionType';
import { UpdateType } from '@/game/action/UpdateQueueAction';
import { QueueType } from '@/game/player/production/ProductionQueue';
import { ObjectType } from '@/engine/type/ObjectType';
import { TerrainType } from '@/engine/type/TerrainType';
import { DataStream } from '@/data/DataStream';
import type { Game } from '@/game/Game';

export interface ProductionBindings {
    format:'ra2-native-ordinary-structures-1';
    package:string;
    map:string;
    seed:number;
    /** Independently observed original startup; not an engine RNG transplant. */
    recordedStart:NativeRecordedStart;
    houses:readonly {stock:number;engine:number;name:string}[];
    /** Native BuildingType heap order is separately observed, never inferred
     * from project rule index or map INI order. */
    types:readonly {nativeRtti:7;nativeHeap:number;name:string;engineIndex:number;ordinaryLandStructures:true}[];
    cells:readonly {x:number;y:number;ordinaryGround:true}[];
}
interface BoundProductionBase {
    capturedFrame:number;
    scheduledFrame:number;
    nativeHouse:number;
    nativeRtti:7;
    nativeHeap:number;
    name:string;
    engineIndex:number;
    enginePlayer:number;
    playerName:string;
}
export type BoundProductionOrder=BoundProductionBase & (
    {kind:'produce-structure'} | {kind:'place-structure';cell:{x:number;y:number}}
);
const int=(x:unknown,min:number,max:number):x is number=>
    typeof x==='number'&&Number.isSafeInteger(x)&&x>=min&&x<=max;
const display=(x:unknown):x is string=>typeof x==='string'&&x.length>0&&x.length<=512&&!/[\u0000-\u001f\u007f]/.test(x);
const typeName=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9_.-]{1,80}$/.test(x);
const cellId=(x:number,y:number)=>x+512*y;
function validStart(s:NativeRecordedStart|undefined) {
    return !!s&&[3,4].includes(s.gameMode)&&int(s.uniqueIdCounter,0,0x7fffffff)&&int(s.seed,-0x80000000,0x7fffffff)&&
        int(s.randomNext1,0,249)&&int(s.randomNext2,0,249)&&int(s.gameSpeed,0,6)&&Array.isArray(s.randomizerTable)&&
        s.randomizerTable.length===250&&Array.from(s.randomizerTable).every(v=>int(v,0,0xffffffff));
}
function equalStart(a:NativeRecordedStart,b:NativeRecordedStart) {
    return a.gameMode===b.gameMode&&a.uniqueIdCounter===b.uniqueIdCounter&&a.seed===b.seed&&
        a.randomNext1===b.randomNext1&&a.randomNext2===b.randomNext2&&a.gameSpeed===b.gameSpeed&&
        a.randomizerTable.every((v,i)=>v===b.randomizerTable[i]);
}
/** Shared identity admission for the two strict collectors; pure and read-only. */
export function validateProductionBindings(setup:NativeSetup,b:ProductionBindings) {
    if(b?.format!=='ra2-native-ordinary-structures-1'||!display(b.package)||b.package!==setup.packageLabel||
        !display(b.map)||b.map!==setup.mapLabel||!int(b.seed,-0x80000000,0x7fffffff)||b.seed!==setup.seed||
        b.seed!==setup.launch?.seed||b.map!==setup.launch?.mapName)
        throw new Error('Production binding package, map or seed does not match recording.');
    if(!validStart(setup.recordedStart)||!validStart(b.recordedStart)||
        !equalStart(setup.recordedStart!,b.recordedStart)||setup.recordedStart!.seed!==b.seed)
        throw new Error('Missing or differing independent native startup state.');
    // Deliberately small human-only, non-observer slice. Launch list slot
    // order is not native HouseClass order or the project's PlayerList order.
    const roster=setup.launch!.players;
    if(!Array.isArray(b.houses)||b.houses.length!==roster.length||roster.length<2||roster.length>8||
        setup.launch!.aiCount!==0||roster.some(p=>p.spectator))
        throw new Error('Require complete independent ordinary human house identities.');
    const houses=new Map<number,ProductionBindings['houses'][number]>(),
        engineHouses=new Set<number>(),houseNames=new Set<string>();
    for(const r of b.houses){
        if(!r||!int(r.stock,0,31)||!int(r.engine,0,31)||!display(r.name)||houses.has(r.stock)||
            engineHouses.has(r.engine)||houseNames.has(r.name.toLowerCase())||!roster.some(p=>p.name===r.name))
            throw new Error('Invalid, duplicate or mismatched production house identity.');
        houses.set(r.stock,r);engineHouses.add(r.engine);houseNames.add(r.name.toLowerCase());
    }
    if(!Array.isArray(b.types)||b.types.length<1||b.types.length>1024)
        throw new Error('Require explicit native heap and project structure identities.');
    const types=new Map<number,ProductionBindings['types'][number]>(),
        engineTypes=new Set<number>(),typeNames=new Set<string>();
    for(const r of b.types){
        if(!r||r.nativeRtti!==7||!int(r.nativeHeap,0,0x7fffffff)||!int(r.engineIndex,0,0xffffffff)||
            !typeName(r.name)||r.ordinaryLandStructures!==true||types.has(r.nativeHeap)||
            engineTypes.has(r.engineIndex)||typeNames.has(r.name.toLowerCase()))
            throw new Error('Invalid, duplicate or unsupported production type identity.');
        types.set(r.nativeHeap,r);engineTypes.add(r.engineIndex);typeNames.add(r.name.toLowerCase());
    }
    if(!Array.isArray(b.cells)||b.cells.length<1||b.cells.length>1024)
        throw new Error('Require independently observed ordinary ground placement cells.');
    const cells=new Set<number>();
    for(const r of b.cells){
        if(!r||!int(r.x,0,511)||!int(r.y,0,511)||r.ordinaryGround!==true||cells.has(cellId(r.x,r.y)))
            throw new Error('Invalid, duplicate or unsupported production placement cell.');
        cells.add(cellId(r.x,r.y));
    }
    return {houses,types,cells};
}

/** Shared ordinary land BuildingType order binding after complete tape admission.
 * The caller must separately enforce strict coverage and order scheduling. */
export function bindOrdinaryLandStructureOrder(
    o:NativeOrder,{houses,types,cells}:ReturnType<typeof validateProductionBindings>
):BoundProductionOrder {
    const a=o.action;
    if((o.type!==14&&o.type!==11)||a.kind!=='production'||a.rtti!==7||a.naval!==false||
        !int(a.index,0,0x7fffffff)||(o.type===14&&a.cell!==undefined))
        throw new Error('Unsupported native ordinary land BuildingType Produce/Place at frame '+o.capture+'.');
    const house=houses.get(o.house),building=types.get(a.index);
    if(!house||!building)throw new Error('Missing exact independent production house or native heap binding at frame '+o.capture+'.');
    const base:BoundProductionBase={capturedFrame:o.capture,scheduledFrame:o.execute,nativeHouse:o.house,
        nativeRtti:7,nativeHeap:a.index,name:building.name,engineIndex:building.engineIndex,
        enginePlayer:house.engine,playerName:house.name};
    if(o.type===14)return {...base,kind:'produce-structure'};
    const c=a.cell;
    if(!int(c?.x,0,511)||!int(c?.y,0,511)||!cells.has(cellId(c.x,c.y)))
        throw new Error('Missing exact independently identified ordinary ground Place cell at frame '+o.capture+'.');
    return {...base,kind:'place-structure',cell:{x:c.x,y:c.y}};
}

/** Emit a read-only plan, preserving native recorded evidence separately
 * from explicitly bound project identity. Not a complete native replay. */
export function bindNativeProduction(setup:NativeSetup,timeline:NativeTimeline,b:ProductionBindings,generatedMap:Uint8Array) {
    if(!setup.closedCleanly||!timeline.clean)throw new Error('Use a cleanly finished native recording.');
    requireNoDroppedHouseInputs(timeline);
    requireNoSelectionTriggerInputs(timeline);
    if(!setup.launch||setup.scenarioKind!=='other')throw new Error('Require a verified multiplayer launch setup.');
    if(!setup.effectiveMap||!generatedMap?.length||!sameMapBytes(setup.effectiveMap,generatedMap))
        throw new Error('Generated map differs from recording; no production plan emitted.');
    if(!int(setup.frames,0,0x7fffffff)||timeline.firstFrame!==0||timeline.lastFrame!==setup.frames)
        throw new Error('Require native record coverage from frame zero through the clean header last frame.');
    const count=timeline.productionOrderCount;
    if(!int(count,1,1024)||count!==timeline.events||count!==timeline.decodedOrders||
        count!==timeline.preview.length||timeline.otherEvents!==0||timeline.extensionEvents!==0)
        throw new Error('No complete bounded strict production-only projection (maximum 1024).');
    const identities=validateProductionBindings(setup,b);
    let prior=-1;
    const orders:BoundProductionOrder[]=timeline.preview.map(o=>{
        if(!int(o.capture,0,setup.frames!)||o.capture<=prior||o.execute!==o.capture)
            throw new Error('Require one zero-delta production event per strictly increasing native frame.');
        prior=o.capture;
        return bindOrdinaryLandStructureOrder(o,identities);
    });
    return {orders,otherEvents:0 as const};
}

/** Verify actual loaded project identities in a fresh offline world before
 * exposing any project action bytes. The caller constructs that world from
 * the supplied generated map and independently established rules. The plan
 * cannot establish native/project startup equivalence or a frame phase. */
export function prepareNativeProductionRehearsal(
    setup:NativeSetup,timeline:NativeTimeline,b:ProductionBindings,generatedMap:Uint8Array,game:Game
) {
    const plan=bindNativeProduction(setup,timeline,b,generatedMap);
    verifyNativeProductionWorld(b,game);
    const actions=plan.orders.map(encodeBoundProductionAction);
    return {plan,actions};
}

/** Shared read-only validation of the actual fresh project world.
 * Invoked only after complete tape and manifest admission. */
export function verifyNativeProductionWorld(b:ProductionBindings,game:Game):void {
    if(!game||game.currentTick!==0||game.campaignMode||game.rules.npatchEdition!=='none'||
        game.rules.phobosEdition!=='none'||game.gameOpts.gameSpeed!==b.recordedStart.gameSpeed)
        throw new Error('Require a fresh ordinary project world with matching declared speed.');
    const combatants=game.getCombatants();
    if(combatants.length!==b.houses.length)throw new Error('Loaded project human roster differs.');
    const players=b.houses.map(h=>{
        const p=game.getPlayerByName(h.name);
        if(!combatants.includes(p)||p.isAi||p.isObserver||p.isNeutral||!p.production||
            game.getPlayerNumber(p)!==h.engine||game.getPlayer(h.engine)!==p)
            throw new Error('Loaded project house identity differs: '+h.name+'.');
        return p;
    });
    for(const t of b.types){
        const r=game.rules.getBuilding(t.name);
        if(!r||r.name!==t.name||r.type!==ObjectType.Building||r.index!==t.engineIndex||
            game.rules.getTechnoByInternalId(t.engineIndex,ObjectType.Building)!==r||
            r.naval||r.waterBound||r.isBaseDefense||r.powersUpBuilding||r.upgradeSlots||
            r.freeUnit||r.secretLab||r.factory||r.constructionYard||r.superWeapon||
            players.some(p=>p.production!.getQueueTypeForObject(r)!==QueueType.Structures))
            throw new Error('Loaded project type differs or is not an ordinary land structure: '+t.name+'.');
    }
    for(const c of b.cells){
        const tile=game.map.tiles.getByMapCoords(c.x,c.y);
        if(!tile||tile.rx!==c.x||tile.ry!==c.y||tile.rampType!==0||
            ![TerrainType.Clear,TerrainType.Pavement,TerrainType.Dirt,TerrainType.Rough].includes(tile.terrainType)||
            tile.onBridgeLandType!==undefined||game.map.tileOccupation.getBridgeOnTile(tile))
            throw new Error('Loaded project cell differs or is not ordinary ground: '+c.x+','+c.y+'.');
    }
}

/** Shared low-level wire encoder for one already-validated project structure Add.
 * The caller must independently establish admission and identity. */
export function encodeProjectStructureQueueAdd(engineIndex:number) {
    const data=new DataStream(9);data.dynamicSize=false;
    data.writeUint8(QueueType.Structures);data.writeUint8(UpdateType.Add);
    data.writeUint32(engineIndex);data.writeUint8(ObjectType.Building);data.writeUint16(1);
    return data.toUint8Array();
}

/** Encode one already-bound ordinary project production action. */
export function encodeBoundProductionAction(o:BoundProductionOrder) {
    const produce=o.kind==='produce-structure';
    let bytes:Uint8Array;
    if(produce) bytes=encodeProjectStructureQueueAdd(o.engineIndex);
    else {
        const data=new DataStream(8);data.dynamicSize=false;
        data.writeUint32(o.engineIndex);data.writeUint16(o.cell.x);data.writeUint16(o.cell.y);
        bytes=data.toUint8Array();
    }
    return {capturedFrame:o.capturedFrame,scheduledFrame:o.scheduledFrame,
        type:produce?ActionType.UpdateQueue:ActionType.PlaceBuilding,
        player:o.enginePlayer,bytes};
}
