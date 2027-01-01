import { DataStream } from "@/data/DataStream";
import type { IniSection } from "@/data/IniSection";
import { ObjectType } from "@/engine/type/ObjectType";
import { UpdateQueueAction, UpdateType } from "@/game/action/UpdateQueueAction";
import { BuildStatus } from "@/game/gameobject/BuildStatus";
import { FactoryStatus } from "@/game/gameobject/trait/FactoryStatus";
import { FactoryType } from "@/game/rules/TechnoRules";
import { LocomotorType } from "@/game/type/LocomotorType";
import { MovementZone } from "@/game/type/MovementZone";
import { SpeedType } from "@/game/type/SpeedType";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { QueueStatus, QueueType } from "@/game/player/production/ProductionQueue";
import { isOrdinaryCampaignPaidVehicle } from "@/game/rules/YrStockCampaignPaidAiVehiclePolicy";
import { YR_ORDINARY_AREA_ARMOR_POLICY } from "@/game/rules/YrOrdinaryAreaArmorPolicy";
import { isOfflineSoloCampaignReplayOpts } from "@/game/gameopts/CampaignReplayOpts";
import { hasLanCanonicalHashMarker } from "@/game/gameopts/LanCanonicalHashPolicy";
import { resolveAresFactoryPlantCost } from "@/extensions/ares/AresFactoryPlant";
import { resolveTeamType, resolveTaskForce, resolveUnitRules, teamScriptSteps, type ResolvedTeamType } from "./TeamReference";
import { stockTeamLoopWaypoint, validTeamProgram } from "./TeamScriptProgram";

// Runtime state is intentionally also a strict snapshot hold. Only the
// independently replayed trigger/action history can construct this state.
type Phase="waiting"|"paid"|"exit"|"script";
export interface StockCampaignPaidAiDemandState {
    version:1; team:string; owner:number; house:string; type:string; taskForce:string; script:string;
    tick:number; typeIndex:number; waypoint:number; flag:number; phase:Phase; detached:boolean; readyPaid:boolean;
    factory:number|null; price:number|null; actor:number|null; instance:number|null;
    rally:[number,number]|null; addWire:number[]|null;
    vehicle?:{objectType:ObjectType.Vehicle;internal:[number,number]|null;node:[number,number]|null;outerLegObserved:boolean};
    pair?:{required:2;first:number|null;factory:number|null;rally:[number,number]|null;secondExit:[number,number]|null;secondNode:[number,number]|null};
    mode?:never; slots?:never;
}
interface Runtime {
    startScript(context:any,team:ResolvedTeamType,actors:readonly any[]):boolean;
    getMembers(team:string):number[];
    getTeamForObject(id:number):string|undefined;
    paidDemandScriptInstance(team:string,actor:number|readonly number[]):number|undefined;
    cancelPaidDemandScript(instance:number,team:string,actor:number|readonly number[]):void;
}
type Basis={team:ResolvedTeamType;owner:any;rules:any;taskForce:string;script:string;waypoint:number;flag:number;count:1|2;vehicle:boolean;queueType:QueueType;factoryType:FactoryType};
type TeamBasis=Pick<Basis,"team"|"owner"|"taskForce"|"script"|"waypoint"|"flag">&{task:IniSection};
const normal=(s:unknown)=>String(s??"").trim().toLocaleLowerCase("en-US");
const raw=(s:any,k:string)=>{const value=s?.get?.(k);return Array.isArray(value)?value.join(",").trim():String(value??"").trim();};
// The native TeamType and TaskForce constructors both initialize Group=-1.
// Their INI readers use that initialized fallback when a key is absent. Our
// canonical subset never equates an explicit empty/malformed field or inherited
// group with absence.
function canonicalOwnGroup(section:IniSection|undefined):"-1"|"-2"|undefined{
    if(!section)return undefined;
    const own=[...section.entries.keys()].filter(k=>normal(k)==="group");
    if(!own.length)return !section.has("Group")&&section.get("Group")===undefined?"-1":undefined;
    if(own.length!==1)return undefined;
    const value=section.entries.get(own[0]);
    if(typeof value!=="string")return undefined;
    const group=value.trim();
    return group==="-1"||group==="-2"?group:undefined;
}
const live=(o:any)=>!!o&&o.isSpawned===true&&!o.isDestroyed&&!o.isDisposed&&!o.limboData;
const exactListed=(map:any,list:string,name:string)=>!!name&&[...(map?.getSection?.(list)?.entries??[])]
    .filter(([k,v]:[string,unknown])=>/^(0|[1-9]\d*)$/.test(k)&&String(v).trim()===name).length===1;
const quietTeamKeys=new Set(["name","house","taskforce","script","waypoint","group","priority","max"]);
const falseTeamKeys=new Set(["autocreate","reinforce","recruiter","prebuild","loadable","full","droppod","basedefense","suicide","whiner","looserecruit","aggressive","ontransonly","usetransportorigin"]);

