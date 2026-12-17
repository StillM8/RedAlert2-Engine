import { InfDeathType } from '../gameobject/infantry/InfDeathType';
import { ArmorRegistry, parseAresWarheadVerses, type ArmorVersusBehavior } from '@/extensions/ares/AresArmor';
import { parseAresAttachEffectDefinition, type AresAttachEffectDefinition } from '@/extensions/ares/AresAttachEffect';
import {
    parseAresWarheadExtensionRules,
    type AresWarheadExtensionRules,
} from '@/extensions/ares/AresWarheadExtensions';
export class WarheadRules {
    private rules: any;
    private verses: Map<number, number>;
    public armorVersusBehavior: Map<number, ArmorVersusBehavior>;
    /** Optional Ares AttachEffect delivered by this Warhead on hit. */
    public aresAttachEffect?: AresAttachEffectDefinition;
    public affectsAllies!: boolean;
    public affectsEnemies!: boolean;
    /** Ares AffectsOwner defaults to AffectsAllies; explicit true overrides. */
    public affectsOwner!: boolean;
    /** Ares AllowZeroDamage lets zero-damage hits reach affected objects. */
    public allowZeroDamage!: boolean;
    /** Ares Malicious suppresses the ore-miner EVA attack warning. */
    public malicious!: boolean;
    /** Ares PreventScatter stops scattering on warhead hits. */
    public preventScatter!: boolean;
    /** Ares warhead effect gates. */
    public effectsRequireDamage!: boolean;
    public effectsRequireVerses!: boolean;
    public airstrike!: boolean;
    public psychedelic!: boolean;
    public animList!: string[];
    public bombDisarm!: boolean;
    public bullets!: boolean;
    public causesDelayKill!: boolean;
    public cellSpread!: number;
    public conventional!: boolean;
    public culling!: boolean;
    public delayKillAtMax!: number;
    public delayKillFrames!: number;
    public electricAssault!: boolean;
    public emEffect!: boolean;
    /** Ares EMP frame counter contribution. */
    public empDuration!: number;
    /** Ares EMP counter cap; -1 is the legacy set-unless-longer mode. */
    public empCap!: number;
    public ironCurtainDuration!: number;
    public ironCurtainCap!: number;
    public isLocomotor!: boolean;
    public infDeath!: InfDeathType;
    public infDeathAnim?: string;
    public ivanBomb!: boolean;
    public makesDisguise!: boolean;
    public mindControl!: boolean;
    public mindControlPermanent!: boolean;
    public temporalWarpAway?: string;
    public rippleRadius!: number;
    public deployedDamage!: number;
    public preImpactAnim?: string;
    public nukeMaker!: boolean;
    public paralyzes!: number;
    public parasite!: boolean;
    public percentAtMax!: number;
    public proneDamage!: number;
    public psychicDamage!: boolean;
    public radiation!: boolean;
    public rocker!: boolean;
    public sonic!: boolean;
    public temporal!: boolean;
    /** Ares KillDriver: replace vehicle damage with driver removal/neutralization. */
    public killDriver!: boolean;
    /**
     * Ares `RelativeDamage`: the damage is a percentage of the victim's
     * strength rather than a fixed amount.
     */
    public relativeDamage!: number;
    /**
     * Ares `Flash.Duration`: how many frames the victim flashes white for,
     * so the player sees that the hit landed. A zero value uses the retail
     * seven frames.
     */
    public flashDuration!: number;
    /**
     * Ares `DamageAirThreshold`: the height above the ground at which the
     * detonation starts reaching the units in the air.
     */
    public damageAirThreshold!: number;
    /**
     * Ares `NukeFlash.Duration`: how long the nuclear flash lasts, in
     * frames. A zero value uses the retail thirty.
     */
    public nukeFlashDuration!: number;
    /** `RelativeDamage.Buildings`: the same, for buildings. */
    public relativeDamageBuildings!: number;
    /** `RelativeDamage.Aircraft`: the same, for aircraft. */
    public relativeDamageAircraft!: number;
    /** `RelativeDamage.Infantry`: the same, for infantry. */
    public relativeDamageInfantry!: number;
    /** `RelativeDamage.Vehicles`: the same, for vehicles. */
    public relativeDamageVehicles!: number;
    /** `RelativeDamage.Terrain`: the same, for terrain. */
    public relativeDamageTerrain!: number;
    /**
     * Ares `Sonar.Duration`: how long the target is revealed by the sonar,
     * in seconds. A negative value reveals it for good.
     */
    public sonarDuration!: number;
    /**
     * Ares `DisableWeapons.Duration`: how long the target cannot fire, in
     * seconds. A negative value stops it for good.
     */
    public disableWeaponsDuration!: number;
    /** Antares extension; fraction of maximum health at which the driver may die. */
    public killDriverBelowPercent!: number;
    /** Antares extension; chance in the normalized 0..1 range. */
    public killDriverChance!: number;
    /** Antares extension; OwnerHouseKind selector. */
    public killDriverOwner!: string;
    /** Antares extension; parsed for diagnostics until veterancy reset is integrated. */
    public killDriverRemoveVeterancy!: boolean;
    public wallAbsoluteDestroyer!: boolean;
    public wall!: boolean;
    public wood!: boolean;
    /**
     * Antares 3.0p1 `[Warhead]` extension payload. Undefined for a vanilla
     * warhead, so vanilla content keeps exactly the behaviour it has today.
     */
    public aresExtension?: AresWarheadExtensionRules;
    constructor(rules: any, armorRegistry: ArmorRegistry = new ArmorRegistry()) {
        this.rules = rules;
        this.verses = new Map();
        this.armorVersusBehavior = new Map();
        this.parse();
        const parsed = parseAresWarheadVerses(rules, armorRegistry);
        this.verses = parsed.verses;
        this.armorVersusBehavior = parsed.behavior;
        const hasAresAttachEffectFields = [...rules.entries.keys()].some((key: string) =>
            key.trim().toLocaleLowerCase("en-US").startsWith("attacheffect."));
        this.aresAttachEffect = hasAresAttachEffectFields
            ? parseAresAttachEffectDefinition(rules)
            : undefined;
        this.aresExtension = parseAresWarheadExtensionRules(rules);
    }
    get name(): string {
        return this.rules.name;
    }
    private parse(): void {
        this.affectsAllies = this.rules.getBool("AffectsAllies", true);
        this.affectsEnemies = this.rules.getBool("AffectsEnemies", true);
        this.affectsOwner = this.rules.getBool("AffectsOwner", this.affectsAllies);
        this.allowZeroDamage = this.rules.getBool("AllowZeroDamage", false);
        this.malicious = this.rules.getBool("Malicious", true);
        this.preventScatter = this.rules.getBool("PreventScatter", false);
        this.effectsRequireDamage = this.rules.getBool("EffectsRequireDamage", false);
        this.effectsRequireVerses = this.rules.getBool("EffectsRequireVerses", true);
        this.airstrike = this.rules.getBool("Airstrike");
        this.psychedelic = this.rules.getBool("Psychedelic");
        this.animList = this.rules.getArray("AnimList");
        this.bombDisarm = this.rules.getBool("BombDisarm");
        this.bullets = this.rules.getBool("Bullets");
        this.causesDelayKill = this.rules.getBool("CausesDelayKill");
        this.cellSpread = this.rules.getNumber("CellSpread");
        this.conventional = this.rules.getBool("Conventional");
        this.culling = this.rules.getBool("Culling");
        this.delayKillAtMax = this.rules.getNumber("DelayKillAtMax");
        this.delayKillFrames = this.rules.getNumber("DelayKillFrames");
        this.electricAssault = this.rules.getBool("ElectricAssault");
        this.emEffect = this.rules.getBool("EMEffect");
        this.empDuration = Math.trunc(this.rules.getNumber("EMP.Duration"));
        this.empCap = Math.trunc(this.rules.getNumber("EMP.Cap", -1));
        this.ironCurtainDuration = Math.trunc(this.rules.getNumber("IronCurtain.Duration"));
        this.ironCurtainCap = Math.trunc(this.rules.getNumber("IronCurtain.Cap", -1));
        this.isLocomotor = this.rules.getBool("IsLocomotor");
        this.infDeath = this.rules.getEnumNumeric("InfDeath", InfDeathType, InfDeathType.None);
        const infDeathAnim = (this.rules.getString("InfDeathAnim") ?? "").trim();
        this.infDeathAnim = infDeathAnim && !/^(?:none|<none>)$/i.test(infDeathAnim)
            ? infDeathAnim
            : undefined;
        this.ivanBomb = this.rules.getBool("IvanBomb");
        this.makesDisguise = this.rules.getBool("MakesDisguise");
        this.mindControl = this.rules.getBool("MindControl");
        this.mindControlPermanent = this.mindControl && this.rules.getBool("MindControl.Permanent");
        const temporalWarpAway = (this.rules.getString("Temporal.WarpAway") ?? "").trim();
        this.temporalWarpAway = temporalWarpAway && !/^(?:none|<none>)$/i.test(temporalWarpAway)
            ? temporalWarpAway
            : undefined;
        this.rippleRadius = Math.trunc(this.rules.getNumber("Ripple.Radius"));
        this.deployedDamage = this.rules.has("Deployed.Damage")
            ? this.rules.getFixed("Deployed.Damage", 1)
            : this.rules.getFixed("Damage.Deployed", 1);
        const preImpactAnim = (this.rules.getString("PreImpactAnim") ?? "").trim();
        this.preImpactAnim = preImpactAnim && !/^(?:none|<none>)$/i.test(preImpactAnim)
            ? preImpactAnim
            : !this.rules.has("PreImpactAnim") && this.name.toLocaleLowerCase("en-US") === "nuke"
                ? "NUKEBALL"
                : undefined;
        this.nukeMaker = this.rules.getBool("NukeMaker");
        this.paralyzes = this.rules.getNumber("Paralyzes");
        this.parasite = this.rules.getBool("Parasite");
        this.percentAtMax = this.rules.getNumber("PercentAtMax", 1);
        this.proneDamage = this.rules.getFixed("ProneDamage", 1);
        this.psychicDamage = this.rules.getBool("PsychicDamage");
        this.radiation = this.rules.getBool("Radiation");
        this.rocker = this.rules.getBool("Rocker");
        this.sonic = this.rules.getBool("Sonic");
        this.temporal = this.rules.getBool("Temporal");
        this.killDriver = this.rules.getBool("KillDriver");
        this.relativeDamage = this.rules.getNumber("RelativeDamage", 0);
        this.flashDuration = this.rules.getNumber("Flash.Duration", 0);
        this.damageAirThreshold = this.rules.getNumber("DamageAirThreshold", 0);
        this.nukeFlashDuration = this.rules.getNumber("NukeFlash.Duration", 0);
        this.relativeDamageBuildings = this.rules.getNumber("RelativeDamage.Buildings", 0);
        this.relativeDamageAircraft = this.rules.getNumber("RelativeDamage.Aircraft", 0);
        this.relativeDamageInfantry = this.rules.getNumber("RelativeDamage.Infantry", 0);
        this.relativeDamageVehicles = this.rules.getNumber("RelativeDamage.Vehicles", 0);
        this.relativeDamageTerrain = this.rules.getNumber("RelativeDamage.Terrain", 0);
        this.sonarDuration = this.rules.getNumber("Sonar.Duration", 0);
        this.disableWeaponsDuration = this.rules.getNumber("DisableWeapons.Duration", 0);
        this.killDriverBelowPercent = this.rules.getNumber("KillDriver.KillBelowPercent", 1);
        this.killDriverChance = this.rules.getNumber("KillDriver.Chance", 1);
        this.killDriverOwner = this.rules.getString("KillDriver.Owner", "special");
        this.killDriverRemoveVeterancy = this.rules.getBool("KillDriver.RemoveVeterancy");
        // Ares names the key `BridgeAbsoluteDestroyer`; the engine's own
        // name is `WallAbsoluteDestroyer`. A warhead that names either
        // destroys the walls it hits outright.
        this.wallAbsoluteDestroyer = this.rules.getBool("WallAbsoluteDestroyer") ||
            this.rules.getBool("BridgeAbsoluteDestroyer");
        this.wall = this.rules.getBool("Wall");
        this.wood = this.rules.getBool("Wood");
    }
}
