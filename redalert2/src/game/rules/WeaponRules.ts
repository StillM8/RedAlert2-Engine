import {readOrdinaryRearmDelay,type OrdinaryRearmDelay} from "@/extensions/phobos/OrdinaryRearmDelay";
import {readOrdinaryPhobosTargetMasks,type OrdinaryPhobosTargetMasks} from "@/extensions/phobos/OrdinaryTargetFilters";
import { ObjectRules } from './ObjectRules';
import { parseAresApplyDamage } from '@/extensions/ares/AresOrdinaryShotDamage';
import {
    parseAresChronoPrisonWeapon,
    type AresChronoPrisonWeaponRules,
} from '@/extensions/ares/AresChronoPrisons';
import {
    parseAresWeaponVisualRules,
    resolveAresLaserThickness,
    type AresWeaponVisualRules,
} from '@/extensions/ares/AresWeaponVisuals';
import {
    parseAresIvanBombRules,
    type AresIvanBombRules,
} from '@/extensions/ares/AresIvanBombs';
import { parseAresRgb, type AresRgb } from '@/extensions/ares/AresWeaponVisuals';
export class WeaponRules {
    private rules: any;
    public phobosOrdinaryRearmDelay: OrdinaryRearmDelay;
    public phobosOrdinaryTargetMasks!: OrdinaryPhobosTargetMasks;
    /**
     * Antares `[CombatDamage] BerserkROFMultiplier`: the global fallback for
     * the per-type `Berserk.ROFMultiplier`.
     */
    public combatDamage?: { berserkRofMultiplier?: number; openToppedDamageMultiplier?: number; phobosOrdinaryRearmDelay?: OrdinaryRearmDelay };
    public ambientDamage!: number;
    public anim!: string[];
    public areaFire!: boolean;
    /** Ares per-shot authored cost. Omission retains the existing un-authored weapon path. */
    public ammoCost?: number;
    public burst!: number;
    public cellRangefinding!: boolean;
    public damage!: number;
    /** Nullable authored ordinary shot opt-out; do not replace raw Damage. */
    public aresApplyDamage?: boolean;
    /** Kept separate: this bounded ordinary route never applies to fire particles. */
    public useFireParticles!: boolean;
    public decloakToFire!: boolean;
    public fireOnce!: boolean;
    public isAlternateColor!: boolean;
    public isElectricBolt!: boolean;
    public isHouseColor!: boolean;
    public isLaser!: boolean;
    public isMagBeam!: boolean;
    public isRadBeam!: boolean;
    public isSonic!: boolean;
    public laserDuration!: number;
    public laserInnerColor?: AresRgb;
    public laserOuterColor?: AresRgb;
    public laserOuterSpread!: number;
    public laserThickness!: number;
    public limboLaunch!: boolean;
    public minimumRange!: number;
    public name!: string;
    public neverUse!: boolean;
    public omniFire!: boolean;
    public projectile!: string;
    /** Ares-restored maximum travel distance, in cells, for Ranged=yes projectiles. */
    public projectileRange!: number;
    public radLevel!: number;
    public range!: number;
    public report!: string[];
    public revealOnFire!: boolean;
    public rof!: number;
    public sabotageCursor!: boolean;
    public spawner!: boolean;
    public iniSpeed!: number;
    public speed!: number;
    public suicide!: boolean;
    public useSparkParticles!: boolean;
    public warhead!: string;
    /** Generic Ares Abductor/Chrono Prison behavior for this weapon. */
    public aresChronoPrison?: AresChronoPrisonWeaponRules;
    /** Ares beam, electric-bolt, and wave presentation settings. */
    public aresWeaponVisuals!: AresWeaponVisualRules;
    /** Ares weapon-local Ivan Bomb settings, resolved when a charge is planted. */
    public aresIvanBomb!: AresIvanBombRules;
    constructor(rules: any, combatDamage?: { berserkRofMultiplier?: number; openToppedDamageMultiplier?: number; phobosOrdinaryRearmDelay?: OrdinaryRearmDelay }) {
        this.rules = rules;
        this.combatDamage = combatDamage;
        this.parse();
    }
    /** Raw named target selection masks are held by the narrow ordinary
     * Phobos fallback slice, not silently interpreted as conventional. */
    hasAuthoredPhobosTargetSelection(): boolean {
        return [...this.rules.entries.keys()].some((key:string)=>{
            const normalized=key.toLowerCase();
            return normalized === "cantarget" || normalized === "cantargethouses" || normalized.startsWith("attacheffect.");
        });
    }
    private parse(): void {
        this.phobosOrdinaryRearmDelay=readOrdinaryRearmDelay(this.rules.get("ROF.RandomDelay"));
        this.phobosOrdinaryTargetMasks=readOrdinaryPhobosTargetMasks(this.rules);
        this.ambientDamage = this.rules.getNumber("AmbientDamage");
        this.anim = this.rules.getArray("Anim");
        this.areaFire = this.rules.getBool("AreaFire");
        if (this.rules.has("Ammo")) {
            const cost = this.rules.getNumber("Ammo", 1);
            this.ammoCost = Number.isSafeInteger(cost) ? Math.max(0, cost) : 1;
        }
        this.burst = this.rules.getNumber("Burst", 1);
        this.cellRangefinding = this.rules.getBool("CellRangefinding");
        this.damage = this.rules.getNumber("Damage");
        this.aresApplyDamage = parseAresApplyDamage(this.rules.getString("ApplyDamage"));
        this.useFireParticles = this.rules.getBool("UseFireParticles");
        this.decloakToFire = this.rules.getBool("DecloakToFire", true);
        this.fireOnce = this.rules.getBool("FireOnce");
        this.isAlternateColor = this.rules.getBool("IsAlternateColor");
        this.isElectricBolt = this.rules.getBool("IsElectricBolt");
        this.isHouseColor = this.rules.getBool("IsHouseColor");
        this.isLaser = this.rules.getBool("IsLaser");
        this.isMagBeam = this.rules.getBool("IsMagBeam");
        this.isRadBeam = this.rules.getBool("IsRadBeam");
        this.isSonic = this.rules.getBool("IsSonic");
        this.laserDuration = this.rules.getNumber("LaserDuration");
        this.laserInnerColor = parseAresRgb(this.rules.getString("LaserInnerColor"));
        this.laserOuterColor = parseAresRgb(this.rules.getString("LaserOuterColor"));
        this.laserOuterSpread = this.rules.getNumber("LaserOuterSpread");
        this.laserThickness = resolveAresLaserThickness(this.rules.getNumber("LaserThickness", -1));
        this.limboLaunch = this.rules.getBool("LimboLaunch");
        this.minimumRange = this.rules.getNumber("MinimumRange");
        this.name = this.rules.name;
        this.neverUse = this.rules.getBool("NeverUse");
        this.omniFire = this.rules.getBool("OmniFire");
        this.projectile = this.rules.getString("Projectile");
        this.projectileRange = Math.max(0, this.rules.getNumber("ProjectileRange", 390));
        this.radLevel = this.rules.getNumber("RadLevel");
        this.range = this.rules.getNumber("Range");
        if (this.range === -2) {
            this.range = Number.POSITIVE_INFINITY;
        }
        this.report = this.rules.getArray("Report");
        this.revealOnFire = this.rules.getBool("RevealOnFire", true);
        this.rof = this.rules.getNumber("ROF");
        this.sabotageCursor = this.rules.getBool("SabotageCursor");
        this.spawner = this.rules.getBool("Spawner");
        const speed = this.rules.getNumber("Speed");
        this.iniSpeed = speed;
        this.speed = ObjectRules.iniSpeedToLeptonsPerTick(speed, 100);
        this.suicide = this.rules.getBool("Suicide");
        this.useSparkParticles = this.rules.getBool("UseSparkParticles");
        this.warhead = this.rules.getString("Warhead");
        this.aresChronoPrison = parseAresChronoPrisonWeapon(this.rules);
        this.aresWeaponVisuals = parseAresWeaponVisualRules(this.rules, this.isMagBeam);
        this.aresIvanBomb = parseAresIvanBombRules(this.rules);
    }
}
