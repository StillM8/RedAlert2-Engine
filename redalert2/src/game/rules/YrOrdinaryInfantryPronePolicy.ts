import type {MultiEngineerPolicy} from "./MultiEngineerPolicy";
import {isMountedStockYrLegacyProfile,type YrAreaArmorProfile,type YrAreaArmorBounds} from "./YrOrdinaryAreaArmorPolicy";

export const YR_ORDINARY_INFANTRY_PRONE_POLICY="yr-ordinary-prone-infantry-integer-damage-v1" as const;
export type YrOrdinaryInfantryPronePolicy="legacy"|typeof YR_ORDINARY_INFANTRY_PRONE_POLICY;
export function resolveYrOrdinaryInfantryPronePolicy(profile:YrAreaArmorProfile|undefined,
    policy:MultiEngineerPolicy,npatch:string,phobos:string):YrOrdinaryInfantryPronePolicy {
    return isMountedStockYrLegacyProfile(profile,policy,npatch,phobos)?YR_ORDINARY_INFANTRY_PRONE_POLICY:"legacy";
}
// Matched native InfantryClass::Take_Damage first truncates positive
// prone-scaled damage, with a min-one bound, before base Modify_Damage.
// Direct ordinary positive body only; retain clamping/zero/malformed cases
// whose native float or project history cannot be established.
export function yrOrdinaryProneDamage(raw:number,prone:number,armor:number,legacy:number,bounds?:YrAreaArmorBounds):number|undefined{
    if(!bounds||!Number.isSafeInteger(raw)||raw<=0||raw>0x7fffffff||
        !Number.isFinite(prone)||prone<=0||prone>1||!Number.isFinite(armor)||armor<=0||
        !Number.isSafeInteger(legacy)||legacy<=0||legacy!==Math.floor(raw*prone*armor))return undefined;
    const f=Math.fround,proneBody=Math.max(1,Math.floor(raw*prone));
    if(Math.max(1,Math.floor(f(f(raw)*f(prone))))!==proneBody)return undefined;
    const candidate=Math.floor(proneBody*armor);
    if(Math.floor(f(f(proneBody)*f(armor)))!==candidate||
        !Number.isSafeInteger(candidate)||candidate<bounds.min||candidate>bounds.max||
        legacy<bounds.min||legacy>bounds.max)return undefined;
    return candidate;
}
