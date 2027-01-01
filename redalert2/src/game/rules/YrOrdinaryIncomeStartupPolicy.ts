import type { MultiEngineerPolicy } from "./MultiEngineerPolicy";
import {isMountedStockYrLegacyProfile,type YrAreaArmorProfile} from "./YrOrdinaryAreaArmorPolicy";

// Ordinary positive startup cash in matching community retail YR1.001
// reference c2166a4: BuildingClass::Captured and Grand_Opening.
export const YR_ORDINARY_INCOME_STARTUP_POLICY = "yr-ordinary-neutral-income-startup-v1" as const;
export type YrOrdinaryIncomeStartupPolicy = "legacy" | typeof YR_ORDINARY_INCOME_STARTUP_POLICY;
export function resolveYrOrdinaryIncomeStartupPolicy(profile: YrAreaArmorProfile|undefined,
    engineerPolicy:MultiEngineerPolicy,npatch:string,phobos:string):YrOrdinaryIncomeStartupPolicy {
    return isMountedStockYrLegacyProfile(profile,engineerPolicy,npatch,phobos)
        ?YR_ORDINARY_INCOME_STARTUP_POLICY:"legacy";
}
