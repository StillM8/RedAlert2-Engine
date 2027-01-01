/** Strict bounded offline mixed ordinary structure + singleton unarmed
 * foot-infantry Move rehearsal for YRRP v1 c69d7d7 / YRpp 5118a57.
 * No native tick alignment, stock playback, live input queue or networking. */
import {sameMapBytes,type NativeSetup} from './CnCNetNativeReplay';
import {requireNoDroppedHouseInputs,requireNoSelectionTriggerInputs,type NativeTarget,type NativeTimeline} from './CnCNetNativeEvents';
import {bindOrdinaryLandStructureOrder,encodeBoundProductionAction,validateProductionBindings,
    verifyNativeProductionWorld,type BoundProductionOrder,type ProductionBindings} from './CnCNetNativeProductionPlan';
import {encodeBoundMoveActions,type BoundGroundMove} from './CnCNetNativeMovePlan';
import {ObjectType} from '@/engine/type/ObjectType';
import {TerrainType} from '@/engine/type/TerrainType';
import {ZoneType} from '@/game/gameobject/unit/ZoneType';
import {StanceType} from '@/game/gameobject/infantry/StanceType';
import {LocomotorType} from '@/game/type/LocomotorType';
import {MovementZone} from '@/game/type/MovementZone';
import {SpeedType} from '@/game/type/SpeedType';
import {GameModeType} from '@/game/ini/GameModeType';
import type {Game} from '@/game/Game';

type Cell={x:number;y:number};
interface MixedMoverIdentity {
    nativeRtti:52;
    nativeHandle:number;
    engineId:number;
    name:string;
    playerName:string;
    startCell:Cell;
    ordinaryGroundInfantry:true;
}
export interface MixedGroundBindings extends Omit<ProductionBindings,'format'> {
    format:'ra2-native-mixed-ordinary-ground-1';
    /** Independently observed actual project startup, not native RNG or checksum equality. */
    projectStart:{gameId:number;seedSequence:number;nextObjectId:number;hash:number};
    /** One explicitly identified already-existing ordinary foot mover only. */
    objects:readonly MixedMoverIdentity[];
    groundCells:readonly (Cell&{ordinaryGround:true})[];
}
export interface BoundMixedGroundMove extends BoundGroundMove {
    nativeRtti:52;
    nativeMission:2;
    playerName:string;
    unitName:string;
    startCell:Cell;
}
export type BoundMixedGroundOrder=BoundProductionOrder|BoundMixedGroundMove;
const int=(x:unknown,min:number,max:number):x is number=>
    typeof x==='number'&&Number.isSafeInteger(x)&&x>=min&&x<=max;
const name=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9_.-]{1,80}$/.test(x);
const validCell=(c:Cell|undefined):c is Cell=>!!c&&int(c.x,0,511)&&int(c.y,0,511);
const cellKey=(c:Cell)=>c.x+512*c.y;
const nil=(t:NativeTarget)=>t?.id===0&&t?.rtti===0;
function productionManifest(b:MixedGroundBindings):ProductionBindings {
    return {format:'ra2-native-ordinary-structures-1',package:b.package,map:b.map,seed:b.seed,
        recordedStart:b.recordedStart,houses:b.houses,types:b.types,cells:b.cells};
}
function validProjectStart(s:MixedGroundBindings['projectStart']|undefined) {
    return !!s&&int(s.gameId,-0x80000000,0x7fffffff)&&int(s.seedSequence,0,0xffffffff)&&
        int(s.nextObjectId,1,0xffffffff)&&int(s.hash,0,0xffffffff);
}

/** Read-only complete plan: all events or no plan. The collector's known
 * observation checks are separate from this exact shape/identity admission. */