function canonicalTeamBasis(context:any,team:ResolvedTeamType,owner:any):TeamBasis|undefined {
    const map=context?.map?.mapFile, human=context?.getSoloCampaignHuman?.(), house=owner?.mapHouse;
    if(context?.rules?.yrOrdinaryAreaArmorPolicy!==YR_ORDINARY_AREA_ARMOR_POLICY||
        context.campaignMode!==true||context.soloCampaignSelection!==true||map?.isCampaign!==true||
        !isOfflineSoloCampaignReplayOpts(context.gameOpts)||hasLanCanonicalHashMarker(context.gameOpts)||
        !human||!house||owner===human||owner.isAi!==true||owner.isNeutral||owner.isObserver||
        owner.country?.isMultiplayerPassive!==false||owner.defeated||owner.resigned||
        !Number.isSafeInteger(owner.playerListIndex)||owner.playerListIndex<0||
        house.playerControl!==false||house.productionEnabled===true||
        normal(map.player)!==normal(human.mapHouse?.name)||!map.houses?.includes(house)||
        map.houses.filter((h:any)=>normal(h.name)===normal(house.name)||h.index===house.index).length!==1||
        normal(house.name)!==normal(house.sectionName)||normal(house.country)!==normal(owner.country?.id)||
        normal(raw(house.section,"Country"))!==normal(owner.country?.id)||
        raw(team.section,"House")!==house.name||
        context.getPlayerByHouseName?.(house.name)!==owner||
        !exactListed(map,"TeamTypes",team.id)||map.getSection(team.id)!==team.section) return undefined;
    // Deliberately only the ordinary unforced single instance. No implied
    // fallback house, inherited rule program, autocreate, group stealing or
    // independent reinforcement behavior is interpreted here.
    if(canonicalOwnGroup(team.section)!=="-1"||raw(team.section,"Max")!=="1")return undefined;
    for(const [key,value] of team.section.entries){
        const k=normal(key);
        if(!quietTeamKeys.has(k)&&!(falseTeamKeys.has(k)&&["no","false","0"].includes(normal(value))))return undefined;
    }
    const taskForce=raw(team.section,"TaskForce"),script=raw(team.section,"Script");
    const task=resolveTaskForce(context,team),scriptSection=map.getSection(script);
    if(!exactListed(map,"TaskForces",taskForce)||map.getSection(taskForce)!==task||
        !exactListed(map,"ScriptTypes",script)||!scriptSection||!canonicalOwnGroup(task))return undefined;
    // TeamType Group=-1 takes TaskForce's Group. A newly made native Techno
    // starts at -1, so either that exact group or -2 wildcard can admit the
    // proven new paid members. Never infer group of any preexisting unit.
    const steps=teamScriptSteps(context,team);
    if(!validTeamProgram(steps,context)||steps.length!==2||steps[0].action!==3||
        !stockTeamLoopWaypoint(context,steps[0].argument)||steps[1].action!==39||steps[1].argument>=100||
        [...scriptSection.entries.keys()].some((k:string)=>!["name","0","1"].includes(normal(k)))||
        !scriptSection.entries.has("0")||!scriptSection.entries.has("1"))return undefined;
    return {team,owner,taskForce,script,waypoint:steps[0].argument,flag:steps[1].argument,task:task!};
}
function canonicalMemberBasis(context:any,base:TeamBasis,name:string,count:1|2):Basis|undefined{
    const {team,owner,taskForce,script,waypoint,flag}=base;
    const rules=resolveUnitRules(context,name);
    const vehicle=rules?.type===ObjectType.Vehicle;
    if(!rules||rules.name!==name||vehicle&&count!==1||
        (vehicle?!isOrdinaryCampaignPaidVehicle(context,owner,rules):rules.type!==ObjectType.Infantry||
        rules.locomotor!==LocomotorType.Infantry||rules.movementZone!==MovementZone.Infantry||rules.speedType!==SpeedType.Foot)||
        !(rules.speed>0)||!Number.isSafeInteger(rules.cost)||rules.cost<=10||rules.cost>0x7fffffff||Math.fround(rules.cost)!==rules.cost||!Number.isSafeInteger(rules.index)||rules.index<0||rules.index>0xffffffff||
        rules.consideredAircraft||rules.naval||rules.jumpjet||rules.teleporter||rules.engineer||
        rules.deployToFire||rules.deploysInto||rules.spawns||rules.missileSpawn||rules.passengers||rules.slaved||
        rules.enslaves||rules.superWeapon||!rules.isAvailableTo(owner.country))return undefined;
    return {team,owner,rules,taskForce,script,waypoint,flag,count,vehicle,
        queueType:vehicle?QueueType.Vehicles:QueueType.Infantry,factoryType:vehicle?FactoryType.UnitType:FactoryType.InfantryType};
}
function canonicalBasis(context:any,team:ResolvedTeamType,owner:any):Basis|undefined{
    const base=canonicalTeamBasis(context,team,owner);
    if(!base||[...base.task.entries.keys()].some(k=>!["group","name","0"].includes(normal(k))))return undefined;
    const spec=raw(base.task,"0").match(/^([12]),\s*([A-Za-z0-9_]+)$/);
    return spec?canonicalMemberBasis(context,base,spec[2],spec[1]==="2"?2:1):undefined;
}
/** Exactly one canonical infantry and one canonical ordinary ground vehicle,
 * in either authored entry order. Native House::AI calls AI_Unit before
 * AI_Infantry, so the runtime order is fixed independently of the INI order. */
