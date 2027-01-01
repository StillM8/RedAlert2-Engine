import type {MultiEngineerPolicy} from "./MultiEngineerPolicy";
import {isMountedStockYrLegacyProfile,type YrAreaArmorProfile} from "./YrOrdinaryAreaArmorPolicy";

export const YR_STOCK_TRIGGER_OUTCOME_POLICY="yr-stock-trigger-house-type-outcome-v1" as const;
export type YrStockTriggerOutcomePolicy="legacy"|typeof YR_STOCK_TRIGGER_OUTCOME_POLICY;
export function resolveYrStockTriggerOutcomePolicy(profile:YrAreaArmorProfile|undefined,
    engineer:MultiEngineerPolicy,npatch:string,phobos:string):YrStockTriggerOutcomePolicy{
    return isMountedStockYrLegacyProfile(profile,engineer,npatch,phobos)?YR_STOCK_TRIGGER_OUTCOME_POLICY:"legacy";
}

import type {IniFile} from "@/data/IniFile";
import {authoredCampaignHouseMatches} from "@/game/trigger/HouseReference";
const normalize=(value:unknown)=>String(value??"").trim().toLocaleLowerCase("en-US");
function orderedTypes(ini:IniFile):string[]|undefined{
    const entries=[...(ini.getSection("Countries")?.entries??[])];
    if(!entries.length||entries.length>256)return undefined;
    const names=entries.map(([key,value],index)=>key===String(index)&&(!Array.isArray(value)||value.length===1)?normalize(Array.isArray(value)?value[0]:value):"");
    return names.every(n=>/^[a-z0-9_.-]+$/.test(n))&&new Set(names).size===names.length?names:undefined;
}
/** Native HouseType IDs are allocation order in the initial country table.
 * Do not treat a later overwritten/sparse merged map table as proof of that
 * order. Only an exact preserved, contiguous base type registry is admitted. */
export function stockYrTriggerCountryTypes(base:IniFile,merged:IniFile):readonly string[]|undefined{
    const a=orderedTypes(base),b=orderedTypes(merged);
    return a&&b&&a.length===b.length&&a.every((name,i)=>name===b[i])?Object.freeze(a):undefined;
}
export interface StockYrTriggerOutcomeWitness {humanTypeMatch:boolean;target?:any;}
/** Native numeric parameter is a HouseType ID, not a map house, country menu,
 * current alliance, UI alias or player slot. The named engine adapter must
 * first identify one actual authored map house and then use its Country type. */
export function stockYrTriggerOutcomeWitness(context:any,reference:unknown):StockYrTriggerOutcomeWitness|undefined{
    if(context.rules?.yrStockTriggerOutcomePolicy!==YR_STOCK_TRIGGER_OUTCOME_POLICY)return undefined;
    const types=context.rules.stockYrTriggerCountryTypes,human=context.getSoloCampaignHuman?.();
    if(!types?.length||!human)return undefined;
    const countryType=(p:any)=>{
        if(!p?.mapHouse||p.isNeutral||p.isObserver)return -1;
        const authored=normalize(p.mapHouse.country),actual=normalize(p.country?.id);
        return authored&&authored===actual?types.indexOf(actual):-1;
    };
    const humanType=countryType(human);if(humanType<0)return undefined;
    const raw=normalize(reference);
    if(/^[0-9]+$/.test(raw)){
        const type=Number(raw);
        if(!Number.isSafeInteger(type)||type<0||type>=types.length)return undefined;
        const matches=(context.getAllPlayers?.()??[]).filter((p:any)=>countryType(p)===type);
        if(!matches.length)return undefined; // no new neutral/absent-country outcome
        const humanTypeMatch=type===humanType;
        // Native flags PlayerPtr; a raw type never asserts one particular map
        // house among several of that country. Attribute only an unambiguous
        // target, or the canonical human when its own type matches.
        return {humanTypeMatch,target:humanTypeMatch?human:matches.length===1?matches[0]:undefined};
    }
    const matches=authoredCampaignHouseMatches(context,reference);
    if(matches.length!==1)return undefined;
    const target=matches[0],type=countryType(target);
    return type>=0?{humanTypeMatch:type===humanType,target}:undefined;
}
