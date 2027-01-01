import {ObjectType} from "@/engine/type/ObjectType";
import {BuildStatus} from "@/game/gameobject/BuildStatus";
import {BuildCat,FactoryType} from "./TechnoRules";
import {FactoryStatus} from "@/game/gameobject/trait/FactoryStatus";
import {QueueType,QueueStatus} from "@/game/player/production/ProductionQueue";
import {isMountedStockYrLegacyProfile,type YrAreaArmorProfile} from "./YrOrdinaryAreaArmorPolicy";
import type {MultiEngineerPolicy} from "./MultiEngineerPolicy";

export const YR_ORDINARY_LOW_POWER_POLICY="yr-ordinary-single-factory-low-power-rate-v1" as const;
export type YrOrdinaryLowPowerPolicy=typeof YR_ORDINARY_LOW_POWER_POLICY|"legacy";
export function resolveYrOrdinaryLowPowerPolicy(profile:YrAreaArmorProfile|undefined,engineerPolicy:MultiEngineerPolicy,npatch:string,phobos:string):YrOrdinaryLowPowerPolicy{
    return isMountedStockYrLegacyProfile(profile,engineerPolicy,npatch,phobos)?YR_ORDINARY_LOW_POWER_POLICY:"legacy";
}
function rawDefault(section:any,key:string,expected:number):boolean{
    if(!section?.has(key))return true;
    const raw=section.getString(key).trim();
    if(!/^\+?(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw))return false;
    return Number(raw)===expected;
}
function neutralHouse(ini:any,owner:any,category:string):boolean{
    const keys=["Cost"+category+"Mult","Buildtime"+category+"Mult"];
    const neutral=(s:any)=>!s?.has("$Inherits")&&keys.every(k=>rawDefault(s,k,1));
    if(!ini||typeof owner.country?.id!=="string"||!neutral(owner.houseName?ini.getSection(owner.houseName):undefined))return false;
    const visited=new Set<string>();let name=owner.country.id;
    for(let i=0;i<8&&name;i++){
        const section=ini.getSection(name),key=name.toLowerCase();
        if(visited.has(key)||!section||!neutral(section))return false;
        visited.add(key);
        const parent=section.getString("ParentCountry").trim();
        if(!parent||parent.toLowerCase()===key)return true;
        name=parent;
    }
    return false;
}
const positiveInt=(n:number)=>Number.isSafeInteger(n)&&n>0&&n<=0x7fffffff;
/** Native TechnoClass::Time_To_Build uses 1-(1-powerFraction)*penalty.
 * Correct only a proved ordinary paid head in the existing queue rate grid.
 * Preserve the legacy house modifier and its event/checkpoint state, all
 * other categories, authored BuildTime hooks, pricing and placement. */