function canonicalMixedBasis(context:any,team:ResolvedTeamType,owner:any):[Basis,Basis]|undefined{
    const base=canonicalTeamBasis(context,team,owner);
    if(!base||[...base.task.entries.keys()].some(k=>!["group","name","0","1"].includes(normal(k)))||
        !base.task.entries.has("0")||!base.task.entries.has("1"))return undefined;
    const a=raw(base.task,"0").match(/^1,\s*([A-Za-z0-9_]+)$/),b=raw(base.task,"1").match(/^1,\s*([A-Za-z0-9_]+)$/);
    if(!a||!b)return undefined;
    const first=canonicalMemberBasis(context,base,a[1],1),second=canonicalMemberBasis(context,base,b[1],1);
    if(!first||!second||first.vehicle===second.vehicle)return undefined;
    return first.vehicle?[first,second]:[second,first];
}
function existing(owner:any,rules:any,except?:any,first?:any):boolean{
    return (owner.getOwnedObjects?.(true)??[]).some((obj:any)=>obj!==except&&obj!==first&&!obj.isDestroyed&&!obj.isDisposed&&
        obj.type===rules.type&&obj.name===rules.name);
}
// Native TechnoType::Cost_Of multiplies raw cost by HouseType's
// CostInfantryMult/CostUnitsMult and the owner's FactoryPlant bonuses. The independent
// Difficulty CostBias is not consumed by this native function. Do not
// invent a price for unmodeled authored country/parent multipliers.
function neutralDemandCost(context:any,owner:any,vehicle:boolean):boolean{
    const key=vehicle?"CostUnitsMult":"CostInfantryMult";
    const ini=context.rules?.getIni?.(),neutral=(section:any)=>!section?.has?.(key)||
        /^1(?:\.0*)?$/.test(raw(section,key));
    if(!neutral(owner.mapHouse?.section))return false;
    const seen=new Set<string>();let name=owner.country?.id;
    for(let i=0;i<8&&name;i++){
        const key=normal(name),section=ini?.getSection?.(name);
        if(seen.has(key)||!section||!neutral(section))return false;
        seen.add(key);
        const parent=raw(section,"ParentCountry");
        if(!parent||normal(parent)===key)return true;
        name=parent;
    }
    return false;
}
function ordinaryFactory(context:any,basis:Basis){
    const {owner,rules,factoryType,vehicle}=basis,production=owner.production;
    if(!production||!neutralDemandCost(context,owner,vehicle)||owner.productionEnabled!==true||production.productionEnabled!==true||
        !production.isAvailableForProduction(rules)||production.usesAresFactoryRouting?.(rules)||
        production.hasReverseEngineeredPlan?.(rules)||production.hasSecretLabPlan?.(rules)||
        production.hasPrerequisiteOverride?.(rules)||production.getFactoryCount(factoryType)!==1)return undefined;
    const buildings=[...owner.buildings],plantKey=vehicle?"Units":"Infantry";
    if(buildings.some((b:any)=>b.factoryTrait?.isCloningVats||b.rules?.cloning||
        (live(b)&&b.rules?.factoryPlantBonuses?.[plantKey]!==undefined&&b.rules.factoryPlantBonuses[plantKey]!==1)))return undefined;
    const factories=buildings.filter((b:any)=>b.factoryTrait?.type===factoryType);
    const factory=factories[0],trait=factory?.factoryTrait;
    if(factories.length!==1||!live(factory)||factory.owner!==owner||
        production.getPrimaryFactory(factoryType)!==factory||
        factory.buildStatus!==BuildStatus.Ready||trait.isCloningVats||factory.rules?.factory!==factoryType||
        factory.rules?.deployTime||factory.rules?.aresBuilding?.factoryExplicitOnly||factory.getFoundation().custom||
        factory.warpedOutTrait?.isActive()||factory.poweredTrait?.isPoweredOn()===false||
        factory.empTrait?.isActive?.()||factory.rules?.hospital||factory.rules?.armory)return undefined;
    const rally=factory.rallyTrait?.getRallyPoint();
    if(!rally||rally!==trait.computeDefaultRallyPoint(factory,factoryType,context.map)||
        context.map.tiles.getByMapCoords(rally.rx,rally.ry)!==rally||!context.map.isWithinBounds(rally))return undefined;
    const geometry=vehicle?trait.getCampaignVehicleExitGeometry?.(factory,context):undefined;
    if(vehicle&&(!geometry||geometry.rally!==rally||!factory.rules.weaponsFactory||factory.rules.refinery||factory.rules.constructionYard||factory.rules.wall||factory.rules.gate))return undefined;
    return {factory,rally,geometry};
}
function addPaidTicket(context:any,owner:any,rules:any,queueType:QueueType):Uint8Array {
    // Same canonical 9-byte UpdateQueueAction as an ordinary paid add. This
    // is derived simulation logic, not a local player input or a new action
    // record. Replay of the genuine CreateTeam/ProductionBegins trigger
    // deterministically invokes the same existing admission implementation.
    const stream=new DataStream(9);
    stream.dynamicSize=false;
    stream.writeUint8(queueType);stream.writeUint8(UpdateType.Add);
    stream.writeUint32(rules.index);stream.writeUint8(rules.type);stream.writeUint16(1);
    const wire=new Uint8Array(stream.buffer,stream.byteOffset,stream.position);
    const action=new UpdateQueueAction(context);
    action.unserialize(wire);action.player=owner;
    action.process();
    return action.serialize();
}
export class StockCampaignPaidAiDemand {
    private readonly mixed=new StockCampaignMixedPaidAiDemand();
    private state?:StockCampaignPaidAiDemandState;
    private binding?:Basis;
    private ticket?:any;
    private factory?:any;
    private actor?:any;
    private rally?:any;
    private exitTaskType?:Function;
    private vehicleInternal?:any;
    private vehicleExitTask?:any;
    private pairFirstActor?:any;
    private pairFirstFactory?:any;
    private pairFirstRally?:any;
    private pairExitTask?:any;
    private pairExitPoint?:any;
    private pairExitNode?:any;