export function bindNativeMixedGround(setup:NativeSetup,timeline:NativeTimeline,b:MixedGroundBindings,generatedMap:Uint8Array) {
    if(setup.closedCleanly!==true||timeline.clean!==true)throw new Error('Use a cleanly finished native recording.');
    requireNoDroppedHouseInputs(timeline);
    requireNoSelectionTriggerInputs(timeline);
    if(!setup.launch||setup.scenarioKind!=='other'||setup.launch.gameMode!=='Battle')
        throw new Error('Require a verified ordinary multiplayer Battle launch setup.');
    if(!setup.effectiveMap||!generatedMap?.length||!sameMapBytes(setup.effectiveMap,generatedMap))
        throw new Error('Generated map differs from recording; no mixed ground plan emitted.');
    if(!int(setup.frames,0,0x7fffffff)||timeline.firstFrame!==0||timeline.lastFrame!==setup.frames)
        throw new Error('Require native record coverage from frame zero through the clean header last frame.');
    const count=timeline.mixedGroundOrderCount;
    if(!int(count,1,1024)||count!==timeline.events||count!==timeline.decodedOrders||
        !Array.isArray(timeline.preview)||count!==timeline.preview.length||
        !int(timeline.records,count,600_000)||timeline.otherEvents!==0||timeline.extensionEvents!==0)
        throw new Error('No complete bounded strict mixed ground projection (maximum 1024).');
    if(b?.format!=='ra2-native-mixed-ordinary-ground-1'||!validProjectStart(b.projectStart))
        throw new Error('Missing exact independent mixed ground format or project startup.');
    const identities=validateProductionBindings(setup,productionManifest(b));
    if(!Array.isArray(b.objects)||b.objects.length!==1)
        throw new Error('Require exactly one independently identified ordinary foot infantry.');
    const mover=b.objects[0];
    if(!mover||mover.nativeRtti!==52||!int(mover.nativeHandle,1,0x7fffffff)||
        !int(mover.engineId,1,0xffffffff)||mover.engineId>=b.projectStart.nextObjectId||
        !name(mover.name)||mover.ordinaryGroundInfantry!==true||!validCell(mover.startCell)||
        ![...identities.houses.values()].some(h=>h.name===mover.playerName))
        throw new Error('Invalid exact independent mover identity or startup cell.');
    if(!Array.isArray(b.groundCells)||b.groundCells.length<1||b.groundCells.length>1024)
        throw new Error('Require independently verified ordinary ground Move cells.');
    const destinations=new Set<number>();
    for(const c of b.groundCells){
        if(c?.ordinaryGround!==true||!validCell(c)||destinations.has(cellKey(c))||identities.cells.has(cellKey(c)))
            throw new Error('Invalid, duplicate or overlapping ordinary Move/Place cell.');
        destinations.add(cellKey(c));
    }
    let prior=-1,moves=0,production=0;
    const counts=new Map<number,number>();
    const orders:BoundMixedGroundOrder[]=timeline.preview.map(o=>{
        if(!o||!int(o.capture,0,setup.frames!)||o.capture<=prior||o.execute!==o.capture)
            throw new Error('Require one zero-delta mixed ground event per strictly increasing native frame.');
        prior=o.capture;
        counts.set(o.type,(counts.get(o.type)??0)+1);
        if(o.type===14||o.type===11){
            production++;
            return bindOrdinaryLandStructureOrder(o,identities);
        }
        const a=o.action;
        if(o.type!==4||!a||a.kind!=='mission'||a.mission!==2||a.planning!==0||!nil(a.target)||!nil(a.follow)||
            a.unit?.rtti!==52||a.unit?.id!==mover.nativeHandle||a.destination?.rtti!==11||
            !int(a.destination.id,0,511511))
            throw new Error('Unsupported or unbound standard ordinary native Move at frame '+o.capture+'.');
        // Native TargetClass cell ID is X+1000*Y, not engine tile stride or heap index.
        const destination={x:a.destination.id%1000,y:Math.floor(a.destination.id/1000)};
        if(!validCell(destination)||!destinations.has(cellKey(destination)))
            throw new Error('Missing exact independently identified ordinary ground Move cell at frame '+o.capture+'.');
        const house=identities.houses.get(o.house);
        if(!house||house.name!==mover.playerName)
            throw new Error('Missing or foreign native Move house at frame '+o.capture+'.');
        moves++;
        return {kind:'move-ground',capturedFrame:o.capture,scheduledFrame:o.execute,nativeHouse:o.house,
            nativeRtti:52,nativeMission:2,nativeObject:a.unit.id,nativeCell:a.destination.id,
            enginePlayer:house.engine,playerName:house.name,engineObject:mover.engineId,unitName:mover.name,
            startCell:{...mover.startCell},destination};
    });
    if(!moves||!production)throw new Error('Require both ordinary production and Move in a strict mixed ground tape.');
    if(!Array.isArray(timeline.histogram)||timeline.histogram.length!==counts.size||
        new Set(timeline.histogram.map(h=>h.type)).size!==counts.size||
        timeline.histogram.some(h=>counts.get(h.type)!==h.count))
        throw new Error('Incomplete or differing mixed ground event histogram.');
    return {orders,otherEvents:0 as const};
}
function ordinaryGroundTile(game:Game,c:Cell,ignored:readonly any[]=[]){
    const tile=game.map.tiles.getByMapCoords(c.x,c.y);
    if(!tile||tile.rx!==c.x||tile.ry!==c.y||tile.z!==0||tile.rampType!==0||
        ![TerrainType.Clear,TerrainType.Pavement,TerrainType.Dirt,TerrainType.Rough].includes(tile.terrainType)||
        tile.onBridgeLandType!==undefined||game.map.tileOccupation.getBridgeOnTile(tile))
        throw new Error('Loaded project Move cell differs or is not flat ordinary ground: '+c.x+','+c.y+'.');
    const speed=game.map.terrain.getPassableSpeed(tile,SpeedType.Foot,true,false,[...ignored]);
    if(!Number.isFinite(speed)||speed<=0)
        throw new Error('Loaded project Move cell is not ordinarily foot-passable: '+c.x+','+c.y+'.');
    return tile;
}
function verifyNativeMixedMover(b:MixedGroundBindings,game:Game){
    // GameStatus.Started (avoid a runtime Game import in the plan-only CLI).
    const mapInputs=[game.map.getTriggers?.(),game.map.getTags?.(),game.map.getCellTags?.()];
    if(game.status!==1||game.gameModeType!==GameModeType.Battle||game.gameOpts.cratesAppear!==false||game.gameOpts.superWeapons!==false||
        game.getCombatants().some(p=>p.defeated||p.resigned||p.dropped)||mapInputs.some(a=>!Array.isArray(a)||a.length!==0))
        throw new Error('Require a started plain project world without crates, superweapons or authored map triggers/tags.');
    const m=b.objects[0],player=game.getPlayerByName(m.playerName);
    const unit=game.world.hasObjectId(m.engineId)?game.getObjectById(m.engineId):undefined;
    const hp=unit?.healthTrait?.getHitPoints?.();
    if(!unit||!player||unit.id!==m.engineId||unit.name!==m.name||unit.rules?.name!==m.name||
        unit.owner!==player||!player.getOwnedObjects().some(o=>Object.is(o,unit))||
        !unit.isInfantry()||unit.type!==ObjectType.Infantry||
        unit.isSpawned!==true||unit.isDisposed!==false||unit.isDestroyed!==false||unit.isCrashing!==false||unit.limboData||
        unit.zone!==ZoneType.Ground||unit.onBridge!==false||unit.stance!==StanceType.None||
        unit.tileElevation!==0||unit.position?.worldPosition?.y!==0||
        unit.moveTrait?.isDisabled?.()!==false||unit.moveTrait?.isIdle?.()!==true||
        unit.unitOrderTrait?.hasTasks?.()!==false||
        !Number.isFinite(hp)||hp<=0)
        throw new Error('Loaded project mover identity or ordinary live startup differs: '+m.name+'.');
    const r=unit.rules;
    if(r.type!==ObjectType.Infantry||r.selectable!==true||r.isHuman!==true||
        r.locomotor!==LocomotorType.Infantry||r.speedType!==SpeedType.Foot||r.movementZone!==MovementZone.Infantry||
        !Number.isFinite(r.speed)||r.speed<=0||
        r.primary||r.secondary||r.elitePrimary||r.eliteSecondary||r.occupyWeapon||r.eliteOccupyWeapon||r.deathWeapon||
        r.weaponCount!==0||r.isGattling||r.naval||r.waterBound||r.consideredAircraft||r.balloonHover||
        r.engineer||r.canDrive||r.vehicleThief||r.agent||r.infiltrate||r.ivan||r.c4||r.occupier||r.assaulter||r.deployer||r.deployFire||
        r.deploysInto||r.undeploysInto||r.passengers||r.gunner||r.openTopped||r.harvester||
        r.teleporter||r.canDisguise||r.disguiseWhenStill||r.permaDisguise||r.fraidycat||r.civilian||
        r.isCow||r.isDesolator||r.spawns||r.spawned||r.crashable||r.ares||r.aresUnit||
        r.aresAttachEffect||r.aresChronoPrison||r.aresAntaresType||r.phobosNoManualMove||
        r.canPassiveAquire!==false||r.canRetaliate!==false||r.trainable!==false)
        throw new Error('Loaded project mover is not an ordinary selectable unarmed foot infantry: '+m.name+'.');
    if(unit.tile!==ordinaryGroundTile(game,m.startCell,[unit]))
        throw new Error('Loaded project mover start cell differs: '+m.name+'.');
    for(const c of b.groundCells)ordinaryGroundTile(game,c,[unit]);
    const s=b.projectStart;
    if(game.id!==s.gameId||game.startTimestamp!==s.seedSequence||game.nextObjectId.value!==s.nextObjectId||
        game.getHash()!==s.hash)
        throw new Error('Loaded independent project startup identity differs.');
}

/** All tape, manifest and actual-world checks complete before any engine
 * action bytes are exposed. The caller constructed this fresh local world
 * independently using the exact supplied generated map; no action is applied. */
export function prepareNativeMixedGroundRehearsal(
    setup:NativeSetup,timeline:NativeTimeline,b:MixedGroundBindings,generatedMap:Uint8Array,game:Game
){
    const plan=bindNativeMixedGround(setup,timeline,b,generatedMap);
    verifyNativeProductionWorld(productionManifest(b),game);
    verifyNativeMixedMover(b,game);
    const actions=plan.orders.flatMap(o=>o.kind==='move-ground'?
        encodeBoundMoveActions(o).map(a=>({...a,capturedFrame:o.capturedFrame,scheduledFrame:o.scheduledFrame})):
        [encodeBoundProductionAction(o)]);
    return {plan,actions};
}
