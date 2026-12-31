// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Offline, single-use authored ordinary BuildingType PRODUCE rehearsal.
 * Source provenance, observation contract and limitations:
 * docs/CnCNetYuri1001ProduceProjection.md. No native capture or live integration.
 */
import type { Game } from '@/game/Game';
import { GameStatus } from '@/game/Game';
import { ActionType } from '@/game/action/ActionType';
import { ObjectType } from '@/engine/type/ObjectType';
import { TerrainType } from '@/engine/type/TerrainType';
import { QueueStatus, QueueType } from '@/game/player/production/ProductionQueue';
import { BuildCat, FactoryType } from '@/game/rules/TechnoRules';
import { BuildStatus } from '@/game/gameobject/BuildStatus';
import { FactoryStatus } from '@/game/gameobject/trait/FactoryTrait';
import { GameModeType } from '@/game/ini/GameModeType';
import { resolveAresFactoryPlantCost } from '@/extensions/ares/AresFactoryPlant';
import { isAresEmpOperational } from '@/extensions/ares/AresEMP';
import { encodeProjectStructureQueueAdd } from './CnCNetNativeProductionPlan';
import { inspectYuri1001CompressedEvents, type Yuri1001CompressedEventsProfile } from './CnCNetYuri1001CompressedEvents';

type Basis = 'authored-fixture' | 'independently-observed-native';
export interface ProduceContentDigests {
    readonly map: string;
    readonly rules: string;
    readonly setup: string;
}
interface Cell { readonly x: number; readonly y: number }
interface NativeHouse { readonly heap: number; readonly name: string }
type OrdinaryBuildCat = 'Power' | 'Resource' | 'Tech';
export interface RetailProduceOccurrence {
    readonly basis: Basis;
    readonly profile: Yuri1001CompressedEventsProfile;
    readonly directTwoHumanMatch: true;
    readonly ordinaryUnpatchedContent: true;
    /** Explicit authored source manifest; not authenticated native bytes. */
    readonly sourceContextId: string;
    readonly sourceContent: ProduceContentDigests;
    readonly roster: readonly NativeHouse[];
    readonly payload: {
        readonly sha256: string; readonly dispatchOrdinal: number; readonly connectionId: number;
        readonly boundHeaderHouse: number; readonly receiveFrame: number;
    };
    readonly extraction: {
        readonly complete: true; readonly returnedCount: 2; readonly uniqueOccurrenceId: string;
        readonly expanded: { readonly code: 14; readonly house: number; readonly originalFrame: number;
            readonly rtti: 7; readonly heap: number; readonly naval: 0 };
    };
    readonly execution: {
        readonly occurrenceId: string; readonly waitReturn: 'RC_NORMAL'; readonly actualFrame: number;
        readonly frameAfterRetime: number; readonly unexecutedBefore: true; readonly executeCalled: true;
        readonly noOtherDueGameplayEvents: true;
    };
    readonly admission: {
        readonly houseHeap: number;
        readonly type: { readonly rtti: 7; readonly heap: number; readonly name: string; readonly buildCat: OrdinaryBuildCat };
        readonly builder: { readonly nativeHandle: number; readonly ownerHeap: number; readonly name: string;
            readonly cell: Cell; readonly onlyEligibleReadyCompletedYard: true };
        readonly primaryBefore: 'none' | 'confirmed-empty-no-pending-or-resume';
        readonly productionFlag: 0; readonly returnCode: 'PROD_OK';
        readonly factorySetSucceeded: true; readonly startSucceeded: true; readonly availableMoneyBefore: number;
        readonly post: { readonly factoryObservationId: string; readonly pendingNativeHandle: number;
            readonly pendingTypeHeap: number; readonly pendingOwnerHeap: number; readonly unplaced: true;
            readonly stage: 0; readonly balance: number; readonly purchasePrice: number;
            readonly queuedCount: 0; readonly active: true };
    };
}

