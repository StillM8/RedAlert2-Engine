/**
 * TEMPORARY (not for commit): compare the Antares 3.0p1 key list against the
 * keys the engine reads, and report the ones the engine does not read at all.
 *
 * The Antares key list is transcribed from the Antares source (Phobos-
 * developers/Antares, the Ext Body sources), which is the authoritative
 * list of the extension authored keys.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const ANARES_KEYS = [
    // BuildingType
    "Firestorm.Wall", "DockUnloadCell", "DockUnloadFacing", "SolidHeight", "SolidLevel",
    "Foundation", "Foundation.X", "Foundation.Y", "FoundationOutline.Length",
    "FoundationOutline.0", "SecretLab.PossibleBoons", "SecretLab.GenerateOnCapture",
    "UC.PassThrough", "UC.FatalRate", "UC.DamageMultiplier", "Bunker.Raidable",
    "IsTrench", "LightningRod.Modifier", "Rubble.Destroyed", "Rubble.Intact",
    "Rubble.Destroyed.Anim", "Rubble.Intact.Anim", "Rubble.Destroyed.Owner",
    "Rubble.Intact.Owner", "Rubble.Destroyed.Strength", "Rubble.Intact.Strength",
    "Rubble.Destroyed.Remove", "Rubble.Intact.Remove",
    "SpyEffect.Custom", "SpyEffect.RevealProduction", "SpyEffect.ResetSuperweapons",
    "SpyEffect.ResetRadar", "SpyEffect.RevealRadar", "SpyEffect.KeepRadar",
    "SpyEffect.UnitVeterancy", "SpyEffect.InfantryVeterancy", "SpyEffect.VehicleVeterancy",
    "SpyEffect.NavalVeterancy", "SpyEffect.AircraftVeterancy", "SpyEffect.BuildingVeterancy",
    "SpyEffect.PowerOutageDuration", "SpyEffect.SabotageDelay",
    "SpyEffect.StolenMoneyAmount", "SpyEffect.StolenMoneyPercentage",
    "SpyEffect.UndoReverseEngineer", "SpyEffect.SuperWeapon", "SpyEffect.SuperWeaponPermanent",
    "SpyEffect.StolenTechIndex", "CanBeOccupiedBy", "Returnable", "ReverseEngineersVictims",
    "CloningFacility", "Factory.ExplicitOnly", "GateDownSound", "GateUpSound", "IsPassable",
    "Academy.Types", "Academy.Ignore", "Academy.InfantryVeterancy", "Academy.AircraftVeterancy",
    "Academy.VehicleVeterancy", "Academy.BuildingVeterancy", "SuperWeapons", "LostEvaEvent",
    "Message.Capture", "Message.Lost", "Degrade.Amount", "Degrade.Percentage",
    "ImmuneToSaboteurs", "AIBuildCounts", "AIExtraCounts", "BuildupTime", "SellTime",
    "Fake", "MassSelectable", "ProduceCashDisplay", "UnitSell", "EngineerRepairable",
    "AIInnerBase", "AIBaseNormal", "SlamSound", "Cursor.Spy", "Tunnel",
    // TechnoType
    "Survivor.Pilots", "Survivor.%sPilotChance", "Survivor.%sPassengerChance",
    "Survivor.Side%u", "Prerequisite.Lists", "Prerequisite", "PrerequisiteOverride",
    "Prerequisite.List%u", "Prerequisite.Negative", "Prerequisite.RequiredTheaters",
    "SecretLab.RequiredHouses", "SecretLab.ForbiddenHouses", "IsDesolator",
    "IsDesolator.RadDependant", "IsCow", "HasSpotlight", "Spotlight.StartHeight",
    "Spotlight.Distance", "Spotlight.AttachedTo", "Spotlight.DisableRed",
    "Spotlight.DisableGreen", "Spotlight.DisableBlue", "Spotlight.DisableColor",
    "IsBomb", "Operator", "InitialPayload.Types", "InitialPayload.Nums", "CameoPalette",
    "Prerequisite.StolenTechs", "VeteranAbilities", "EliteAbilities", "ImmuneToEMP",
    "EMP.Modifier", "EMP.Sparkles", "EMP.Threshold", "ProtectedDriver",
    "ProtectedDriver.MinHealth", "CanDrive", "CanBeDriven", "AlternateTheaterArt",
    "Experience.PromotePassengers", "Experience.FromPassengers",
    "Experience.PassengerModifier", "Experience.MindControlSelfModifier",
    "Experience.MindControlVictimModifier", "Experience.SpawnOwnerModifier",
    "Experience.SpawnModifier", "Experience.FromAirstrike", "Experience.AirstrikeModifier",
    "Insignia.ShowEnemy", "VoiceIFVRepair", "VoiceAirstrikeAttack", "VoiceAirstrikeAbort",
    "VehicleThief.EnterSound", "VehicleThief.LeaveSound", "VehicleThief.KillPilots",
    "VehicleThief.BreakMindControl", "VehicleThief.Allowed", "VehicleThief.OneTime",
    "IronCurtain.Modifier", "ForceShield.Modifier", "Chronoshift.Allow",
    "Chronoshift.IsVehicle", "Chronoshift.Crushable", "PassengerTurret", "PoweredBy",
    "BuiltAt", "Cloneable", "ClonedAt", "ClonedAs", "Carryall.Allowed",
    "Carryall.SizeLimit", "ImmuneToAbduction", "FactoryOwners", "FactoryOwners.Forbidden",
    "FactoryOwners.HasAllPlans", "FactoryOwners.Permanent", "Gattling.Cycle",
    "Missile.Custom", "Missile", "Missile.EliteWarhead", "Missile.TakeOffAnim",
    "Missile.TrailerAnim", "Missile.TrailerSeparation", "Missile.EliteWeapon",
    "Crashable", "CrashSpin", "AirRate", "TiberiumProof", "TiberiumRemains",
    "TiberiumSpill", "TiberiumTransmogrify", "Refinery.UseStorage", "CloakSound",
    "DecloakSound", "Cloakable.Powered", "Cloakable.Deployed", "Cloakable.Allowed",
    "Cloakable.Stages", "SensorArray.Warn", "EVA.Lost", "GroupAs", "Crew.TechnicianChance",
    "Crew.EngineerChance", "Drain.Local", "Drain.Amount", "Smoke.Anim", "Smoke.ChanceRed",
    "Smoke.ChanceDead", "HunterSeeker.DetonateProximity", "HunterSeeker.DescendProximity",
    "HunterSeeker.AscentSpeed", "HunterSeeker.DescentSpeed", "HunterSeeker.EmergeSpeed",
    "HunterSeeker.Ignore", "CivilianEnemy", "DamageSparks", "DamageSmokeParticleSystems",
    "DamageSparksParticleSystems", "Berserk.ROFMultiplier", "ImmuneToBerserk",
    "DesignatorRange", "InhibitorRange", "Assaulter.Level", "OmniCrusher.Aggressive",
    "CrushDamage.%s", "CrushDamage.Warhead", "ReloadRate", "ReloadAmount",
    "EmptyReloadAmount", "NoAmmoAmount", "NoAmmoWeapon", "Saboteur",
    "CanPassiveAquire.Guard", "CanPassiveAquire.Cloak", "SelfHealing.Rate",
    "SelfHealing.%sAmount", "SelfHealing.%sMax", "SelfHealing.CombatDelay",
    "Passengers.Allowed", "Passengers.Disallowed", "Passengers.BySize",
    "NoManualUnload", "NoManualFire", "NoManualEnter", "NoSelfGuardArea",
    "EnemyUIName", "Bounty.%sValue", "Bounty", "Bounty.Display",
    "Promote.IncludePassengers", "Promote.VeteranSound", "Promote.EliteSound",
    "Promote.VeteranFlash", "Promote.EliteFlash", "EVA.VeteranPromoted",
    "EVA.ElitePromoted", "Promote.VeteranType", "Promote.EliteType",
    "Promote.VeteranExperience", "Promote.EliteExperience", "FactoryPlant.Multiplier",
    "DigInSound", "DigOutSound", "DigIn", "DigOut", "FallRate.Parachute",
    "FallRate.NoParachute", "FallRate.ParachuteMax", "FallRate.NoParachuteMax",
    "TurretROT", "Cursor.Deploy", "Cursor.NoDeploy", "Cursor.Enter", "Cursor.NoEnter",
    "Cursor.Move", "Cursor.NoMove", "BuildTime.Speed", "BuildTime.Cost",
    "BuildTime.LowPowerPenalty", "BuildTime.MinLowPower", "BuildTime.MaxLowPower",
    "BuildTime.MultipleFactory", "FakeOf", "DeployDir", "Convert.Deploy", "Convert.Water",
    "Convert.Land", "Convert.Script", "Harvester.LongScan", "Harvester.ShortScan",
    "Harvester.ScanCorrection", "Harvester.TooFarDistance", "Harvester.KickDelay",
    "Unsellable", "KeepAlive", "RadialIndicatorRadius", "GapRadiusInCells",
    "SuperGapRadiusInCells",
    // WarheadType
    "Versus.%s", "Sonar.Duration", "DisableWeapons.Duration",
    "Flash.Duration", "DamageAirThreshold", "BridgeAbsoluteDestroyer",
    "RelativeDamage", "RelativeDamage.Buildings", "RelativeDamage.Aircraft",
    "RelativeDamage.Infantry", "RelativeDamage.Vehicles", "RelativeDamage.Terrain",
    // WeaponType
    "AmbientDamage", "Beam.Color", "Beam.IsHouseColor", "Beam.Duration", "Beam.Amplitude",
    "Bolt.Color1", "Bolt.Color2", "Bolt.Color3", "Wave.IsLaser", "Wave.IsBigLaser",
    "Wave.Color", "Wave.IsHouseColor", "Wave.ReverseAgainstInfantry",
    "Wave.ReverseAgainstVehicles", "Wave.ReverseAgainstAircraft",
    "Wave.ReverseAgainstBuildings", "LaserThickness",
    // ProjectileType
    "Proximity", "Airburst", "AirburstWeapon", "Cluster", "AirburstSpread",
    "AroundTarget", "Splits", "RetargetAccuracy", "RetargetSelf", "AttachedSystem",
    "BallisticScatter.Min", "BallisticScatter.Max", "SubjectToTrenches",
    // HouseType
    "BountyEnablers", "BountyDisplay", "GlobalVeteranRatio",
    // Rules
    "InfantryGainSelfHeal", "UnitsGainSelfHeal", "RevealSpecialUnits",
    "RevealSpecialUnitsMultiplier", "InfantrySelfHealRate", "UnitsSelfHealRate",
    "AIVsHumanInfantrySelfHeal", "AIVsHumanUnitsSelfHeal", "AIVsHumanRocketSelfHeal",
    "AllowSelfHealRate", "CivilianVehicleEnemy", "CivilianVehicleAntiInfantry",
    "CivilianVehicleAntiTank", "CivilianVehicleAntiPlane", "CivilianVehicleArtillery",
    "CivilianVehicleProne", "CivilianVehicleHeavy", "CivilianVehicleVeryHeavy",
    "CivilianVehicleLight", "CivilianVehicleMedium", "CivilianVehicleInfantry",
    "AIAlwaysUsesShield", "AICanDisabletime", "AICanDigIn", "AIHoldGround",
    "AIPickupHacker", "AIVeech", "AIPreatyForWar", "AIAttackDelay", "AICanRepair",
    "AIBuildPower", "AICanBuildExtraPower", "AIBaseNormal", "AIFirstTimeInit",
    "AINoTibFactor", "AICanMakeWall", "CanWallCheat",
];

function walk(dir: string, out: string[] = []): string[] {
    for (const name of readdirSync(dir).sort()) {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) walk(full, out);
        else if (/\.(ts|tsx)$/.test(name) && !name.endsWith(".test.ts")) out.push(full);
    }
    return out;
}

// The engine's own source text, searched for the literal key. This is
// accurate for every spelling, including the ones built by a helper such as
// findEntry(section, "Cloakable.Powered").
const SOURCE_ROOT = join(import.meta.dir, "..", "redalert2", "src");
const sourceText = walk(SOURCE_ROOT)
    .map((file) => readFileSync(file, "utf8").toLowerCase())
    .join("\n");

const isRead = (key: string): boolean => {
    const lower = key.toLowerCase();
    if (sourceText.includes(lower)) return true;
    // A placeholder key like "Versus.%s" is covered when the engine mentions
    // the prefix with any tail.
    const dot = lower.indexOf(".");
    if (dot > 0) {
        const head = lower.slice(0, dot + 1);
        if (sourceText.includes(head)) return true;
    }
    return false;
};

const unread = ANARES_KEYS.filter((key) => !isRead(key));
console.log(`Antares authored keys checked : ${ANARES_KEYS.length}`);
console.log(`read by the engine             : ${ANARES_KEYS.length - unread.length}`);
console.log(`NOT read by the engine        : ${unread.length}\n`);
for (const key of unread) console.log(`  ${key}`);
