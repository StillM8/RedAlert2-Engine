import { ObjectType } from "@/engine/type/ObjectType";

/** Documented Ares 3.0 production options. Deliberately separate from the
 * historical engine-only Kind:argument payout model in AresSecretLabs.ts. */
export interface AresSecretLabPlanRef {name:string; type?:ObjectType;}
export interface AresSecretLabPlan {name:string; type:ObjectType;}
export interface AresSecretLabProductionRules {
    options?: readonly string[];
    /** Distinguish an explicitly authored native <default> from no authoring. */
    nativeAuthoring?: boolean;
    generateOnCapture: boolean;
    fixed: readonly AresSecretLabPlanRef[];
    requiredHouses: readonly string[];
    forbiddenHouses: readonly string[];
}
interface Reader {
    has(key:string):boolean;
    getArray(key:string):string[];
    getString(key:string):string|undefined;
    getBool(key:string,fallback?:boolean):boolean;
}
const norm=(name:string)=>name.trim().toLocaleLowerCase("en-US");
const names=(values:readonly string[]|undefined)=>(values??[]).map(v=>v.trim()).filter(v=>v&&norm(v)!=="none"&&norm(v)!=="<none>");
export const ARES_SECRET_LAB_PLAN_TYPES=[ObjectType.Infantry,ObjectType.Vehicle,ObjectType.Aircraft,ObjectType.Building] as const;
export function parseAresSecretLabProductionRules(ini:Reader):AresSecretLabProductionRules {
    const fixed: AresSecretLabPlanRef[]=[];
    for(const [key,type] of [["SecretInfantry",ObjectType.Infantry],["SecretUnit",ObjectType.Vehicle],["SecretBuilding",ObjectType.Building]] as const){
        const name=ini.getString(key)?.trim();if(name&&names([name]).length)fixed.push({name,type});
    }
    const optionsAuthored=ini.has("SecretLab.PossibleBoons");
    // Antares NullableVector clears HasValue for the whole case-insensitive
    // <default> sentinel, then the lab falls back to the stock global list.
    const useDefault=norm(ini.getString("SecretLab.PossibleBoons")??"")==="<default>";
    return {options:optionsAuthored&&!useDefault?names(ini.getArray("SecretLab.PossibleBoons")):undefined,
        nativeAuthoring:optionsAuthored||ini.has("SecretLab.GenerateOnCapture")||fixed.length>0,
        generateOnCapture:ini.getBool("SecretLab.GenerateOnCapture",false),fixed,
        requiredHouses:names(ini.getArray("SecretLab.RequiredHouses")).map(norm),forbiddenHouses:names(ini.getArray("SecretLab.ForbiddenHouses")).map(norm)};
}
export function parseAresSecretLabPlanDefaults(ini:Pick<Reader,"getArray">):AresSecretLabPlanRef[] {
    return ([["SecretInfantry",ObjectType.Infantry],["SecretUnits",ObjectType.Vehicle],["SecretBuildings",ObjectType.Building]] as const)
        .flatMap(([key,type])=>names(ini.getArray(key)).map(name=>({name,type})));
}
/** Native authoring wins over the explicitly selected historical payout. */
export function usesSecretLabProduction(config:AresSecretLabProductionRules|undefined,general:any):boolean {
    return !!config&&(!general?.legacySecretLabPayouts||config.nativeAuthoring||config.options!==undefined||config.fixed.length>0||!!general.secretLabPlanDefaults?.length);
}
export function secretLabPlanCandidates(labRules:AresSecretLabProductionRules, defaults:readonly AresSecretLabPlanRef[]):readonly AresSecretLabPlanRef[] {
    if(labRules.fixed.length)return labRules.fixed;
    return labRules.options!==undefined?labRules.options.map(name=>({name})):defaults;
}
export function resolveSecretLabPlan(rules:any, ref:AresSecretLabPlanRef):any|undefined {
    const tables:ReadonlyArray<readonly [ObjectType,Map<string,any>|undefined]>=[
        [ObjectType.Infantry,rules.infantryRules],[ObjectType.Vehicle,rules.vehicleRules],
        [ObjectType.Aircraft,rules.aircraftRules],[ObjectType.Building,rules.buildingRules],
    ];
    const wanted=norm(ref.name);
    const matches=tables.flatMap(([type,table])=>ref.type!==undefined&&ref.type!==type?[]:
        [...(table?.values()??[])].filter(candidate=>norm(candidate.name)===wanted));
    // Native identifiers belong to the global TechnoType namespace. Do not
    // guess which object category an ambiguous engine-local ID represents.
    return matches.length===1?matches[0]:undefined;
}
export function canCountryReceiveSecretLabPlan(rules:AresSecretLabProductionRules|undefined,country:any):boolean {
    const tokens=[country?.id,country?.name].filter((v):v is string=>typeof v==="string"&&!!v.trim()).map(norm);
    if(!tokens.length)return false;
    const required=rules?.requiredHouses??[],forbidden=rules?.forbiddenHouses??[];
    return (!required.length||required.some(n=>tokens.includes(n)))&&!forbidden.some(n=>tokens.includes(n));
}
export function sameSecretLabPlan(a:AresSecretLabPlan,b:AresSecretLabPlan):boolean {
    return a.type===b.type&&norm(a.name)===norm(b.name);
}