export interface ProjectProduceWitness {
    readonly basis: Basis;
    /** Independent declared correspondence; these are separate digest domains. */
    readonly sourceContextId: string;
    readonly sourceContent: ProduceContentDigests;
    readonly projectContent: ProduceContentDigests;
    readonly houses: readonly (NativeHouse & { readonly enginePlayer: number })[];
    readonly connection: { readonly id: number; readonly nativeHouse: number };
    readonly type: { readonly nativeHeap: number; readonly name: string; readonly engineIndex: number };
    readonly builder: { readonly nativeHandle: number; readonly engineObjectId: number; readonly name: string; readonly cell: Cell };
    readonly pre: {
        readonly phase: 'before-committed-turn-actions'; readonly projectPhaseId: string;
        readonly projectTick: number; readonly gameId: number | string; readonly startTimestamp: number;
        readonly nextObjectId: number; readonly admissionSha256: string; readonly credits: number;
        readonly quote: number; readonly maxSize: number; readonly maxItemQuantity: number;
        readonly soleInputForTurn: true;
    };
}

const integer=(value:unknown,min:number,max:number):value is number =>
    typeof value==='number'&&Number.isSafeInteger(value)&&value>=min&&value<=max;
const nat=(value:unknown):value is number=>integer(value,0,0x7fffffff);
const positive=(value:unknown):value is number=>integer(value,1,0x7fffffff);
const label=(value:unknown):value is string=>typeof value==='string'&&value.length>0&&value.length<=120&&!/[\u0000-\u001f\u007f]/.test(value);
const ruleName=(value:unknown):value is string=>typeof value==='string'&&/^[A-Za-z0-9_.-]{1,80}$/.test(value);
const sha=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const validContent=(d:ProduceContentDigests)=>!!d&&sha(d.map)&&sha(d.rules)&&sha(d.setup);
const sameContent=(a:ProduceContentDigests,b:ProduceContentDigests)=>validContent(a)&&validContent(b)&&a.map===b.map&&a.rules===b.rules&&a.setup===b.setup;
const cell=(c:Cell)=>!!c&&integer(c.x,0,511)&&integer(c.y,0,511);
const sameCell=(a:Cell,b:Cell)=>cell(a)&&cell(b)&&a.x===b.x&&a.y===b.y;
const refuse=(why:string):never=>{ throw new Error('YR1.001 Produce rehearsal refused: '+why); };

// An authored witness is a small data DTO, not an executable object or loose
// unbounded recording. Snapshot it before any await, without invoking getters.
function snapshot<T>(input:T):T {
    let budget=512;
    function copy(v:unknown,depth:number):unknown {
        if(--budget<0||depth>8) return refuse('witness budget');
        if(v===null||typeof v==='boolean'||typeof v==='number') return v;
        if(typeof v==='string'&&v.length<=512) return v;
        if(!v||typeof v!=='object') return refuse('witness data');
        const desc=Object.getOwnPropertyDescriptors(v);
        if(Object.getOwnPropertySymbols(v).length) return refuse('witness symbol keys');
        if(Array.isArray(v)){
            if(Object.getPrototypeOf(v)!==Array.prototype||!integer(desc.length?.value,0,2)||
                Object.keys(desc).length!==desc.length.value+1) return refuse('witness array shape');
            const arr:unknown[]=[];
            for(let i=0;i<desc.length.value;i++){
                const d=desc[String(i)];
                if(!d||!('value' in d)) return refuse('witness indexed data');
                arr.push(copy(d.value,depth+1));
            }
            return arr;
        }
        if(Object.getPrototypeOf(v)!==Object.prototype&&Object.getPrototypeOf(v)!==null) return refuse('witness object shape');
        if(Object.keys(desc).length>32) return refuse('witness field budget');
        const obj:Record<string,unknown>=Object.create(null);
        for(const [key,d] of Object.entries(desc)){
            if(!('value' in d)||key.length>120) return refuse('witness data fields');
            obj[key]=copy(d.value,depth+1);
        }
        return obj;
    }
    return copy(input,0) as T;
}

