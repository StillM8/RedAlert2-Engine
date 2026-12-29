export const DEFAULT_RANDOM_CRATE_MONEY = 900;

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
        return this;
    }
}