    capture():CampaignPaidAiDemandState|undefined{
        if(this.mixed.hasHold())return this.mixed.capture();
        return this.state?{...this.state,rally:this.state.rally?[...this.state.rally]:null,addWire:this.state.addWire?[...this.state.addWire]:null,...(this.state.pair?{pair:{...this.state.pair,rally:this.state.pair.rally?[...this.state.pair.rally]:null,secondExit:this.state.pair.secondExit?[...this.state.pair.secondExit]:null,secondNode:this.state.pair.secondNode?[...this.state.pair.secondNode]:null}}:{}),...(this.state.vehicle?{vehicle:{...this.state.vehicle,internal:this.state.vehicle.internal?[...this.state.vehicle.internal]:null,node:this.state.vehicle.node?[...this.state.vehicle.node]:null}}:{})}:undefined;
    }
    hasHold():boolean{return !!this.state||this.mixed.hasHold();}
    reservedTeam(id:number):string|undefined{
        if(this.mixed.hasHold())return this.mixed.reservedTeam(id);
        const s=this.state;
        return s&&(s.actor===id&&s.phase==="exit"||s.pair?.first===id&&s.phase!=="script")?s.team:undefined;
    }
    recruitedMembers(team:string):number[]{
        if(this.mixed.hasHold())return this.mixed.recruitedMembers(team);
        const s=this.state;
        return s?.team===team&&s.phase!=="script"&&!s.detached&&s.pair?.first!==null&&s.pair?.first!==undefined?[s.pair.first]:[];
    }
    private scriptMembers(s:StockCampaignPaidAiDemandState):number|readonly number[]{
        return s.pair?[s.pair.first!,s.actor!]:s.actor!;
    }
    private resetTicket():void{
        this.ticket=undefined;this.factory=undefined;this.actor=undefined;this.rally=undefined;
        this.exitTaskType=undefined;this.vehicleInternal=undefined;this.vehicleExitTask=undefined;this.pairExitTask=undefined;this.pairExitPoint=undefined;this.pairExitNode=undefined;
    }
    request(context:any,team:ResolvedTeamType,owner:any,runtime:Runtime):void{
        if(this.hasHold())return;
        const basis=canonicalBasis(context,team,owner);
        if(!basis){this.mixed.request(context,team,owner,runtime);return;}
        if(runtime.getMembers(team.id).length||existing(owner,basis.rules))return;
        this.binding=basis;
        this.state={version:1,team:team.id,owner:owner.playerListIndex,house:owner.mapHouse.name,type:basis.rules.name,
            taskForce:basis.taskForce,script:basis.script,tick:context.currentTick,typeIndex:basis.rules.index,waypoint:basis.waypoint,flag:basis.flag,phase:"waiting",detached:false,readyPaid:false,
            factory:null,price:null,actor:null,instance:null,rally:null,addWire:null,
            ...(basis.count===2?{pair:{required:2,first:null,factory:null,rally:null,secondExit:null,secondNode:null}}:{}),
            ...(basis.vehicle?{vehicle:{objectType:ObjectType.Vehicle,internal:null,node:null,outerLegObserved:false}}:{})};
    }
    /** Only detach this new assignment. Native BuildInfantry does not
     * abandon a factory just because a TeamType is destroyed. */
    cancelForTeam(team:string,runtime:Runtime):void{
        if(this.mixed.hasHold())this.mixed.cancelForTeam(team,runtime);
        else if(this.state?.team===team)this.detach(runtime);
    }
    compete(owner:any,runtime:Runtime):boolean{
        if(this.mixed.hasHold())return this.mixed.compete(owner,runtime);
        if(this.state&&owner===this.binding?.owner){this.detach(runtime);return true;}
        return false;
    }
    private clear():void{
        this.state=undefined;this.binding=undefined;this.resetTicket();this.pairFirstActor=undefined;this.pairFirstFactory=undefined;this.pairFirstRally=undefined;
    }
    private detach(runtime:Runtime):void{
        const s=this.state;
        if(!s)return;
        if(s.phase==="waiting"){this.clear();return;}
        if(s.phase==="script"){
            runtime.cancelPaidDemandScript(s.instance!,s.team,this.scriptMembers(s));
            this.clear();return;
        }
        s.detached=true;
    }
    update(context:any,runtime:Runtime):void{
        if(this.mixed.hasHold()){this.mixed.update(context,runtime);return;}
        const s=this.state,b=this.binding;
        if(!s||!b)return;
        const {owner,rules,team,vehicle,queueType,factoryType}=b,queue=owner.production?.getQueue(queueType);
        const actualTeam=resolveTeamType(context,team.id);
        const actual=actualTeam&&canonicalBasis(context,actualTeam,owner);
        const same=!!actual&&actual.team.section===team.section&&actual.rules===rules&&actual.taskForce===s.taskForce&&actual.script===s.script&&actual.waypoint===s.waypoint&&actual.flag===s.flag&&actual.rules.index===s.typeIndex&&actual.vehicle===vehicle&&actual.count===b.count&&actual.queueType===queueType&&actual.factoryType===factoryType;
        const possiblePaidActor=s.phase==="paid"&&!queue?.getAll().includes(this.ticket)?this.factory?.factoryTrait?.deliveringUnit:undefined;
        const first=this.pairFirstActor;
        // The first actual paid, fully exited member belongs to THIS pending
        // formation. It cannot satisfy another free-recruit lookup or be
        // counted again as the missing member. Hold unsupported losses and
        // external movement rather than manufacturing a replacement.
        const firstMemberValid=!s.pair||s.pair.first===null||
            live(first)&&first.id===s.pair.first&&first.owner===owner&&first.rules===rules&&first.purchaseValue===rules.cost&&
            context.world.hasObjectId(first.id)&&context.world.getObjectById(first.id)===first&&
            (s.phase==="script"||first.tile===this.pairFirstRally&&first.unitOrderTrait?.isIdle?.()&&live(this.pairFirstFactory)&&
                this.pairFirstFactory.owner===owner&&this.pairFirstFactory.rallyTrait?.getRallyPoint()===this.pairFirstRally);
        if(!same||!firstMemberValid||existing(owner,rules,this.actor??possiblePaidActor,first))this.detach(runtime);
        if(this.state!==s)return;
        if(s.phase==="waiting"){
            if(context.currentTick%8!==0||!queue||queue.status!==QueueStatus.Idle||queue.currentSize!==0||queue.getAll().length!==0)return;
            const factoryBasis=ordinaryFactory(context,b);
            const price=resolveAresFactoryPlantCost(rules,owner,context.rules.npatchEdition,context.rules.phobosEdition);
            if(!factoryBasis||factoryBasis.factory.factoryTrait.status!==FactoryStatus.Idle||
                (first&&(factoryBasis.factory!==this.pairFirstFactory||factoryBasis.rally!==this.pairFirstRally))||
                factoryBasis.factory.factoryTrait.deliveringUnit!==undefined||price!==rules.cost||owner.credits<price)return;
            const wire=addPaidTicket(context,owner,rules,queueType);
            const item=queue.getFirst();
            if(queue.currentSize!==1||queue.status!==QueueStatus.Active||queue.getAll().length!==1||
                item?.rules!==rules||item.quantity!==1||item.creditsEach!==price||item.creditsSpent!==0||item.progress!==0){this.clear();return;}
            this.ticket=item;this.factory=factoryBasis.factory;this.rally=factoryBasis.rally;
            s.phase="paid";s.factory=this.factory.id;s.price=price;s.rally=[this.rally.rx,this.rally.ry];s.addWire=[...wire];
            if(vehicle){this.vehicleInternal=factoryBasis.geometry.internal;s.vehicle!.internal=[this.vehicleInternal.rx,this.vehicleInternal.ry];
                s.vehicle!.node=this.vehicleInternal===this.rally?null:[this.rally.rx,this.rally.ry];}
            return;
        }
        const factory=this.factory,trait=factory?.factoryTrait;
        if(s.phase==="paid"){
            if(queue?.getAll().includes(this.ticket)){
                const stillOrdinary=ordinaryFactory(context,b);
                if(!stillOrdinary||stillOrdinary.factory!==factory||stillOrdinary.rally!==this.rally||(vehicle&&stillOrdinary.geometry?.internal!==this.vehicleInternal)||trait.status!==FactoryStatus.Idle||queue.currentSize!==1||queue.getFirst()!==this.ticket||this.ticket.rules!==rules||this.ticket.quantity!==1||
                    this.ticket.creditsEach!==s.price||rules.cost!==s.price||!live(factory)||factory.owner!==owner||
                    owner.production.getPrimaryFactory(factoryType)!==factory||
                    factory.rallyTrait?.getRallyPoint()!==this.rally||
                    factory.buildStatus!==BuildStatus.Ready||!owner.production.isAvailableForProduction(rules))this.detach(runtime);
                if(queue.status===QueueStatus.Ready&&queue.currentSize===1&&queue.getFirst()===this.ticket&&
                    this.ticket.rules===rules&&this.ticket.quantity===1&&this.ticket.creditsSpent===s.price&&this.ticket.progress===1)s.readyPaid=true;
                return; // the normal factory/refund/payment code owns this item
            }
            const produced=trait?.deliveringUnit;
            if(!s.readyPaid||!produced||trait.status!==FactoryStatus.Delivering||!live(produced)||produced.rules!==rules||
                (s.pair&&(produced===first||!context.world.hasObjectId(produced.id)||context.world.getObjectById(produced.id)!==produced))||
                produced.purchaseValue!==s.price||produced.owner!==owner){this.clear();return;}
            this.actor=produced;s.actor=produced.id;s.phase="exit";
            // Existing FactoryTrait owns actual paid delivery/rally evidence.
            // Remember only the live actual first task's runtime identity;
            // this binding is not an independent snapshot codec.
            const tasks=produced.unitOrderTrait?.getTasks?.()??[];
            if(tasks.length===1)this.exitTaskType=tasks[0]?.constructor;
            if(vehicle){
                const receipt=trait.captureCampaignPaidVehicleExitDelivery?.(factory,produced,context);
                if(!live(factory)||factory.owner!==owner||factory.rallyTrait?.getRallyPoint()!==this.rally||
                    !receipt||receipt.internal!==this.vehicleInternal||receipt.rally!==this.rally||receipt.task!==tasks[0]||!this.exitTaskType)this.detach(runtime);
                else {this.vehicleExitTask=receipt.task;s.vehicle!.outerLegObserved=this.vehicleInternal===this.rally;}
            }else{
                if(s.pair&&first){
                    const delivery=trait.captureCampaignSecondPaidInfantryExitDelivery?.(factory,produced,context,first,this.rally);
                    if(!live(factory)||factory.owner!==owner||factory.rallyTrait?.getRallyPoint()!==this.rally||
                        !delivery||!tasks[0]?.matchesCampaignInfantryFirstExit?.(context,factory,delivery.point,delivery.node,produced))this.detach(runtime);
                    else{
                        this.pairExitTask=tasks[0];this.pairExitPoint=delivery.point;this.pairExitNode=delivery.node;
                        s.pair.secondExit=[delivery.point.rx,delivery.point.ry];s.pair.secondNode=[delivery.node.tile.rx,delivery.node.tile.ry];
                    }
                }else{
                    const actualDelivery=trait.capturePaidInfantryExitDelivery?.(factory,produced,context);
                    if(!live(factory)||factory.owner!==owner||factory.rallyTrait?.getRallyPoint()!==this.rally||
                        !actualDelivery||actualDelivery.factory!==s.factory||actualDelivery.member!==s.actor||
                        actualDelivery.rally?.rx!==s.rally?.[0]||actualDelivery.rally?.ry!==s.rally?.[1]||
                        !this.exitTaskType)this.detach(runtime);
                    if(s.pair){
                        if(!tasks[0]?.matchesCampaignInfantryFirstExit?.(context,factory,this.rally,undefined,produced))this.detach(runtime);
                        else {this.pairExitTask=tasks[0];this.pairExitPoint=this.rally;}
                    }
                }
            }
            return;
        }
        const actor=this.actor;
        if(s.phase==="exit"){
            const actorLive=live(actor),factoryLive=live(factory);
            if(!actorLive||actor.owner!==owner||actor.rules!==rules||!factoryLive||
                factory.owner!==owner||factory.rallyTrait?.getRallyPoint()!==this.rally)this.detach(runtime);
            const heldByActualFactory=factoryLive&&trait?.deliveringUnit===actor;
            if(vehicle&&!s.detached&&actorLive){
                const tasks=actor.unitOrderTrait?.getTasks?.()??[];
                if(tasks.length){
                    const leg=tasks.length===1&&tasks[0]===this.vehicleExitTask?tasks[0].campaignVehicleExitLeg?.(context,factory,this.vehicleInternal,this.rally):undefined;
                    if(!leg)this.detach(runtime);
                    else if(leg==="outer")s.vehicle!.outerLegObserved=true;
                }
            }
            if(s.pair&&!s.detached&&actorLive){
                const tasks=actor.unitOrderTrait?.getTasks?.()??[];
                if(tasks.length?(tasks.length!==1||tasks[0]!==this.pairExitTask||
                    !this.pairExitTask?.matchesCampaignInfantryExitProgress?.(context,factory,this.pairExitPoint,this.pairExitNode,actor)):
                    !this.pairExitTask?.matchesCampaignInfantryExitSettlement?.(context,factory,this.pairExitPoint,this.pairExitNode,actor))this.detach(runtime);
            }
            if(s.detached){
                // A living host still owns its actual existing delivery,
                // even if this member now belongs elsewhere or is dead.
                // A destroyed host's stale pointer alone is not a live
                // binding. Its surviving actor must nevertheless finish
                // the genuine exit/retry task before dropping this hold.
                const tasks=actorLive?(actor.unitOrderTrait?.getTasks?.()??[]):[];
                const leaving=this.exitTaskType?tasks.some((task:any)=>task?.constructor===this.exitTaskType):
                    actorLive&&!actor.unitOrderTrait?.isIdle?.();
                if(heldByActualFactory||leaving)return;
                this.clear();return;
            }
            if(heldByActualFactory||!actor.unitOrderTrait?.isIdle?.())return;
            // The ordinary occupied-rally second foot delivery can settle
            // one cell away; only the actual same marked paid finished task
            // with a successful legal endpoint may witness this case.
            const settled=s.pair?this.pairExitTask?.matchesCampaignInfantryExitSettlement?.(context,factory,this.pairExitPoint,this.pairExitNode,actor):actor.tile===this.rally;
            if((vehicle&&!s.vehicle?.outerLegObserved)||trait?.status!==FactoryStatus.Idle||trait.deliveringUnit!==undefined||!settled||
                trait.unitIsInsideFactory(actor,factory,context)||!trait.unitHasClearedFactory(actor,factory,context)){this.clear();return;}
            if(s.pair&&!first){
                this.pairFirstActor=actor;this.pairFirstFactory=factory;this.pairFirstRally=this.rally;
                s.pair.first=actor.id;s.pair.factory=factory.id;s.pair.rally=[this.rally.rx,this.rally.ry];
                this.resetTicket();
                s.phase="waiting";s.readyPaid=false;s.factory=null;s.price=null;s.actor=null;s.instance=null;s.rally=null;s.addWire=null;
                return;
            }
            const members=first?[first,actor]:[actor];
            if(!runtime.startScript(context,team,members)){this.clear();return;}
            const instance=runtime.paidDemandScriptInstance(team.id,this.scriptMembers(s));
            if(instance===undefined){this.clear();return;}
            s.instance=instance;s.phase="script";
            return;
        }
        if(!live(actor)||actor.owner!==owner||actor.rules!==rules)this.detach(runtime);
    }
    afterScripts(runtime:Runtime):void{
        if(this.mixed.hasHold()){this.mixed.afterScripts(runtime);return;}
        const s=this.state;
        if(s?.phase==="script"&&runtime.paidDemandScriptInstance(s.team,this.scriptMembers(s))!==s.instance)this.clear();
    }
}

