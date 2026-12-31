import { readNpatchLightningStormSounds } from '@/extensions/npatch/LightningStormSounds';
import { int32, type PhobosEdition } from '@/extensions/phobos/MissionVariables';
import { SuperWeaponType } from '../type/SuperWeaponType';
import { parseAresSuperWeaponDefinition, parseSuperWeaponType, type AresSuperWeaponDefinition } from '@/extensions/ares/AresSuperWeapons';
import { ARES_DEFAULT_CAMEO_PALETTE, normalizeAresCameoPalette } from '@/extensions/ares/AresPcxCameos';
export class SuperWeaponRules {
    public index: number;
    public cameoPriority = 0;
    /** Sidebar presentation only; 1 is the stock arsenal tab. */
    public sidebarTabIndex = 1;
    public disableableFromShell: boolean;
    public isPowered: boolean;
    public name: string;
    public preClick: boolean;
    public preDependent?: SuperWeaponType;
    public postClick: boolean;
    public range: number;
    public rechargeTime: number;
    public showTimer: boolean;
    /** Selected Phobos HUD ordering only; zero retains ordinary priority. */
    public phobosShowTimerPriority = 0;
    public sidebarImage: string;
    public sidebarPalette: string = ARES_DEFAULT_CAMEO_PALETTE;
    public type?: SuperWeaponType;
    /** Raw Type= value; custom Ares handlers must not be coerced to vanilla. */
    public typeId?: string;
    public ares?: AresSuperWeaponDefinition;
    /** Legacy strike presentation, separate from Ares eligibility. */
    public npatchLightningSounds?: readonly string[];
    public uiName: string;
    public weaponType?: string;
    public nukePayload?: string;
    public nukePayloadConfigured: boolean = false;
    public nukeSiloLaunch?: boolean;
    constructor(index: number) {
        this.index = index;
    }
    readIni(ini: any, general?: any, combatDamage?: any, phobosEdition: PhobosEdition = "none"): this {
        this.disableableFromShell = ini.getBool("DisableableFromShell");
        this.isPowered = ini.getBool("IsPowered", true);
        this.name = ini.name;
        this.cameoPriority = Math.trunc(ini.getNumber('CameoPriority', 0));
        const rawTab = phobosEdition === "0.4.0.2" ? ini.getString("TabIndex").trim() : "";
        const tab = /^[+-]?\d+$/.test(rawTab) ? Number(rawTab) : NaN;
        this.sidebarTabIndex = tab >= 0 && tab <= 3 ? tab : 1;
        this.preClick = ini.getBool("PreClick");
        const preDependentId = ini.getString("PreDependent") || undefined;
        this.preDependent = parseSuperWeaponType(preDependentId);
        this.postClick = ini.getBool("PostClick");
        this.range = ini.getNumber("Range");
        this.rechargeTime = ini.getNumber("RechargeTime", 5);
        this.showTimer = ini.getBool("ShowTimer");
        this.phobosShowTimerPriority = phobosEdition === "0.4.0.2"
            ? int32(ini.getString("ShowTimer.Priority")) ?? 0 : 0;
        this.sidebarImage = ini.getString("SidebarImage").toLowerCase();
        this.sidebarPalette = normalizeAresCameoPalette(ini.getString("SidebarPalette"));
        this.typeId = ini.getString("Type") || undefined;
        this.type = parseSuperWeaponType(this.typeId);
        this.ares = parseAresSuperWeaponDefinition(ini);
        this.npatchLightningSounds = this.type === SuperWeaponType.LightningStorm
            ? readNpatchLightningStormSounds(ini) : undefined;
        const type = this.typeId?.toLocaleLowerCase("en-US");
        if (this.ares && type === "psychicdominator") {
            if (!this.ares.swRange?.length) this.ares.swRange = [general?.dominatorCaptureRange ?? 1];
            this.ares.swDamage ??= general?.dominatorDamage ?? 1000;
            this.ares.swWarhead ??= general?.dominatorWarhead || "DominatorWH";
            this.ares.dominatorFirstAnim ??= general?.dominatorFirstAnim || "PDFXCLD";
            this.ares.dominatorSecondAnim ??= general?.dominatorSecondAnim || "PDFXLOC";
            this.ares.dominatorFireAtPercentage ??= general?.dominatorFireAtPercentage ?? 20;
            this.ares.dominatorControlAnim ??= combatDamage?.permaControlledAnimationType || undefined;
        }
        if (this.ares && type === "forceshield") {
            if (!this.ares.swRange?.length) this.ares.swRange = [general?.forceShieldRadius ?? 4];
            this.ares.swAnimation ??= general?.forceShieldInvokeAnim || "FORCSHLD";
            this.ares.protectDuration ??= general?.forceShieldDuration ?? 500;
            this.ares.protectPowerOutage ??= general?.forceShieldBlackoutDuration ?? 1000;
            this.ares.protectPlayFadeSoundTime ??= general?.forceShieldPlayFadeSoundTime ?? 0;
        }
        this.uiName = ini.getString("UIName");
        this.weaponType = ini.getString("WeaponType") || undefined;
        if (this.type === SuperWeaponType.MultiMissile) {
            this.nukePayloadConfigured = this.ares?.nukePayload !== undefined;
            this.nukePayload = this.ares?.nukePayload ?? "NukePayload";
            this.nukeSiloLaunch = this.ares?.nukeSiloLaunch ?? true;
            if (this.ares) {
                this.ares.nukePayload = this.nukePayload;
                this.ares.nukeSiloLaunch = this.nukeSiloLaunch;
            }
        }
        return this;
    }
}