async function sha256(bytes:Uint8Array):Promise<string> {
    const digest=await crypto.subtle.digest('SHA-256',new Uint8Array(bytes).buffer);
    return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
}
const textDigest=(value:string)=>sha256(new TextEncoder().encode(value));
const boundedText=(v:string):string=>{
    if(typeof v!=='string'||v.length>8_000_000) return refuse('project context budget');
    return v;
};

/** Project-only static view, not a raw native file identity. Public map/rules
 * views record effective project content seen by this small rehearsal. */
function projectContentText(game:Game) {
    const m=game.map,tiles=m.tiles.getAll(),objects=m.getInitialMapObjects();
    if(tiles.length>65_536||Object.values(objects).some(v=>!Array.isArray(v)||v.length>65_536))
        return refuse('project map view budget');
    return {
        map:boundedText(JSON.stringify([m.getTheaterType(),m.mapBounds.getFullSize(),m.mapBounds.getRawLocalSize(),
            m.mapBounds.getLocalSize(),[...m.startingLocationsByWaypoint.entries()],
            tiles.map((t:any)=>[t.rx,t.ry,t.z,t.tileNum,t.subTile,t.terrainType,t.landType,t.onBridgeLandType??null,t.rampType]),
            objects,m.getTags(),m.getTriggers(),m.getCellTags(),[...m.getVariables()]])),
        rules:boundedText(JSON.stringify([game.rules.getIni().toString(),game.art.getIni().toString()])),
        setup:boundedText(JSON.stringify([game.id,game.startTimestamp,game.gameModeType,game.gameOpts])),
    };
}
async function contentDigests(view:ReturnType<typeof projectContentText>):Promise<ProduceContentDigests>{
    const [map,rules,setup]=await Promise.all([textDigest(view.map),textDigest(view.rules),textDigest(view.setup)]);
    return {map,rules,setup};
}
/** Reject scripted or unsupported worlds before any state reads that might
 * otherwise normalize runtime state. No full Game/TriggerManager hash or
 * TriggerManager capture is used by this authored projection. */
function checkProjectScope(game:Game) {
    if(game.status!==GameStatus.Started||game.campaignMode||game.gameModeType!==GameModeType.Battle||
        game.rules.npatchEdition!=='none'||game.rules.phobosEdition!=='none'||
        game.getLanOrderActionContext('match')!==undefined||
        game.gameOpts.aiPlayers?.length!==0||game.gameOpts.humanPlayers?.length!==2)
        return refuse('ordinary unpatched two-human authored Battle world');
    const variables:unknown=game.map.getVariables();
    if(game.triggers.hasScriptedTriggerState()||game.map.getTriggers().length||game.map.getTags().length||
        game.map.getCellTags().length||!(variables instanceof Map)||variables.size)
        return refuse('scripted trigger/tag/variable scope');
}

/** Bounded, explicit selected project admission state. This is NOT a complete
 * state hash. Read existing values and the pure queue/selection copy views;
 * do not run Game.getHash, Update, trigger normalization, or RNG. */
function projectAdmissionText(game:Game):string {
    const players=game.getAllPlayers(),objects=game.getWorld().getAllObjects();
    if(players.length>16||objects.length>65_536) return refuse('project admission roster/object budget');
    const combatants=game.getCombatants();
    if(combatants.length!==2||combatants.some(p=>!p.production||p.isAi||p.isObserver||p.isNeutral||p.defeated||p.resigned||p.dropped))
        return refuse('loaded canonical two-human roster');
    const selection=game.getUnitSelection().captureState({maxSelected:256,maxGroups:10,maxGroupMembers:256});
    const queues=combatants.map(p=>{
        const prod=p.production,qs=prod.getAllQueues();
        // Ordinary actual queues contain positive quantities; bound their
        // capacity and total quantity before copying any item records.
        if(qs.length>6||qs.some(q=>!integer(q.currentSize,0,128)||!integer(q.maxSize,0,128)))
            return refuse('project admission queue budget');
        return [p.playerListIndex,p.name,p.credits,p.productionEnabled,
            prod.getFactoryCount(FactoryType.BuildingType),prod.getPrimaryFactory(FactoryType.BuildingType)?.id??null,
            qs.map(q=>q.captureState())];
    });
    return boundedText(JSON.stringify([game.id,game.startTimestamp,game.currentTick,game.currentTime,game.status,
        game.nextObjectId.value,selection,players.map(p=>[p.playerListIndex,p.name,p.credits,p.isAi,
            p.isObserver,p.isNeutral,p.defeated,p.resigned,p.dropped]),
        objects.sort((a,b)=>a.id-b.id).map(o=>[o.id,o.type,o.name,o.owner?.playerListIndex??null,
            o.position?.tile?.rx??null,o.position?.tile?.ry??null,
            o.position?.worldPosition?.x??null,o.position?.worldPosition?.y??null,o.position?.worldPosition?.z??null,
            o.isSpawned,o.isDestroyed,o.isDisposed,o.isCrashing,o.buildStatus??null,
            o.healthTrait?.getHitPoints()??null,o.factoryTrait?.type??null,o.factoryTrait?.status??null]),
        queues]));
}

