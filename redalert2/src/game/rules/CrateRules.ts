export const DEFAULT_RANDOM_CRATE_MONEY = 900;
export const DEFAULT_PHOBOS_FREE_MCV_CREDITS_THRESHOLD = 1500;

export class CrateRules {
    private crateMaximum: number = 0;
    private crateMinimum: number = 0;
    private crateRadius: number = 0;
    private crateRegen: number = 0;
    private unitCrateType?: string;
    private healCrateSound: string = '';
    public crateImg: string = '';
    public waterCrateImg: string = '';
    public randomCrateMoney: number = DEFAULT_RANDOM_CRATE_MONEY;
    private freeMCV: boolean = false;
    public phobosFreeMCV = true;
    public phobosFreeMCVCreditsThreshold = DEFAULT_PHOBOS_FREE_MCV_CREDITS_THRESHOLD;
    readIni(ini: any): CrateRules {
        this.crateMaximum = ini.getNumber("CrateMaximum");
        this.crateMinimum = ini.getNumber("CrateMinimum");
        this.crateRadius = ini.getNumber("CrateRadius");
        this.crateRegen = ini.getNumber("CrateRegen");
        const randomCrateMoney = ini.getNumber("RandomCrateMoney", DEFAULT_RANDOM_CRATE_MONEY);
        // Ares documents a nonnegative integer bonus range. Keep malformed
        // ranges safe, rather than presenting an inverted/overflowing draw.
        this.randomCrateMoney = Number.isSafeInteger(randomCrateMoney) &&
            randomCrateMoney >= 0 && randomCrateMoney <= 0x7fffffff
            ? randomCrateMoney : DEFAULT_RANDOM_CRATE_MONEY;
        const unitCrateType = ini.getString("UnitCrateType");
        this.unitCrateType = unitCrateType.toLowerCase() !== "none" ? unitCrateType : undefined;
        this.healCrateSound = ini.getString("HealCrateSound");
        this.crateImg = ini.getString("CrateImg");
        this.waterCrateImg = ini.getString("WaterCrateImg");
        this.freeMCV = ini.getBool("FreeMCV");
        this.phobosFreeMCV = ini.getBool("FreeMCV", true);
        // Native Phobos reads a signed integer. Reject non-integers and
        // overflow instead of accepting decimal/percentage coercion.
        const authored = ini.getString("FreeMCV.CreditsThreshold").trim();
        const threshold = /^[+-]?\d+$/.test(authored) ? Number(authored) : NaN;
        this.phobosFreeMCVCreditsThreshold = Number.isInteger(threshold) &&
            threshold >= -0x80000000 && threshold <= 0x7fffffff
            ? threshold : DEFAULT_PHOBOS_FREE_MCV_CREDITS_THRESHOLD;
        return this;
    }
}
