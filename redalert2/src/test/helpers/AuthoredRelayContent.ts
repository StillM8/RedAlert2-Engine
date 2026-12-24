import { IniFile } from "@/data/IniFile";
import { mpAllowedColors } from "@/game/rules/mpAllowedColors";
import { uint8ArrayToBase64String } from "@/util/string";

// All content is authored for this test. The one terrain-image descriptor is flat
// snow; the real map, occupancy, pathfinding, orders and simulation own every move.
// Rules always look up the bridge placeholder at overlay index 100.
const overlayTypes = Array.from({ length: 101 }, (_, i) => `${i}=TileOverlay${i}`).join("\n");
const emptyRuleSections = [
    "AudioVisual", "Radiation", "AI", "CrateRules", "ElevationModel", "AircraftTypes",
    "TerrainTypes", "SmudgeTypes", "Animations", "VoxelAnims", "Tiberiums", "SuperWeaponTypes", "Powerups",
].map(name => `[${name}]`).join("\n");
export const rules = new IniFile(`[General]
EngineerCaptureLevel=50%
EngineerDamage=25%
EngineerAlwaysCaptureTech=no
BaseUnit=VAN
RadarEventDurations=15,15,15,15,15,15,15
RadarEventVisibilityDurations=10,10,10,10,10,10,10
RadarEventSuppressionDistances=3,3,3,3,3,3,3
PrerequisitePower=DEPOT
PrerequisiteFactory=DEPOT
PrerequisiteBarracks=DEPOT
PrerequisiteRadar=DEPOT
PrerequisiteTech=DEPOT
PrerequisiteProc=DEPOT
[Civilian]
Side=Civilian
MultiplayPassive=yes
[Indigo]
Side=GDI
Multiplay=yes
[Ochre]
Side=Nod
Multiplay=yes
[Sides]
GDI=Indigo
Nod=Ochre
Civilian=Civilian
[Countries]
0=Indigo
1=Ochre
2=Civilian
[Colors]
${mpAllowedColors.map((name, i) => `${name}=${20 * i},220,200`).join("\n")}
[BuildingTypes]
0=DEPOT
[DEPOT]
Strength=200
Armor=steel
Capturable=yes
Owner=Indigo,Ochre
Sight=4
[InfantryTypes]
0=MECHANIC
[MECHANIC]
Strength=50
Speed=6
Sight=4
Engineer=yes
Owner=Indigo,Ochre
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
[VehicleTypes]
0=VAN
[VAN]
Strength=40
Speed=6
Owner=Indigo,Ochre
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[CombatDamage]
C4Warhead=DAMAGE
[Warheads]
0=DAMAGE
[DAMAGE]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
[MultiplayerDialogSettings]
MinMoney=0
MaxMoney=9999
MinUnitCount=0
MaxUnitCount=1
TechLevel=10
[OverlayTypes]
${overlayTypes}
[Clear]
Foot=100%
Buildable=yes
${emptyRuleSections}
`);
export const art = new IniFile("[DEPOT]\nFoundation=1x1\n[VAN]\nVoxel=yes\n[MECHANIC]\n");
// No overlays: 32 Format5 packets, each an 8192-byte Format80 fill followed by end-of-stream.
export function solidOverlayPack(value: number) {
    const packet = [5, 0, 0, 32, 0xfe, 0, 32, value, 0x80];
    return uint8ArrayToBase64String(Array.from({ length: 32 }, () => packet).flat());
}
