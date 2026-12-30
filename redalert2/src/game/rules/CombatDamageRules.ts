import {readOrdinaryRearmDelay,type OrdinaryRearmDelay} from "@/extensions/phobos/OrdinaryRearmDelay";
import {readOrganicProtectionEffect,type OrganicProtectionEffect} from "@/extensions/phobos/OrganicProtectionRules";
export class CombatDamageRules {
    public phobosOrdinaryRearmDelay: OrdinaryRearmDelay;
    private ballisticScatter: number = 0;
    private bridgeStrength: number = 0;
    private c4Delay: number = 0;
    /** Retail C4 warhead; the default warhead for Ares crush damage. */
    public c4Warhead: string = '';
    /** Ares Firestorm contact warhead; defaults to the retail C4 warhead. */
    public firestormWarhead: string = '';
    private deathWeapon: string = '';
    private dMislEliteWarhead: string = '';
    private dMislWarhead: string = '';
    private flameDamage: string = '';
    /** Ares fallback warhead for [Animation] damage. */
    public flameDamage2: string = '';
    private ironCurtainDuration: number = 0;
    public phobosIronCurtainEffectOnOrganics:OrganicProtectionEffect="kill";
    public phobosForceShieldEffectOnOrganics:OrganicProtectionEffect="kill";
    public phobosIronCurtainKillOrganicsWarhead:string="";
    public phobosForceShieldKillOrganicsWarhead:string="";
    /** Retail temporary mind-control marker (distinct from Dominator). */
    public controlledAnimationType: string = '';
    public permaControlledAnimationType: string = '';
    public ivanDamage: number = 0;
    public ivanIconFlickerRate: number = 0;
    public ivanTimedDelay: number = 0;
    public ivanWarhead: string = '';
    /** Retail global gates used when a planted bomb has no weapon override. */
    public canDetonateTimeBomb: boolean = true;
    public canDetonateDeathBomb: boolean = true;
    /**
     * Antares `[CombatDamage] BerserkROFMultiplier`: the rate-of-fire
     * multiplier a berserk unit uses when its type does not author
     * `Berserk.ROFMultiplier`. Antares defaults this to 0.5.
     */
    public berserkRofMultiplier: number = 0.5;
    public openToppedRangeBonus: number = 1;
    public openToppedDamageMultiplier: number = 1;
    private splashList: string[] = [];
    private v3EliteWarhead: string = '';
    private v3Warhead: string = '';
    readIni(ini: any): CombatDamageRules {
        this.phobosOrdinaryRearmDelay=readOrdinaryRearmDelay(ini.get("ROF.RandomDelay"));
        this.ballisticScatter = ini.getNumber("BallisticScatter");
        this.bridgeStrength = ini.getNumber("BridgeStrength");
        this.c4Delay = ini.getNumber("C4Delay");
        this.c4Warhead = ini.getString("C4Warhead");
        this.firestormWarhead = ini.getString("FirestormWarhead") || this.c4Warhead;
        this.deathWeapon = ini.getString("DeathWeapon");
        this.dMislEliteWarhead = ini.getString("DMislEliteWarhead");
        this.dMislWarhead = ini.getString("DMislWarhead");
        this.flameDamage = ini.getString("FlameDamage");
        this.flameDamage2 = ini.getString("FlameDamage2");
        this.ironCurtainDuration = ini.getNumber("IronCurtainDuration");
        this.phobosIronCurtainEffectOnOrganics=readOrganicProtectionEffect(ini.getString("IronCurtain.EffectOnOrganics"))??"kill";
        this.phobosForceShieldEffectOnOrganics=readOrganicProtectionEffect(ini.getString("ForceShield.EffectOnOrganics"))??"kill";
        this.phobosIronCurtainKillOrganicsWarhead=ini.getString("IronCurtain.KillOrganicsWarhead")?.trim()??"";
        this.phobosForceShieldKillOrganicsWarhead=ini.getString("ForceShield.KillOrganicsWarhead")?.trim()??"";
        this.controlledAnimationType = ini.getString("ControlledAnimationType");
        this.permaControlledAnimationType = ini.getString("PermaControlledAnimationType");
        this.ivanDamage = ini.getNumber("IvanDamage");
        this.ivanIconFlickerRate = ini.getNumber("IvanIconFlickerRate");
        this.ivanTimedDelay = ini.getNumber("IvanTimedDelay");
        this.ivanWarhead = ini.getString("IvanWarhead");
        this.canDetonateTimeBomb = ini.getBool("CanDetonateTimeBomb", true);
        this.canDetonateDeathBomb = ini.getBool("CanDetonateDeathBomb", true);
        // Antares `[CombatDamage] BerserkROFMultiplier`; the global fallback
        // for the per-type `Berserk.ROFMultiplier`.
        this.berserkRofMultiplier = ini.getNumber("BerserkROFMultiplier", 0.5);
        // Retail rulesmd.ini keeps OpenToppedRangeBonus in [CombatDamage], not [General]
        this.openToppedRangeBonus = ini.getNumber("OpenToppedRangeBonus", 1);
        const openToppedDamage = ini.getNumber("OpenToppedDamageMultiplier", 1);
        this.openToppedDamageMultiplier = Number.isFinite(openToppedDamage) && openToppedDamage >= 0
            ? openToppedDamage : 1;
        this.splashList = ini.getArray("SplashList");
        this.v3EliteWarhead = ini.getString("V3EliteWarhead");
        this.v3Warhead = ini.getString("V3Warhead");
        return this;
    }
}
