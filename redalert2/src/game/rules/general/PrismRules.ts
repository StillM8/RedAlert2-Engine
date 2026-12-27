export class PrismRules {
    public type: string = '';
    public supportHeight: number = 0;
    public supportMax: number = 0;
    public supportModifier: number = 1;
    public supportDelay: number = 0;
    // Extended build 169 independently defaults both rank-specific delays to 45.
    public npatchSupportDelayVeteran: number = 45;
    public npatchSupportDelayElite: number = 45;
    public supportDuration: number = 0;
    readIni(ini: any): PrismRules {
        this.type = ini.getString("PrismType");
        this.supportHeight = ini.getNumber("PrismSupportHeight");
        this.supportMax = ini.getNumber("PrismSupportMax");
        this.supportModifier = ini.getNumber("PrismSupportModifier", 1);
        this.supportDelay = ini.getNumber("PrismSupportDelay");
        this.npatchSupportDelayVeteran = ini.getNumber("PrismSupportDelayVeteran", 45);
        this.npatchSupportDelayElite = ini.getNumber("PrismSupportDelayElite", 45);
        this.supportDuration = ini.getNumber("PrismSupportDuration");
        return this;
    }
}