/** Capture the authored fixture's explicit selected state and content without
 * invoking any full Game/TriggerManager hash. It is an observation, not source
 * authenticity, a full game checkpoint, or a phase equivalence proof. */
export async function describeAuthoredProduceProjectContent(game:Game):Promise<{
    projectContent:ProduceContentDigests; admissionSha256:string;
}>{
    checkProjectScope(game);
    const content=projectContentText(game),admission=projectAdmissionText(game);
    const [projectContent,admissionSha256]=await Promise.all([contentDigests(content),textDigest(admission)]);
    checkProjectScope(game);
    const now=projectContentText(game);
    if(now.map!==content.map||now.rules!==content.rules||now.setup!==content.setup||projectAdmissionText(game)!==admission)
        return refuse('stale project content/admission observation');
    return {projectContent,admissionSha256};
}

function nativeChecks(n:RetailProduceOccurrence,w:ProjectProduceWitness,bytes:Uint8Array){
    if(n?.basis!=='authored-fixture'||w?.basis!=='authored-fixture')
        return refuse('authentic native evidence not independently verified; authored fixtures only');
    if(n.directTwoHumanMatch!==true||n.ordinaryUnpatchedContent!==true||!label(n.sourceContextId)||
        n.sourceContextId!==w.sourceContextId||!sameContent(n.sourceContent,w.sourceContent))
        return refuse('source context or profile');
    const p=n.payload,e=n.extraction,x=n.execution,a=n.admission;
    if(!p||!e||!x||!a||!sha(p.sha256)||!positive(p.dispatchOrdinal)||!nat(p.connectionId)||!nat(p.receiveFrame)||
        !integer(p.boundHeaderHouse,0,31)) return refuse('dispatch observation');
    const parsed=inspectYuri1001CompressedEvents(n.profile,bytes);
    if(parsed.kind!=='offline-frameinfo-compressed-payload'||parsed.decodedRecordCount!==1)
        return refuse('require singleton FRAMEINFO Produce');
    const r=parsed.records[0],h=parsed.header;
    if(r.kind!=='ground-like-production-shape'||r.code!==14||r.nativeType!==7||r.nativeIsNaval!==0||
        h.houseId!==p.boundHeaderHouse||p.receiveFrame>h.scheduledFrame)
        return refuse('require ordinary direct land BuildingType Produce');
    const d=e.expanded;
    if(e.complete!==true||e.returnedCount!==2||!label(e.uniqueOccurrenceId)||!d||d.code!==14||
        d.house!==h.houseId||d.originalFrame!==h.scheduledFrame||d.rtti!==7||d.heap!==r.nativeTypeIndex||d.naval!==0||
        x.occurrenceId!==e.uniqueOccurrenceId||x.waitReturn!=='RC_NORMAL'||x.unexecutedBefore!==true||
        x.executeCalled!==true||x.noOtherDueGameplayEvents!==true||
        !positive(x.actualFrame)||x.actualFrame!==d.originalFrame||x.frameAfterRetime!==d.originalFrame)
        return refuse('missing unique completed extraction/actual execution, late or retimed event');
    const t=a.type,b=a.builder,f=a.post;
    if(a.houseHeap!==d.house||!t||t.rtti!==7||t.heap!==d.heap||!ruleName(t.name)||
        !['Power','Resource','Tech'].includes(t.buildCat)||!b||!positive(b.nativeHandle)||
        b.ownerHeap!==d.house||!ruleName(b.name)||!cell(b.cell)||b.onlyEligibleReadyCompletedYard!==true||
        !['none','confirmed-empty-no-pending-or-resume'].includes(a.primaryBefore)||
        a.productionFlag!==0||a.returnCode!=='PROD_OK'||a.factorySetSucceeded!==true||a.startSucceeded!==true||
        !f||!label(f.factoryObservationId)||!positive(f.pendingNativeHandle)||f.pendingNativeHandle===b.nativeHandle||
        f.pendingTypeHeap!==d.heap||f.pendingOwnerHeap!==d.house||f.unplaced!==true||f.stage!==0||f.active!==true||
        f.queuedCount!==0||!positive(f.purchasePrice)||f.balance!==f.purchasePrice||
        !nat(a.availableMoneyBefore)||a.availableMoneyBefore<f.purchasePrice)
        return refuse('native authored Begin/Set/Start or active pending-object admission');

    if(!Array.isArray(n.roster)||n.roster.length!==2||!Array.isArray(w.houses)||w.houses.length!==2||
        n.roster.some(k=>!k||!integer(k.heap,0,31)||!label(k.name))||
        w.houses.some(k=>!k||!integer(k.heap,0,31)||!label(k.name)||!integer(k.enginePlayer,0,31))||
        new Set(n.roster.map(k=>k.heap)).size!==2||new Set(n.roster.map(k=>k.name.toLowerCase())).size!==2||
        new Set(w.houses.map(k=>k.enginePlayer)).size!==2||new Set(w.houses.map(k=>k.heap)).size!==2||
        !n.roster.every(k=>w.houses.some(j=>j.heap===k.heap&&j.name===k.name)))
        return refuse('independent two-house correspondence');
    const house=w.houses.find(k=>k.heap===d.house);
    if(!house||!w.connection||w.connection.id!==p.connectionId||w.connection.nativeHouse!==d.house||
        !w.type||!w.builder||w.type.nativeHeap!==d.heap||w.type.name!==t.name||
        !integer(w.type.engineIndex,0,0xffffffff)||w.builder.nativeHandle!==b.nativeHandle||
        !positive(w.builder.engineObjectId)||w.builder.name!==b.name||!sameCell(w.builder.cell,b.cell))
        return refuse('independent type/house/builder binding');
    return {house,t,b,f,occurrence:e.uniqueOccurrenceId,nativeFrame:x.actualFrame};
}

