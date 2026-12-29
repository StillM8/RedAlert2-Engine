export class VeteranRules {
    /** NPatch Extended #169: share of a mind-controlled subject's kill. */
    public mindControllerGainExperienceRatio: number = 0;
    public veteranRatio: number = 3;
    private veteranCombat: number = 1;
    private veteranSpeed: number = 1;
    private veteranSight: number = 1;
    private veteranArmor: number = 1;
    private veteranROF: number = 1;
    private veteranCap: number = 2;
    /** Antares academy bonuses are capped by this value. */
    public getVeteranCap(): number {
        return this.veteranCap;
    }
    public initialVeteran: boolean = false;
    readIni(ini: any): VeteranRules {
        const ratio = ini.getNumber("MindControllerGainExperienceRatio", 0);
        this.mindControllerGainExperienceRatio = Number.isFinite(ratio) ? Math.max(0, ratio) : 0;
        this.veteranRatio = ini.getNumber("VeteranRatio", 3);
        this.veteranCombat = ini.getNumber("VeteranCombat", 1);
        this.veteranSpeed = ini.getNumber("VeteranSpeed", 1);
        this.veteranSight = Math.max(1, ini.getNumber("VeteranSight", 1));
        this.veteranArmor = ini.getNumber("VeteranArmor", 1);
        this.veteranROF = ini.getNumber("VeteranROF", 1);
        this.veteranCap = ini.getNumber("VeteranCap", 2);
        this.initialVeteran = ini.getBool("InitialVeteran");
        return this;
    }
}