// A fixed two-category native-style demand, not a generalized arbitrary
// formation/queue scheduler. The old singleton/same-kind state stays exactly
// as before; this discriminant and the two slots only exist in the new route.
type MixedSlotPhase="waiting"|"paid"|"exit"|"recruited"|"draining"|"drained";
interface MixedSlotState {
    queueType:QueueType; type:string; typeIndex:number; phase:MixedSlotPhase;
    factory:number|null; price:number|null; actor:number|null; readyPaid:boolean;
    rally:[number,number]|null; internal:[number,number]|null; node:[number,number]|null;
    outerLegObserved:boolean; addWire:number[]|null; drainActor:number|null;
}
interface StockCampaignMixedPaidAiDemandState {
    version:1; mode:"mixed-two"; team:string; owner:number; house:string; taskForce:string;script:string;
    tick:number; waypoint:number; flag:number; phase:"waiting"|"active"|"script";detached:boolean; instance:number|null;
    // Native campaign selection order, vehicle first, infantry second.
    slots:[MixedSlotState,MixedSlotState];
    // Type-only nonfields let old state readers still narrow old witnesses.
    type?:never;typeIndex?:never;readyPaid?:never;factory?:never;price?:never;actor?:never;rally?:never;addWire?:never;vehicle?:never;pair?:never;
}
export type CampaignPaidAiDemandState=StockCampaignPaidAiDemandState|StockCampaignMixedPaidAiDemandState;
interface MixedSlot {
    basis:Basis; state:MixedSlotState; queue?:any; ticket?:any; factory?:any; rally?:any; internal?:any;
    actor?:any; exitTask?:any; exitTaskType?:Function; drainActor?:any; drainTaskType?:Function;
}
type MixedFactoryPlan={factory:any;rally:any;geometry?:any;queue:any;price:number};
const cell=(t:any):[number,number]=>[t.rx,t.ry];
const emptyQueue=(q:any):boolean=>!!q&&q.status===QueueStatus.Idle&&q.currentSize===0&&q.getAll().length===0;
function hasOtherOwnedFormation(owner:any,team:string,runtime:Runtime):boolean{
    return (owner.getOwnedObjects?.(true)??[]).some((o:any)=>{
        if(o.isDestroyed||o.isDisposed)return false;
        const assigned=runtime.getTeamForObject(o.id);
        return assigned!==undefined&&assigned!==team;
    });
}
function clearFootRally(context:any,rally:any):boolean{
    const map=context.map;
    return !!rally&&map.tiles.getByMapCoords(rally.rx,rally.ry)===rally&&map.isWithinBounds(rally)&&
        map.getTileZone(rally)===ZoneType.Ground&&!map.tileOccupation.getBridgeOnTile(rally)&&
        map.terrain.getPassableSpeed(rally,SpeedType.Foot,true,false)>0&&
        map.tileOccupation.getGroundObjectsOnTile(rally).length===0;
}
function mixedFactoryPlan(context:any,b:Basis):MixedFactoryPlan|undefined{
    const x=ordinaryFactory(context,b),queue=b.owner.production?.getQueue(b.queueType);
    const price=resolveAresFactoryPlantCost(b.rules,b.owner,context.rules.npatchEdition,context.rules.phobosEdition);
    if(!x||!emptyQueue(queue)||x.factory.factoryTrait.status!==FactoryStatus.Idle||
        x.factory.factoryTrait.deliveringUnit!==undefined||price!==b.rules.cost||
        (!b.vehicle&&!clearFootRally(context,x.rally)))return undefined;
    return {...x,queue,price};
}
/** Preserve the actual independent normal deliveries without temporarily
 * stealing either factory exit footprint or the other default rally. */