function checkProject(game:Game,w:ProjectProduceWitness,n:ReturnType<typeof nativeChecks>){
    const pre=w.pre;
    if(!pre||pre.phase!=='before-committed-turn-actions'||pre.soleInputForTurn!==true||!label(pre.projectPhaseId)||
        !nat(pre.projectTick)||!positive(pre.startTimestamp)||!positive(pre.nextObjectId)||
        !sha(pre.admissionSha256)||!nat(pre.credits)||!positive(pre.quote)||!positive(pre.maxSize)||
        !positive(pre.maxItemQuantity)||!(nat(pre.gameId)||label(pre.gameId))||
        game.currentTick!==pre.projectTick||game.id!==pre.gameId||game.startTimestamp!==pre.startTimestamp||
        game.nextObjectId.value!==pre.nextObjectId)
        return refuse('stale project pre-action phase');
    const combatants=game.getCombatants();
    if(combatants.length!==2||!w.houses.every(h=>{
        const p=game.getPlayerByName(h.name);
        return combatants.includes(p)&&!p.isAi&&!p.isObserver&&!p.isNeutral&&!!p.production&&
            game.getPlayer(h.enginePlayer)===p&&game.getPlayerNumber(p)===h.enginePlayer;
    })) return refuse('loaded canonical roster');
    const p=game.getPlayer(n.house.enginePlayer),prod=p.production;
    const item=game.rules.getBuilding(w.type.name);
    if(!item||item.name!==w.type.name||item.index!==w.type.engineIndex||item.type!==ObjectType.Building||
        game.rules.getTechnoByInternalId(w.type.engineIndex,ObjectType.Building)!==item||
        item.buildCat!==BuildCat[n.t.buildCat]||item.naval||item.waterBound||item.isBaseDefense||
        item.powersUpBuilding||item.upgradeSlots||item.freeUnit||item.secretLab||
        item.factory!==FactoryType.None||item.constructionYard||item.superWeapon||item.superWeapons?.length||
        item.wall||item.laserFencePost||item.laserFence||item.cloning||item.grinding||item.helipad||item.hospital||
        item.unitRepair||item.orePurifier||item.needsEngineer||item.deploysInto||item.undeploysInto||
        item.buildLimit!==Infinity||item.builtAt?.length||item.prerequisiteOverride?.length||
        item.factoryOwners?.length||item.factoryOwnersForbidden?.length||item.requiresStolenAlliedTech||
        item.requiresStolenSovietTech||item.requiresStolenThirdTech||
        game.rules.getObjectTechLevelOverride?.(item)!==undefined||
        prod.getQueueTypeForObject(item)!==QueueType.Structures||prod.hasReverseEngineeredPlan(item))
        return refuse('loaded ordinary nonlimited Structures type');
    const yard=game.getWorld().hasObjectId(w.builder.engineObjectId)?game.getObjectById(w.builder.engineObjectId):undefined;
    // Unlike Player.buildings (a lazy get-or-create collection), this public
    // read accessor does not allocate player state when no buildings exist.
    const ownedBuildings=p.getOwnedObjectsByType(ObjectType.Building,true);
    if(ownedBuildings.length>128) return refuse('project owned building budget');
    const factories=ownedBuildings.filter(k=>k.rules?.factory===FactoryType.BuildingType||
        k.factoryTrait?.type===FactoryType.BuildingType);
    if(!yard||yard.owner!==p||yard.name!==w.builder.name||yard.rules?.type!==ObjectType.Building||
        !yard.isSpawned||yard.isDestroyed||yard.isDisposed||yard.buildStatus!==BuildStatus.Ready||
        !yard.rules.constructionYard||yard.rules.factory!==FactoryType.BuildingType||
        game.rules.getBuilding(w.builder.name)!==yard.rules||
        yard.rules.naval||yard.rules.waterBound||yard.rules.aresBuilding?.factoryExplicitOnly||
        !yard.tile||yard.tile.rx!==w.builder.cell.x||yard.tile.ry!==w.builder.cell.y||
        game.map.tiles.getByMapCoords(w.builder.cell.x,w.builder.cell.y)!==yard.tile||yard.tile.rampType!==0||
        ![TerrainType.Clear,TerrainType.Pavement,TerrainType.Dirt,TerrainType.Rough].includes(yard.tile.terrainType)||
        yard.tile.onBridgeLandType!==undefined||game.map.tileOccupation.getBridgeOnTile(yard.tile)||
        yard.factoryTrait?.type!==FactoryType.BuildingType||yard.factoryTrait?.isCloningVats||
        yard.factoryTrait?.status!==FactoryStatus.Idle||yard.factoryTrait?.deliveringUnit||
        yard.warpedOutTrait?.isActive?.()||yard.poweredTrait?.isPoweredOn?.()===false||!isAresEmpOperational(yard)||
        factories.length!==1||factories[0]!==yard||prod.getFactoryCount(FactoryType.BuildingType)!==1||
        prod.getPrimaryFactory(FactoryType.BuildingType)!==yard)
        return refuse('loaded live sole completed primary construction yard');
    // Only after the actual owned yard was confirmed do the existing
    // production eligibility functions read Player.buildings, whose set is
    // already present. Avoid lab/upgrade extension routes before calling them.
    if(ownedBuildings.some(k=>k.rules?.secretLab||k.aresSecretLabPlanTrait||k.rules?.upgradeSlots)||
        prod.usesAresFactoryRouting(item)||prod.hasSecretLabPlan(item))
        return refuse('loaded ordinary nonlimited Structures type');
    const queue=prod.getQueue(QueueType.Structures),alt=prod.getQueue(QueueType.Armory),state=queue.captureState();
    if(queue.status!==QueueStatus.Idle||queue.currentSize!==0||queue.getAll().length||
        alt.status!==QueueStatus.Idle||alt.currentSize!==0||alt.getAll().length||
        state.maxSize!==pre.maxSize||state.maxItemQuantity!==pre.maxItemQuantity||
        !prod.isProductionEnabled()||!prod.isAvailableForProduction(item))
        return refuse('loaded empty queue availability/capacity');
    const quote=resolveAresFactoryPlantCost(item,p,game.rules.npatchEdition,game.rules.phobosEdition);
    if(ownedBuildings.some(k=>!!k.rules?.factoryPlantBonuses)||
        !positive(item.cost)||quote!==item.cost||quote!==pre.quote||quote!==n.f.purchasePrice||
        p.credits!==pre.credits||p.credits<quote)
        return refuse('loaded ordinary quote and sufficient actual project credits');
}

