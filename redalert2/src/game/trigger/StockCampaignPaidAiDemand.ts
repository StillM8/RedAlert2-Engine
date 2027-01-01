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
}
interface Runtime {
    startScript(context:any,team:ResolvedTeamType,actors:readonly any[]):boolean;
    getMembers(team:string):number[];
    getTeamForObject(id:number):string|undefined;
    paidDemandScriptInstance(team:string,actor:number|readonly number[]):number|undefined;
    cancelPaidDemandScript(instance:number,team:string,actor:number|readonly number[]):void;
}
type Basis={team:ResolvedTeamType;owner:any;rules:any;taskForce:string;script:string;waypoint:number;flag:number;count:1|2;vehicle:boolean;queueType:QueueType;factoryType:FactoryType};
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

function canonicalBasis(context:any,team:ResolvedTeamType,owner:any):Basis|undefined {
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
    if([...task!.entries.keys()].some(k=>!["group","name","0"].includes(normal(k))))return undefined;
    const spec=raw(task,"0").match(/^([12]),\s*([A-Za-z0-9_]+)$/);
    const steps=teamScriptSteps(context,team);
    if(!spec||!validTeamProgram(steps,context)||steps.length!==2||steps[0].action!==3||
        !stockTeamLoopWaypoint(context,steps[0].argument)||steps[1].action!==39||steps[1].argument>=100||
        [...scriptSection.entries.keys()].some((k:string)=>!["name","0","1"].includes(normal(k)))||
        !scriptSection.entries.has("0")||!scriptSection.entries.has("1"))return undefined;
    const count=spec[1]==="2"?2:1;
    const rules=resolveUnitRules(context,spec[2]);
    const vehicle=rules?.type===ObjectType.Vehicle;
    if(!rules||rules.name!==spec[2]||vehicle&&count!==1||
        (vehicle?!isOrdinaryCampaignPaidVehicle(context,owner,rules):rules.type!==ObjectType.Infantry||
        rules.locomotor!==LocomotorType.Infantry||rules.movementZone!==MovementZone.Infantry||rules.speedType!==SpeedType.Foot)||
        !(rules.speed>0)||!Number.isSafeInteger(rules.cost)||rules.cost<=10||rules.cost>0x7fffffff||Math.fround(rules.cost)!==rules.cost||!Number.isSafeInteger(rules.index)||rules.index<0||rules.index>0xffffffff||
        rules.consideredAircraft||rules.naval||rules.jumpjet||rules.teleporter||rules.engineer||
        rules.deployToFire||rules.deploysInto||rules.spawns||rules.missileSpawn||rules.passengers||rules.slaved||
        rules.enslaves||rules.superWeapon||!rules.isAvailableTo(owner.country))return undefined;
    return {team,owner,rules,taskForce,script,waypoint:steps[0].argument,flag:steps[1].argument,count,vehicle,
        queueType:vehicle?QueueType.Vehicles:QueueType.Infantry,factoryType:vehicle?FactoryType.UnitType:FactoryType.InfantryType};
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

    capture():StockCampaignPaidAiDemandState|undefined{
        return this.state?{...this.state,rally:this.state.rally?[...this.state.rally]:null,addWire:this.state.addWire?[...this.state.addWire]:null,...(this.state.pair?{pair:{...this.state.pair,rally:this.state.pair.rally?[...this.state.pair.rally]:null,secondExit:this.state.pair.secondExit?[...this.state.pair.secondExit]:null,secondNode:this.state.pair.secondNode?[...this.state.pair.secondNode]:null}}:{}),...(this.state.vehicle?{vehicle:{...this.state.vehicle,internal:this.state.vehicle.internal?[...this.state.vehicle.internal]:null,node:this.state.vehicle.node?[...this.state.vehicle.node]:null}}:{})}:undefined;
    }
    hasHold():boolean{return !!this.state;}
    reservedTeam(id:number):string|undefined{
        const s=this.state;
        return s&&(s.actor===id&&s.phase==="exit"||s.pair?.first===id&&s.phase!=="script")?s.team:undefined;
    }
    recruitedMembers(team:string):number[]{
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
        if(this.state)return;
        const basis=canonicalBasis(context,team,owner);
        if(!basis||runtime.getMembers(team.id).length||existing(owner,basis.rules))return;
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
        if(this.state?.team===team)this.detach(runtime);
    }
    compete(owner:any,runtime:Runtime):boolean{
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
        const s=this.state;
        if(s?.phase==="script"&&runtime.paidDemandScriptInstance(s.team,this.scriptMembers(s))!==s.instance)this.clear();
    }
}