function distinctMixedRoutes(context:any,vehicle:MixedFactoryPlan,infantry:MixedFactoryPlan):boolean{
    if(vehicle.factory===infantry.factory||vehicle.queue===infantry.queue||vehicle.rally===infantry.rally)return false;
    const occ=context.map.tileOccupation;
    const a=occ.calculateTilesForGameObject(vehicle.factory.tile,vehicle.factory),
        b=occ.calculateTilesForGameObject(infantry.factory.tile,infantry.factory);
    return !a.some((t:any)=>b.includes(t))&&!a.includes(infantry.rally)&&!b.includes(vehicle.rally)&&
        !b.includes(vehicle.geometry?.internal)&&!b.includes(vehicle.geometry?.spawn);
}
function actualMixedActor(context:any,slot:MixedSlot,actor:any):boolean{
    return live(actor)&&actor.owner===slot.basis.owner&&actor.rules===slot.basis.rules&&actor.purchaseValue===slot.state.price&&
        context.world.hasObjectId(actor.id)&&context.world.getObjectById(actor.id)===actor;
}
class StockCampaignMixedPaidAiDemand {
    private state?:StockCampaignMixedPaidAiDemandState;
    private slots?:[MixedSlot,MixedSlot];
    hasHold():boolean{return this.state!==undefined;}
    capture():StockCampaignMixedPaidAiDemandState|undefined{return this.state?structuredClone(this.state):undefined;}
    reservedTeam(id:number):string|undefined{
        const s=this.state;
        // Neither a proven paid member nor an actual unverified holder
        // may be stolen by another formation while the paired latches drain.
        // The latter is reserved only, never counted as a recruited member.
        return s?.phase==="active"&&s.slots.some(slot=>slot.actor===id||slot.drainActor===id)?s.team:undefined;
    }
    recruitedMembers(team:string):number[]{
        const s=this.state;
        return s?.team===team&&s.phase==="active"&&!s.detached?
            s.slots.filter(slot=>slot.phase==="recruited").map(slot=>slot.actor!):[];
    }
    request(context:any,team:ResolvedTeamType,owner:any,runtime:Runtime):void{
        if(this.state)return;
        const basis=canonicalMixedBasis(context,team,owner);
        if(!basis||runtime.getMembers(team.id).length||hasOtherOwnedFormation(owner,team.id,runtime)||
            basis.some(b=>existing(owner,b.rules)))return;
        const make=(b:Basis):MixedSlot=>({basis:b,state:{queueType:b.queueType,type:b.rules.name,typeIndex:b.rules.index,
            phase:"waiting",factory:null,price:null,actor:null,readyPaid:false,rally:null,internal:null,node:null,
            outerLegObserved:false,addWire:null,drainActor:null}});
        this.slots=[make(basis[0]),make(basis[1])];
        const b=basis[0];
        this.state={version:1,mode:"mixed-two",team:team.id,owner:owner.playerListIndex,house:owner.mapHouse.name,
            taskForce:b.taskForce,script:b.script,tick:context.currentTick,waypoint:b.waypoint,flag:b.flag,
            phase:"waiting",detached:false,instance:null,slots:[this.slots[0].state,this.slots[1].state]};
    }
    cancelForTeam(team:string,runtime:Runtime):void{if(this.state?.team===team)this.detach(runtime);}
    compete(owner:any,runtime:Runtime):boolean{
        if(this.state&&owner===this.slots?.[0].basis.owner){this.detach(runtime);return true;}
        return false;
    }
    private clear():void{this.state=undefined;this.slots=undefined;}
    private members(s:StockCampaignMixedPaidAiDemandState):number[]{return s.slots.map(slot=>slot.actor!);}
    private detach(runtime:Runtime):void{
        const s=this.state;
        if(!s)return;
        if(s.phase==="waiting"){this.clear();return;}
        if(s.phase==="script"){runtime.cancelPaidDemandScript(s.instance!,s.team,this.members(s));this.clear();return;}
        s.detached=true;
        for(const slot of s.slots)if(slot.phase==="waiting"||slot.phase==="recruited")slot.phase="drained";
    }
    private latch(context:any,slot:MixedSlot,p:MixedFactoryPlan):boolean{
        const {basis:b,state:s}=slot;
        // The independent normal queue is authoritative. There is no
        // pair-wide rollback or artificial bank reservation if one Add fails.
        slot.queue=p.queue;slot.factory=p.factory;slot.rally=p.rally;slot.internal=p.geometry?.internal;
        s.factory=p.factory.id;s.price=p.price;s.rally=cell(p.rally);
        if(b.vehicle){s.internal=cell(slot.internal);s.node=slot.internal===p.rally?null:cell(p.rally);}
        const wire=addPaidTicket(context,b.owner,b.rules,b.queueType),item=p.queue.getFirst();
        s.addWire=[...wire];
        if(emptyQueue(p.queue)){s.phase="drained";return false;}
        // A surprising nonempty queue is a real settlement hold, never a
        // fabricated accepted member. Track the known ticket only if it
        // really is the requested rules object.
        if(!item||item.rules!==b.rules){s.phase="draining";return false;}
        slot.ticket=item;s.phase="paid";
        return p.queue.currentSize===1&&p.queue.getAll().length===1&&p.queue.status===QueueStatus.Active&&
            item.quantity===1&&item.creditsEach===p.price&&item.creditsSpent===0&&item.progress===0;
    }
    private basisStillExact(context:any,s:StockCampaignMixedPaidAiDemandState,slots:[MixedSlot,MixedSlot]):boolean{
        const b=slots[0].basis,team=resolveTeamType(context,b.team.id),actual=team&&canonicalMixedBasis(context,team,b.owner);
        return !!actual&&actual.every((a,i)=>a.team.section===slots[i].basis.team.section&&
            a.rules===slots[i].basis.rules&&a.rules.index===slots[i].state.typeIndex&&
            a.taskForce===s.taskForce&&a.script===s.script&&a.waypoint===s.waypoint&&a.flag===s.flag&&
            a.vehicle===slots[i].basis.vehicle&&a.queueType===slots[i].basis.queueType&&a.factoryType===slots[i].basis.factoryType);
    }
    private foreignSameType(slot:MixedSlot):boolean{
        const {state:s,basis:b}=slot;
        const possible=s.phase==="paid"&&!slot.queue?.getAll().includes(slot.ticket)?slot.factory?.factoryTrait?.deliveringUnit:undefined;
        return existing(b.owner,b.rules,slot.actor??possible);
    }
    private recruitedStillExact(context:any,slot:MixedSlot):boolean{
        const {basis:b,state:s,actor,factory,rally}=slot;
        return s.phase!=="recruited"||actualMixedActor(context,slot,actor)&&actor.tile===rally&&actor.unitOrderTrait?.isIdle?.()&&
            live(factory)&&factory.owner===b.owner&&factory.rallyTrait?.getRallyPoint()===rally&&
            b.owner.production.getPrimaryFactory(b.factoryType)===factory&&
            factory.factoryTrait.status===FactoryStatus.Idle&&factory.factoryTrait.deliveringUnit===undefined;
    }
    update(context:any,runtime:Runtime):void{
        const s=this.state,slots=this.slots;
        if(!s||!slots)return;
        const owner=slots[0].basis.owner;
        if(!this.basisStillExact(context,s,slots)||hasOtherOwnedFormation(owner,s.team,runtime)||
            slots.some(slot=>this.foreignSameType(slot)||s.phase!=="script"&&!this.recruitedStillExact(context,slot)))this.detach(runtime);
        if(this.state!==s)return;
        if(s.phase==="script"){
            if(slots.some(slot=>!actualMixedActor(context,slot,slot.actor))||
                runtime.paidDemandScriptInstance(s.team,this.members(s))!==s.instance)this.detach(runtime);
            return;
        }
        if(s.phase==="waiting"){
            if(context.currentTick%8!==0)return;
            const plans=[mixedFactoryPlan(context,slots[0].basis),mixedFactoryPlan(context,slots[1].basis)] as const;
            if(!plans[0]||!plans[1]||!distinctMixedRoutes(context,plans[0],plans[1]))return;
            const total=plans[0].price+plans[1].price;
            if(!Number.isSafeInteger(total)||total>0x7fffffff||!Number.isSafeInteger(owner.credits)||owner.credits<total||
                !owner.production.getAllQueues().every(emptyQueue))return;
            s.phase="active";
            // Same native-order pass, one authentic normal Add per independent
            // category. On an unexpected first failure do not create the
            // second purchase; a later sibling failure never rolls back a
            // previously accepted ticket.
            for(let i=0;i<2;i++){
                if(!this.latch(context,slots[i],plans[i]!)){this.detach(runtime);break;}
            }
            if(s.detached&&slots.every(slot=>slot.state.phase==="drained"))this.clear();
            return;
        }
        // Each native category has an independent paid latch and a distinct
        // actual factory. A detached assignment still drains BOTH.
        for(const slot of slots)this.updateSlot(context,slot,runtime);
        if(s.detached){
            if(slots.every(slot=>slot.state.phase==="drained"))this.clear();
            return;
        }
        if(slots.every(slot=>slot.state.phase==="recruited")){
            const ids=this.members(s);
            if(ids[0]===ids[1]||!slots.every(slot=>this.recruitedStillExact(context,slot))||
                !runtime.startScript(context,slots[0].basis.team,slots.map(slot=>slot.actor))){this.detach(runtime);this.clear();return;}
            const instance=runtime.paidDemandScriptInstance(s.team,ids);
            if(instance===undefined){this.clear();return;}
            s.phase="script";s.instance=instance;
        }
    }
    private observeUnverifiedDrain(slot:MixedSlot):void{
        // If the exact ticket-to-delivery identity is not provable, never
        // recruit it. Conservatively hold the actual original factory and
        // any observed delivery task until the genuine lifecycle settles.
        const observed=slot.factory?.factoryTrait?.deliveringUnit,holder=live(slot.factory)?observed:undefined;
        // A dead host's stale pointer is not a live holder, but may still
        // point to the one actual surviving exit we need to follow.
        if(observed&&!slot.drainActor){
            slot.drainActor=observed;slot.state.drainActor=observed.id;
            const task=observed.unitOrderTrait?.getCurrentTask?.();slot.drainTaskType=task?.constructor;
        }
        const actor=slot.drainActor;
        const leaving=live(actor)&&(slot.drainTaskType?
            actor.unitOrderTrait?.getTasks?.().some((task:any)=>task?.constructor===slot.drainTaskType):
            !actor.unitOrderTrait?.isIdle?.());
        if(!holder&&!leaving&&emptyQueue(slot.queue)){slot.state.phase="drained";}
    }
    private updateSlot(context:any,slot:MixedSlot,runtime:Runtime):void{
        const s=this.state!,q=slot.state,b=slot.basis,{owner,rules,vehicle,factoryType}=b;
        const {queue,ticket,factory,rally}=slot,trait=factory?.factoryTrait;
        if(q.phase==="draining"){this.observeUnverifiedDrain(slot);return;}
        if(q.phase==="paid"){
            if(queue?.getAll().includes(ticket)){
                const stillOrdinary=ordinaryFactory(context,b);
                if(!stillOrdinary||stillOrdinary.factory!==factory||stillOrdinary.rally!==rally||
                    (vehicle?stillOrdinary.geometry?.internal!==slot.internal:!clearFootRally(context,rally))||trait.status!==FactoryStatus.Idle||
                    queue.currentSize!==1||queue.getFirst()!==ticket||ticket.rules!==rules||ticket.quantity!==1||ticket.creditsEach!==q.price||
                    rules.cost!==q.price||!live(factory)||factory.owner!==owner||owner.production.getPrimaryFactory(factoryType)!==factory||
                    factory.rallyTrait?.getRallyPoint()!==rally||factory.buildStatus!==BuildStatus.Ready||!owner.production.isAvailableForProduction(rules))
                    this.detach(runtime);
                if(queue.status===QueueStatus.Ready&&queue.currentSize===1&&queue.getFirst()===ticket&&ticket.rules===rules&&
                    ticket.quantity===1&&ticket.creditsEach===q.price&&ticket.creditsSpent===q.price&&ticket.progress===1)q.readyPaid=true;
                return;
            }
            const actor=trait?.deliveringUnit;
            // The actual fully paid Ready ticket has left its owning queue
            // and the actual selected factory now holds the newly built type.
            if(!q.readyPaid||!actor||trait.status!==FactoryStatus.Delivering||actor.rules!==rules||actor.purchaseValue!==q.price||
                this.slots!.some(other=>other!==slot&&other.actor===actor)){
                this.detach(runtime);q.phase="draining";this.observeUnverifiedDrain(slot);return;
            }
            slot.actor=actor;q.actor=actor.id;q.phase="exit";
            const tasks=actor.unitOrderTrait?.getTasks?.()??[];
            if(tasks.length===1){slot.exitTask=tasks[0];slot.exitTaskType=tasks[0]?.constructor;}
            if(!actualMixedActor(context,slot,actor)||!live(factory)||factory.owner!==owner||
                factory.rallyTrait?.getRallyPoint()!==rally||!slot.exitTask){this.detach(runtime);return;}
            if(vehicle){
                const d=trait.captureCampaignPaidVehicleExitDelivery?.(factory,actor,context);
                if(!d||d.internal!==slot.internal||d.rally!==rally||d.task!==slot.exitTask)this.detach(runtime);
                else q.outerLegObserved=slot.internal===rally;
            }else{
                const d=trait.capturePaidInfantryExitDelivery?.(factory,actor,context);
                if(!d||d.factory!==q.factory||d.member!==q.actor||d.rally?.rx!==q.rally?.[0]||d.rally?.ry!==q.rally?.[1]||
                    !slot.exitTask.matchesCampaignInfantryFirstExit?.(context,factory,rally,undefined,actor))this.detach(runtime);
            }
            return;
        }
        if(q.phase!=="exit")return;
        const actor=slot.actor,actorLive=live(actor),factoryLive=live(factory),held=factoryLive&&trait?.deliveringUnit===actor;
        if(!actualMixedActor(context,slot,actor)||!factoryLive||factory.owner!==owner||factory.rallyTrait?.getRallyPoint()!==rally)this.detach(runtime);
        const tasks=actorLive?(actor.unitOrderTrait?.getTasks?.()??[]):[];
        const settled=()=>vehicle?slot.exitTask?.matchesCampaignVehicleExitSettlement?.(context,factory,slot.internal,rally,actor,q.outerLegObserved):
            slot.exitTask?.matchesCampaignInfantryExitSettlement?.(context,factory,rally,undefined,actor);
        if(!s.detached&&actorLive){
            if(tasks.length){
                if(tasks.length!==1||tasks[0]!==slot.exitTask)this.detach(runtime);
                else if(vehicle){
                    const leg=slot.exitTask.campaignVehicleExitLeg?.(context,factory,slot.internal,rally);
                    if(!leg)this.detach(runtime);else if(leg==="outer")q.outerLegObserved=true;
                }else if(!slot.exitTask.matchesCampaignInfantryExitProgress?.(context,factory,rally,undefined,actor))this.detach(runtime);
            }else if(!settled())this.detach(runtime);
        }
        if(s.detached){
            const leaving=slot.exitTaskType?tasks.some((task:any)=>task?.constructor===slot.exitTaskType):actorLive&&!actor.unitOrderTrait?.isIdle?.();
            if(!held&&!leaving)q.phase="drained";
            return;
        }
        if(held||!actor.unitOrderTrait?.isIdle?.())return;
        if(trait?.status!==FactoryStatus.Idle||trait.deliveringUnit!==undefined||!settled()||
            trait.unitIsInsideFactory(actor,factory,context)||!trait.unitHasClearedFactory(actor,factory,context)){
            this.detach(runtime);q.phase="drained";return;
        }
        q.phase="recruited";
    }
    afterScripts(runtime:Runtime):void{
        const s=this.state;
        if(s?.phase==="script"&&runtime.paidDemandScriptInstance(s.team,this.members(s))!==s.instance)this.clear();
    }
}