/** One single-use authored projection bound to this Game only. Does not
 * consume a native packet, mutate the world or dispatch the encoded action.
 * Native authentication/occurrence dedup across recording sessions is NOT
 * implemented. Even a supplied native-authenticity label is refused. */
export class AuthoredYuri1001ProduceProjection {
    private busy=false;
    private emitted=false;
    constructor(private readonly game:Game){}
    async project(occurrence:RetailProduceOccurrence,witness:ProjectProduceWitness,payload:Uint8Array){
        if(this.busy||this.emitted) return refuse('single-use occurrence already projected or in progress');
        this.busy=true;
        try{
            const n=snapshot(occurrence),w=snapshot(witness);
            if(!(payload instanceof Uint8Array)||!(payload.buffer instanceof ArrayBuffer)||payload.byteLength!==27)
                return refuse('singleton payload size');
            const bytes=new Uint8Array(payload);
            const resolved=nativeChecks(n,w,bytes);
            checkProjectScope(this.game);
            const content=projectContentText(this.game),admission=projectAdmissionText(this.game);
            checkProject(this.game,w,resolved);
            const [actualPayloadHash,actualContent,actualStamp]=await Promise.all([
                sha256(bytes),contentDigests(content),textDigest(admission)]);
            if(actualPayloadHash!==n.payload.sha256||!sameContent(w.projectContent,actualContent))
                return refuse('payload digest or loaded project content witness differs');
            if(actualStamp!==w.pre.admissionSha256) return refuse('stale project admission stamp differs');
            checkProjectScope(this.game);
            const now=projectContentText(this.game);
            if(now.map!==content.map||now.rules!==content.rules||now.setup!==content.setup||projectAdmissionText(this.game)!==admission)
                return refuse('stale project content or admission changed during witness validation');
            checkProject(this.game,w,resolved);
            const result={
                basis:'authored-fixture' as const,kind:'offline-ordinary-project-structure-add' as const,
                type:ActionType.UpdateQueue,player:resolved.house.enginePlayer,
                bytes:encodeProjectStructureQueueAdd(w.type.engineIndex),
                nativeOccurrenceId:resolved.occurrence,nativeScheduledFrame:n.extraction.expanded.originalFrame,
                nativeExecuteFrame:resolved.nativeFrame,projectTick:w.pre.projectTick,
                // Never mapped to a project object or nextObjectId.
                nativePendingObject:{nativeHandle:resolved.f.pendingNativeHandle,nativeTypeHeap:resolved.f.pendingTypeHeap,
                    nativeOwnerHeap:resolved.f.pendingOwnerHeap,factoryObservationId:resolved.f.factoryObservationId},
            };
            this.emitted=true;
            return result;
        } finally { this.busy=false; }
    }
}
