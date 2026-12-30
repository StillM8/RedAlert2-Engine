import { SideType } from "@/game/SideType";
import { IniSection } from "@/data/IniSection";
import { AresSideRegistry, type CountryId, type SideId, type SideDescriptor } from "@/extensions/ares/AresSides";
import {
    parseAresCountryFileRules,
    parseAresStartInMultiplayerRules,
    type AresCountryFileRules,
    type AresStartInMultiplayerRules,
} from "@/extensions/ares/AresSideExtensions";
const tooltipMap = new Map<string, string>([
    ["Americans", "STT:PlayerSideAmerica"],
    ["Alliance", "STT:PlayerSideKorea"],
    ["French", "STT:PlayerSideFrance"],
    ["Germans", "STT:PlayerSideGermany"],
    ["British", "STT:PlayerSideBritain"],
    ["Africans", "STT:PlayerSideLibya"],
    ["Arabs", "STT:PlayerSideIraq"],
    ["Confederation", "STT:PlayerSideCuba"],
    ["Russians", "STT:PlayerSideRussia"],
]);
export class CountryRules {
    /** Stable content-defined identity; never use the lobby array index here. */
    public readonly id: CountryId;
    public name!: string;
    public uiName!: string;
    public uiTooltip?: string;
    public side!: SideType;
    public sideId!: SideId;
    public sideDefinition!: SideDescriptor;
    /** Compatibility adapter for legacy simulation/UI consumers. */
    public legacySideFallback = false;
    public presentationId?: string;
    public flag?: string;
    public loadScreenTextName?: string;
    public loadScreenTextSpecialName?: string;
    public loadScreenTextBrief?: string;
    public loadScreenTextColor?: string;
    public loadScreen?: string;
    public loadScreenPalette?: string;
    public loadingTheme?: string;
    /** Country-level Ares parachute default, falling back to the side. */
    public parachuteAnim?: string;
    public listIndex = 100;
    /** Authored [Countries] order, used as the deterministic fallback order. */
    public order = 0;
    /** Legacy/network country index retained as an adapter, not the identity. */
    public networkIndex = -1;
    public randomSelectionWeight = 1;
    /** Explicit Ares AI-only random selection weight; absent means the human weight. */
    public aiRandomSelectionWeight?: number;
    /** Ares country-level override for whether neutral-owned units can be reclaimed. */
    public canBeDriven = false;
    /** Ares country-level gate for whether destroying this country's objects awards bounty. */
    public givesBounty = true;
    /** Default degradation policy for the country’s ordinary combatant houses. */
    public aresDegrades = true;
    /** Explicit Ares country powerplant list. Resolve only against the
     * registered BuildingTypes in the built-in AI planner. */
    public aresAiPowerPlants: readonly string[] = Object.freeze([]);
    public multiplay: boolean;
    private multiplayPassive: boolean;
    private veteranAircraft: string[];
    private veteranInfantry: string[];
    private veteranUnits: string[];
    /** Ares `VeteranBuildings`: the buildings this country starts veteran. */
    private veteranBuildings: string[];
    /** Antares `File.Observer*` / `File.Taunt`: the country's own files. */
    public aresFiles?: AresCountryFileRules;
    /** Antares `StartInMultiplayer.*`: this country's starting units. */
    public aresStartInMultiplayer?: AresStartInMultiplayerRules;
    constructor(id: string) {
        this.id = id;
    }
    readIni(
        ini: any,
        sideRegistry: AresSideRegistry = AresSideRegistry.fromIni({ getSection: () => undefined }),
        metadata?: { order?: number; networkIndex?: number },
    ): CountryRules {
        this.name = ini.name || this.id;
        this.uiName = ini.getString("UIName");
        this.uiTooltip = ini.getString("MenuText.Status") || ini.getString("UITooltip") || tooltipMap.get(this.name);
        const sideStr = ini.getString("Side");
        if (!sideStr) {
            throw new Error(`Missing Side for country "${this.name}"`);
        }
        const sideDescriptor = sideRegistry.resolve(sideStr);
        if (!sideDescriptor) {
            throw new Error(`Unknown side "${sideStr}" for country "${this.name}"`);
        }
        this.sideId = sideDescriptor.id;
        this.sideDefinition = { ...sideDescriptor };
        const legacySide = sideRegistry.resolveLegacySide(sideDescriptor.id);
        this.legacySideFallback = legacySide === undefined;
        this.side = legacySide ?? SideType.Civilian;
        this.presentationId = ini.getString("Presentation") || sideDescriptor.presentationId;
        this.flag = ini.getString("File.Flag") || ini.getString("Flag") || undefined;
        this.loadScreenTextName = ini.getString("LoadScreenText.Name") || undefined;
        this.loadScreenTextSpecialName = ini.getString("LoadScreenText.SpecialName") || undefined;
        this.loadScreenTextBrief = ini.getString("LoadScreenText.Brief") || undefined;
        this.loadScreenTextColor = ini.getString("LoadScreenText.Color") || undefined;
        this.loadScreen = ini.getString("File.LoadScreen") || ini.getString("LoadingScreen") || ini.getString("LoadScreen") || undefined;
        this.loadScreenPalette = ini.getString("File.LoadScreenPAL") || ini.getString("LoadingScreenPalette") || ini.getString("LoadScreenPalette") || undefined;
        this.loadingTheme = ini.getString("LoadingTheme") || undefined;
        this.parachuteAnim = ini.getString("Parachute.Anim") || sideDescriptor.parachuteAnim || undefined;
        this.multiplay = ini.getBool("Multiplay");
        this.listIndex = ini.getNumber("ListIndex", 100);
        this.order = metadata?.order ?? this.order;
        this.networkIndex = metadata?.networkIndex ?? this.networkIndex;
        this.randomSelectionWeight = ini.getNumber("RandomSelectionWeight", 1);
        // Ares AIRandomSelectionWeight is optional. Admit the ordinary
        // effective scalar nonnegative integer only. Do not change the
        // historical human parser or invoke new raw accessors on adapters.
        const aiWeight = ini instanceof IniSection && !ini.has("$Inherits")
            ? ini.get("AIRandomSelectionWeight") : undefined;
        this.aiRandomSelectionWeight = typeof aiWeight === "string" &&
            /^\d+$/.test(aiWeight.trim()) && Number.isSafeInteger(Number(aiWeight)) &&
            Number(aiWeight) <= 0x7fffffff ? Number(aiWeight) : undefined;
        this.multiplayPassive = ini.getBool("MultiplayPassive");
        this.aresDegrades = ini.getBool("Degrades", !this.multiplayPassive);
        // Ares defaults this to the country's passive-neutral status. An
        // explicit override is needed by Mental Omega's Neutral/Special
        // country definitions.
        this.canBeDriven = ini.has("CanBeDriven")
            ? ini.getBool("CanBeDriven")
            : this.multiplayPassive;
        this.givesBounty = ini.has("GivesBounty") ? ini.getBool("GivesBounty") : true;
        this.aresAiPowerPlants = Object.freeze([...new Set<string>((ini.getArray("AI.PowerPlants") ?? [])
            .map((name: string) => name.trim().toLocaleUpperCase("en-US"))
            .filter((name: string) => name && name !== "NONE" && name !== "<NONE>"))]);
        this.veteranAircraft = ini.getArray("VeteranAircraft");
        this.veteranInfantry = ini.getArray("VeteranInfantry");
        this.veteranUnits = ini.getArray("VeteranUnits");
        this.veteranBuildings = ini.getArray("VeteranBuildings");
        this.aresFiles = parseAresCountryFileRules(ini as any);
        this.aresStartInMultiplayer = parseAresStartInMultiplayerRules(ini as any);
        return this;
    }
    get isMultiplayerPassive(): boolean {
        return this.multiplayPassive;
    }
}