export function selectYrOrdinaryLowPowerRate(world:any,player:any,queue:any,item:any,factoryType:FactoryType,factoryCount:number,legacy:number):number|undefined{
    const rules=world?.rules,g=rules?.general,r=item?.rules,p=player?.powerTrait;
    if(rules?.yrOrdinaryLowPowerPolicy!==YR_ORDINARY_LOW_POWER_POLICY||
        rules.multiEngineerPolicy!=="legacy"||rules.npatchEdition!=="none"||rules.phobosEdition!=="none"||
        !g||!r||!p||player.isAi!==false||player.isCombatant?.()!==true||p.isLowPower?.()!==true||
        !positiveInt(p.power)||!positiveInt(p.drain)||p.power!==Math.fround(p.power)||p.drain!==Math.fround(p.drain)||p.power>=p.drain||
        queue?.status!==QueueStatus.Active||queue.currentSize!==1||queue.getFirst()!==item||item.quantity!==1||
        factoryCount!==1||player.production.getFactoryCount(factoryType)!==1||
        !positiveInt(r.cost)||item.creditsEach!==r.cost||r.buildTimeMultiplier!==1||r.wall||
        !Number.isSafeInteger(item.creditsSpent)||item.creditsSpent<0||item.creditsSpent>=r.cost||
        !Number.isSafeInteger(player.credits)||player.credits<r.cost-item.creditsSpent||
        r.aresAntaresType?.buildTime&&Object.values(r.aresAntaresType.buildTime).some(v=>v!==undefined))return undefined;
    const ratio=p.power/p.drain;
    if(ratio<=0.5||ratio>0.875||ratio!==Math.fround(ratio)||Math.fround(1-Math.fround(1-ratio))!==ratio)return undefined;
    const ini=rules.getIni?.();
    const infantry=queue.type===QueueType.Infantry&&factoryType===FactoryType.InfantryType&&r.type===ObjectType.Infantry;
    const generator=queue.type===QueueType.Structures&&factoryType===FactoryType.BuildingType&&r.type===ObjectType.Building&&
        r.buildCat===BuildCat.Power&&r.factory===FactoryType.None&&positiveInt(r.power)&&!r.powered&&!r.needsEngineer&&
        !r.constructionYard&&!r.undeploysInto&&!r.deploysInto&&!r.powersUpBuilding&&!r.upgradeSlots&&!r.freeUnit&&
        !r.occupantsPowerBonus&&!r.phobosPowerPlantEnhancer&&!r.factoryPlantBonuses&&!r.cloning&&!r.grinding&&
        !r.produceCashStartup&&!r.produceCashAmount&&!r.radar&&!r.superWeapon&&!r.superWeapon2;
    if(!infantry&&!generator||infantry&&(r.engineer||r.deployer||r.deploysInto||r.undeploysInto||r.passengers||r.spawns||r.slaved)||
        r.aresAntaresType?.fakeOf||r.aresAntaresType?.convert||r.operatorAny||r.operator?.length||
        !neutralHouse(ini,player,infantry?"Infantry":"Buildings"))return undefined;
    const section=ini?.getSection("General");
    // The matching native defaults are 1, .5 and .9. If max is omitted,
    // this engine's legacy default is 1; here the admitted ratio is below
    // BOTH ceilings, so the discrepancy in default parsing is irrelevant.
    if(!section||g.lowPowerPenaltyModifier!==1||g.minLowPowerProductionSpeed!==0.5||
        g.maxLowPowerProductionSpeed!==(section.has("MaxLowPowerProductionSpeed")?Math.trunc(0.9*65536)/65536:1)||
        !rawDefault(section,"LowPowerPenaltyModifier",1)||!rawDefault(section,"MinLowPowerProductionSpeed",0.5)||
        !rawDefault(section,"MaxLowPowerProductionSpeed",0.9)||
        p.getBlackoutDuration?.()!==0||p.isAresBatteryActive?.()!==false||p.getAresAuxiliaryPower?.()!==0)return undefined;
    // No capped/floor cases or changes to the existing house-level rate.
    if(ratio>g.maxLowPowerProductionSpeed||legacy!==Math.max(0.5,1-2*(1-ratio))||ratio<=legacy)return undefined;
    const primary=player.production.getPrimaryFactory(factoryType),objects=world.getWorld?.();
    const present=(o:any)=>objects?.hasObjectId?.(o.id)===true&&objects.getObjectById(o.id)===o;
    if(!primary||primary.owner!==player||!primary.isBuilding?.()||!primary.isSpawned||primary.isDestroyed||primary.isDisposed||
        !present(primary)||primary.buildStatus!==BuildStatus.Ready||primary.rules.powered!==false||
        primary.factoryTrait?.type!==factoryType||primary.factoryTrait.isCloningVats||
        primary.factoryTrait.status!==FactoryStatus.Idle||primary.unitOrderTrait?.isIdle?.()!==true||
        primary.warpedOutTrait?.isActive?.()||primary.empTrait?.isUnderEMP?.()||
        primary.rules.aresBuilding?.factoryExplicitOnly)return undefined;
    // Reconcile the actual normal full-health generator/drain ledger, not
    // theoretical power under damage, blackout, upgrade, capture in limbo,
    // auxiliary Battery or extension effects. Ordinary payment remains the
    // caller's current queue, so there is no new persistent state.
    let generation=0,drain=0,matching=0;
    for(const b of player.buildings??[]){
        const h=b.rules;
        if(b.owner!==player||!b.isSpawned||b.isDestroyed||b.isDisposed||!present(b)||b.limboData||
            !h||b.warpedOutTrait?.isActive?.()||b.empTrait?.isUnderEMP?.()||
            h.occupantsPowerBonus||h.phobosPowerPlantEnhancer||b.aresUpgradeTrait||
            h.factoryPlantBonuses&&Object.values(h.factoryPlantBonuses).some(v=>v!==1))return undefined;
        if(h.factory===factoryType)matching++;
        if(!Number.isSafeInteger(h.power))return undefined;
        if(h.power!==0){
            if(b.buildStatus!==BuildStatus.Ready||h.needsEngineer||h.aresBuilding?.extraPower||
                !positiveInt(b.healthTrait?.getMaxHitPoints?.())||b.healthTrait?.getHitPoints?.()!==b.healthTrait?.getMaxHitPoints?.())return undefined;
            if(h.power>0)generation+=h.power;else drain-=h.power;
        }
    }
    if(matching!==1||generation!==p.power||drain!==p.drain)return undefined;
    return ratio;
}
