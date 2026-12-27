type RuleSection = { entries: Map<string, unknown> };
import type { ArmorRegistry, ArmorId } from "@/extensions/ares/AresArmor";

export interface ShieldDefinition {
    readonly id: string;
    readonly strength: number;
    readonly initialStrength: number;
    readonly armor: ArmorId;
    readonly inheritArmor: boolean;
    readonly absorbOverDamage: boolean;
    readonly absorbPercent: number;
    readonly passPercent: number;
    readonly receivedDamageMin: number;
    readonly receivedDamageMax: number;
    readonly healingAmount: number;
    readonly healingFrames: number;
    readonly restartOnDamage: boolean;
    readonly combatDelay: number;
    readonly respawnAmount: number;
    readonly respawnFrames: number;
}

function get(section: RuleSection,key:string): string {
    for(const [name,value] of section.entries) {
        if(name.toLowerCase()===key.toLowerCase() && typeof value==="string") return value.trim();
    }
    return "";
}
function numeric(section:RuleSection,key:string,fallback:number):number {
    const text=get(section,key);
    if(!text)return fallback;
    const n=text.endsWith("%")?Number(text.slice(0,-1))/100:Number(text);
    return Number.isFinite(n)?n:fallback;
}
function bool(section:RuleSection,key:string):boolean {
    return ["yes","true","1","on"].includes(get(section,key).toLowerCase());
}
function fraction(section:RuleSection,key:string,fallback:number):number {
    const n=numeric(section,key,fallback);
    return n>=0 && n<=1? n:fallback;
}

// The extension treats [-1,1] as a fraction of maximum HP; -0.5 ties
// round away from zero like positive ones. Larger amounts truncate to HP.
function poolAmount(section:RuleSection, key:string, strength:number):number {
    const authored=numeric(section,key,0);
    const hp=Math.abs(authored)<=1
        ? Math.sign(authored) * Math.round(Math.abs(authored)*strength)
        : Math.trunc(authored);
    return Number.isSafeInteger(hp) ? Math.max(-strength,Math.min(hp,strength)) : 0;
}
function frames(section:RuleSection,key:string,units:number):number {
    const n=Math.trunc(numeric(section,key,0)*units);
    return Number.isSafeInteger(n) && n>=0 && n<=2147483647 ? n : 0;
}
const I32_MIN = -2147483648, I32_MAX = 2147483647;
export const parseShieldDamageLimit = (value: number): number | undefined =>
    Number.isInteger(value) && value >= I32_MIN && value <= I32_MAX ? value : undefined;

export interface ShieldHitLimits {
    min?: number;
    max?: number;
    minMultiplier?: number;
    maxMultiplier?: number;
}

/** Match the extension's signed, saturating multiplication, truncating toward zero.
 * Inverted ranges are malformed: deterministically keep the pre-limit hit. */
export function clampShieldHit(amount: number, shield: ShieldDefinition, override?: ShieldHitLimits): number {
    const scaled = (n: number, multiplier = 1) =>
        Math.trunc(Math.max(I32_MIN, Math.min(I32_MAX, n * multiplier)));
    const lo = scaled(override?.min ?? shield.receivedDamageMin, override?.minMultiplier);
    const hi = scaled(override?.max ?? shield.receivedDamageMax, override?.maxMultiplier);
    return lo <= hi ? Math.max(lo, Math.min(hi, amount)) : amount;
}

export function readPhobosShields(ini: { getSection(name:string): RuleSection | undefined },
    armor: ArmorRegistry): ReadonlyMap<string, ShieldDefinition> {
    const result=new Map<string,ShieldDefinition>();
    for (const raw of ini.getSection("ShieldTypes")?.entries.values() ?? []) {
        if (typeof raw!=="string") continue;
        const name=raw.trim(), id=name.toLowerCase();
        if (!id || id==="none" || result.has(id)) continue;
        const section=ini.getSection(name);
        if (!section) continue;
        const strength=Math.trunc(numeric(section,"Strength",0));
        if (!Number.isSafeInteger(strength) || strength<=0 || strength>0x7fffffff) continue;
        const initial=Math.trunc(numeric(section,"InitialStrength",strength));
        result.set(id,{ id,strength,initialStrength:Math.max(0,Math.min(strength,
            Number.isSafeInteger(initial)?initial:strength)),
            armor:armor.resolve(get(section,"Armor")),
            inheritArmor:bool(section,"InheritArmorFromTechno"),
            absorbOverDamage:bool(section,"AbsorbOverDamage"),
            absorbPercent:fraction(section,"AbsorbPercent",1),
            passPercent:fraction(section,"PassPercent",0),
            receivedDamageMin:parseShieldDamageLimit(numeric(section,"ReceivedDamage.Minimum",NaN)) ?? I32_MIN,
            receivedDamageMax:parseShieldDamageLimit(numeric(section,"ReceivedDamage.Maximum",NaN)) ?? I32_MAX,
            healingAmount:poolAmount(section,"SelfHealing",strength),
            healingFrames:frames(section,"SelfHealing.Rate",900),
            restartOnDamage:!get(section,"SelfHealing.RestartInCombat") || bool(section,"SelfHealing.RestartInCombat"),
            combatDelay:frames(section,"SelfHealing.RestartInCombatDelay",1),
            respawnAmount:Math.max(0,poolAmount(section,"Respawn",strength)),
            respawnFrames:frames(section,"Respawn.Rate",900) });
    }
    return result;
}

/** A single warhead may hit the body through one kind of shield but not another. */
export interface ShieldWarheadFilter {
    phobosShieldPenetrate?: boolean;
    phobosShieldPenetrateTypes?: readonly string[];
    phobosShieldAffectTypes?: readonly string[];
}
export function penetratesShield(warhead:ShieldWarheadFilter, definition:ShieldDefinition):boolean {
    if (!warhead.phobosShieldPenetrate) return false;
    const types=warhead.phobosShieldPenetrateTypes?.length
        ? warhead.phobosShieldPenetrateTypes : warhead.phobosShieldAffectTypes;
    return !types?.length || types.includes(definition.id);
}

/** Shared by order selection, threat evaluation and pre-damage warhead effects. */
export function effectiveShieldArmor(bodyArmor:ArmorId,active:ShieldDefinition | undefined,warhead:ShieldWarheadFilter):ArmorId {
    return active && !active.inheritArmor && !penetratesShield(warhead,active) ? active.armor : bodyArmor;
}
