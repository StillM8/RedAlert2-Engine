import { isPhobosVariableEvent } from "@/extensions/phobos/MissionVariables";
import { PhobosIntegerCondition } from "./condition/PhobosIntegerCondition";
import { TriggerEventType } from "@/data/map/trigger/TriggerEventType";
import { ObjectType } from "@/engine/type/ObjectType";
import { AmbientLightCondition } from "@/game/trigger/condition/AmbientLightCondition";
import { AnyEventCondition } from "@/game/trigger/condition/AnyEventCondition";
import { AttackedByAnyCondition } from "@/game/trigger/condition/AttackedByAnyCondition";
import { AttackedByHouseCondition } from "@/game/trigger/condition/AttackedByHouseCondition";
import { BuildingExistsCondition } from "@/game/trigger/condition/BuildingExistsCondition";
import { BuildObjectTypeCondition } from "@/game/trigger/condition/BuildObjectTypeCondition";
import { ComesNearWaypointCondition } from "@/game/trigger/condition/ComesNearWaypointCondition";
import { CreditsBelowCondition } from "@/game/trigger/condition/CreditsBelowCondition";
import { CreditsExceedCondition } from "@/game/trigger/condition/CreditsExceedCondition";
import { CrossHorizLineCondition } from "@/game/trigger/condition/CrossHorizLineCondition";
import { CrossVertLineCondition } from "@/game/trigger/condition/CrossVertLineCondition";
import { DestroyedAllBuildingsCondition } from "@/game/trigger/condition/DestroyedAllBuildingsCondition";
import { DestroyedAllCondition } from "@/game/trigger/condition/DestroyedAllCondition";
import { DestroyedAllUnitsCondition } from "@/game/trigger/condition/DestroyedAllUnitsCondition";
import { DestroyedAllUnitsLandCondition } from "@/game/trigger/condition/DestroyedAllUnitsLandCondition";
import { DestroyedAllUnitsNavalCondition } from "@/game/trigger/condition/DestroyedAllUnitsNavalCondition";
import { DiscoveredByPlayerCondition } from "@/game/trigger/condition/DiscoveredByPlayerCondition";
import { DestroyedBridgeCondition } from "@/game/trigger/condition/DestroyedBridgeCondition";
import { DestroyedBuildingsCondition } from "@/game/trigger/condition/DestroyedBuildingsCondition";
import { DestroyedByAnyCondition } from "@/game/trigger/condition/DestroyedByAnyCondition";
import { DestroyedOrCapturedOrInfiltratedCondition } from "@/game/trigger/condition/DestroyedOrCapturedOrInfiltratedCondition";
import { DestroyedUnitsCondition } from "@/game/trigger/condition/DestroyedUnitsCondition";
import { ElapsedScenarioTimeCondition } from "@/game/trigger/condition/ElapsedScenarioTimeCondition";
import { EnteredOrOverflownByCondition } from "@/game/trigger/condition/EnteredOrOverflownByCondition";
import { ZoneEntryByCondition } from "@/game/trigger/condition/ZoneEntryByCondition";
import { ElapsedTimeCondition } from "@/game/trigger/condition/ElapsedTimeCondition";
import { EnteredByCondition } from "@/game/trigger/condition/EnteredByCondition";
import { GlobalVariableCondition } from "@/game/trigger/condition/GlobalVariableCondition";
import { HouseDiscoveredCondition } from "@/game/trigger/condition/HouseDiscoveredCondition";
import { HealthBelowAnyCondition } from "@/game/trigger/condition/HealthBelowAnyCondition";
import { HealthBelowCombatCondition } from "@/game/trigger/condition/HealthBelowCombatCondition";
import { LocalVariableCondition } from "@/game/trigger/condition/LocalVariableCondition";
import { LowPowerCondition } from "@/game/trigger/condition/LowPowerCondition";
import { NoEventCondition } from "@/game/trigger/condition/NoEventCondition";
import { NoFactoriesLeftCondition } from "@/game/trigger/condition/NoFactoriesLeftCondition";
import { ObjectLostCondition } from "@/game/trigger/condition/ObjectLostCondition";
import { ObjectSelectedCondition } from "@/game/trigger/condition/ObjectSelectedCondition";
import { PickupCrateAnyCondition } from "@/game/trigger/condition/PickupCrateAnyCondition";
import { PowerFullCondition } from "@/game/trigger/condition/PowerFullCondition";
import { PickupCrateCondition } from "@/game/trigger/condition/PickupCrateCondition";
import { RandomDelayCondition } from "@/game/trigger/condition/RandomDelayCondition";
import { SpiedByCondition } from "@/game/trigger/condition/SpiedByCondition";
import { SpyEnteringAsHouseCondition } from "@/game/trigger/condition/SpyEnteringAsHouseCondition";
import { SpyEnteringAsInfantryCondition } from "@/game/trigger/condition/SpyEnteringAsInfantryCondition";
import { TechTypeDoesNotExistCondition } from "@/game/trigger/condition/TechTypeDoesNotExistCondition";
import { TechTypeExistsCondition } from "@/game/trigger/condition/TechTypeExistsCondition";
import { ReverseEngineeredCondition } from "@/game/trigger/condition/ReverseEngineeredCondition";
import { ReverseEngineersAnythingCondition } from "@/game/trigger/condition/ReverseEngineersAnythingCondition";
import { ReverseEngineersTypeCondition } from "@/game/trigger/condition/ReverseEngineersTypeCondition";
import { PhobosCellEntryCondition } from "@/game/trigger/condition/PhobosCellEntryCondition";
import { ShieldBrokenCondition } from "@/game/trigger/condition/ShieldBrokenCondition";
import { SpecifiedHouseOwnsCondition } from "@/game/trigger/condition/SpecifiedHouseOwnsCondition";
import { HouseOwnsTechnoTypeCondition } from "@/game/trigger/condition/HouseOwnsTechnoTypeCondition";
import { HouseDoesNotOwnTechnoTypeCondition } from "@/game/trigger/condition/HouseDoesNotOwnTechnoTypeCondition";
import { TechnoTypeDoesNotExistMoreThanCondition } from "@/game/trigger/condition/TechnoTypeDoesNotExistMoreThanCondition";
import { AttackedOrDestroyedByAnyCondition } from "@/game/trigger/condition/AttackedOrDestroyedByAnyCondition";
import { AttackedOrDestroyedByHouseCondition } from "@/game/trigger/condition/AttackedOrDestroyedByHouseCondition";
import { DestroyedByHouseCondition } from "@/game/trigger/condition/DestroyedByHouseCondition";
import { AllKeepAlivesDestroyedCondition } from "@/game/trigger/condition/AllKeepAlivesDestroyedCondition";
import { AllKeepAliveBuildingsDestroyedCondition } from "@/game/trigger/condition/AllKeepAliveBuildingsDestroyedCondition";
import { EmpStateChangeCondition } from "@/game/trigger/condition/EmpStateChangeCondition";
import { DriverKilledCondition } from "@/game/trigger/condition/DriverKilledCondition";
import { VehicleTakenCondition } from "@/game/trigger/condition/VehicleTakenCondition";
import { TimerExpiredCondition } from "@/game/trigger/condition/TimerExpiredCondition";
import { SuperWeaponCondition } from "@/game/trigger/condition/SuperWeaponCondition";
import { AbductionCondition } from "@/game/trigger/condition/AbductionCondition";
import { EnemyInSpotlightCondition } from "@/game/trigger/condition/EnemyInSpotlightCondition";
export class TriggerConditionFactory {
    create(e: any, t: any) {
        if (isPhobosVariableEvent(e.type)) return new PhobosIntegerCondition(e,t);
        switch (e.type) {
            case TriggerEventType.NoEvent:
                return new NoEventCondition(e, t);
            case TriggerEventType.EnteredBy:
                return new EnteredByCondition(e, t);
            case TriggerEventType.SpiedBy:
                return new SpiedByCondition(e, t);
            case TriggerEventType.DiscoveredByPlayer:
                return new DiscoveredByPlayerCondition(e, t);
            case TriggerEventType.HouseDiscovered:
                return new HouseDiscoveredCondition(e, t);
            case TriggerEventType.AttackedByAny:
                return new AttackedByAnyCondition(e, t);
            case TriggerEventType.DestroyedByAny:
                return new DestroyedByAnyCondition(e, t);
            case TriggerEventType.AnyEvent:
                return new AnyEventCondition(e, t);
            case TriggerEventType.DestroyedAllUnits:
                return new DestroyedAllUnitsCondition(e, t);
            case TriggerEventType.DestroyedAllBuildings:
                return new DestroyedAllBuildingsCondition(e, t);
            case TriggerEventType.DestroyedAll:
                return new DestroyedAllCondition(e, t);
            case TriggerEventType.CreditsExceed:
                return new CreditsExceedCondition(e, t);
            case TriggerEventType.ElapsedTime:
                return new ElapsedTimeCondition(e, t);
            case TriggerEventType.MissionTimerExpired:
                return new TimerExpiredCondition(e, t);
            case TriggerEventType.DestroyedBuildings:
                return new DestroyedBuildingsCondition(e, t);
            case TriggerEventType.DestroyedUnits:
                return new DestroyedUnitsCondition(e, t);
            case TriggerEventType.NoFactoriesLeft:
                return new NoFactoriesLeftCondition(e, t);
            case TriggerEventType.BuildBuilding:
                return new BuildObjectTypeCondition(e, t, ObjectType.Building);
            case TriggerEventType.BuildUnit:
                return new BuildObjectTypeCondition(e, t, ObjectType.Vehicle);
            case TriggerEventType.BuildInfantry:
                return new BuildObjectTypeCondition(e, t, ObjectType.Infantry);
            case TriggerEventType.BuildAircraft:
                return new BuildObjectTypeCondition(e, t, ObjectType.Aircraft);
            case TriggerEventType.ZoneEntryBy:
                return new ZoneEntryByCondition(e, t);
            case TriggerEventType.CrossesHorizontalLine:
                return new CrossHorizLineCondition(e, t);
            case TriggerEventType.CrossesVerticalLine:
                return new CrossVertLineCondition(e, t);
            case TriggerEventType.GlobalIsSet:
                return new GlobalVariableCondition(e, t, true);
            case TriggerEventType.GlobalIsCleared:
                return new GlobalVariableCondition(e, t, false);
            case TriggerEventType.DestroyedByAnythingExceptInfiltration:
                return new ObjectLostCondition(e, t);
            case TriggerEventType.LowPower:
                return new LowPowerCondition(e, t);
            case TriggerEventType.DestroyedBridge:
                return new DestroyedBridgeCondition(e, t);
            case TriggerEventType.BuildingExists:
                return new BuildingExistsCondition(e, t);
            case TriggerEventType.ObjectSelected:
                return new ObjectSelectedCondition(e, t);
            case TriggerEventType.ComesNearWaypoint:
                return new ComesNearWaypointCondition(e, t);
            case TriggerEventType.EnemyInSpotlight:
            case TriggerEventType.EnemyInSpotlightNow:
                return new EnemyInSpotlightCondition(e, t);
            case TriggerEventType.LocalIsSet:
                return new LocalVariableCondition(e, t, true);
            case TriggerEventType.LocalIsCleared:
                return new LocalVariableCondition(e, t, false);
            case TriggerEventType.FirstDamagedCombat:
                return new HealthBelowCombatCondition(e, t, 100);
            case TriggerEventType.HalfHealthCombat:
                return new HealthBelowCombatCondition(e, t, 50);
            case TriggerEventType.QuarterHealthCombat:
                return new HealthBelowCombatCondition(e, t, 25);
            case TriggerEventType.FirstDamagedAny:
                return new HealthBelowAnyCondition(e, t, 100);
            case TriggerEventType.HalfHealthAny:
                return new HealthBelowAnyCondition(e, t, 50);
            case TriggerEventType.QuarterHealthAny:
                return new HealthBelowAnyCondition(e, t, 25);
            case TriggerEventType.AttackedByHouse:
                return new AttackedByHouseCondition(e, t);
            case TriggerEventType.AmbientLightBelow:
                return new AmbientLightCondition(e, t, "below");
            case TriggerEventType.AmbientLightAbove:
                return new AmbientLightCondition(e, t, "above");
            case TriggerEventType.ElapsedScenarioTime:
                return new ElapsedScenarioTimeCondition(e, t);
            case TriggerEventType.DestroyedByAnything:
                return new DestroyedOrCapturedOrInfiltratedCondition(e, t);
            case TriggerEventType.PickupCrate:
                return new PickupCrateCondition(e, t);
            case TriggerEventType.PickupCrateAny:
                return new PickupCrateAnyCondition(e, t);
            case TriggerEventType.RandomDelay:
                return new RandomDelayCondition(e, t);
            case TriggerEventType.CreditsBelow:
                return new CreditsBelowCondition(e, t);
            case TriggerEventType.SpyEnteringAsHouse:
                return new SpyEnteringAsHouseCondition(e, t);
            case TriggerEventType.SpyEnteringAsInfantry:
                return new SpyEnteringAsInfantryCondition(e, t);
            case TriggerEventType.DestroyedAllUnitsNaval:
                return new DestroyedAllUnitsNavalCondition(e, t);
            case TriggerEventType.DestroyedAllUnitsLand:
                return new DestroyedAllUnitsLandCondition(e, t);
            case TriggerEventType.BuildingNotExists:
                return new BuildingExistsCondition(e, t, true);
            case TriggerEventType.PowerFull:
                return new PowerFullCondition(e, t);
            case TriggerEventType.EnteredOrOverflownBy:
                return new EnteredOrOverflownByCondition(e, t);
            case TriggerEventType.TechTypeExists:
                return new TechTypeExistsCondition(e, t);
            case TriggerEventType.TechTypeDoesNotExist:
                return new TechTypeDoesNotExistCondition(e, t);
            case TriggerEventType.UnderEMP:
            case TriggerEventType.UnderEMPByHouse:
            case TriggerEventType.RemovedEMP:
            case TriggerEventType.RemovedEMPByHouse:
                return new EmpStateChangeCondition(e, t);
            case TriggerEventType.DriverKilled:
            case TriggerEventType.DriverKilledByHouse:
                return new DriverKilledCondition(e, t);
            case TriggerEventType.VehicleTaken:
            case TriggerEventType.VehicleTakenByHouse:
                return new VehicleTakenCondition(e, t);
            case TriggerEventType.Abducted:
            case TriggerEventType.AbductedByHouse:
            case TriggerEventType.AbductsSomething:
            case TriggerEventType.AbductsSomethingOfHouse:
                return new AbductionCondition(e, t);
            case TriggerEventType.SuperWeaponActivated:
            case TriggerEventType.SuperWeaponDeactivated:
            case TriggerEventType.SuperWeaponActivatedNearWaypoint:
                return new SuperWeaponCondition(e, t);
            case TriggerEventType.ReverseEngineered:
                return new ReverseEngineeredCondition(e, t);
            case TriggerEventType.ReverseEngineersAnything:
                return new ReverseEngineersAnythingCondition(e, t);
            case TriggerEventType.ReverseEngineersType:
                return new ReverseEngineersTypeCondition(e, t);
            case TriggerEventType.PhobosCellHasTechnoType:
            case TriggerEventType.PhobosCellHasTechnoFromList:
                return new PhobosCellEntryCondition(e,t);
            case TriggerEventType.PhobosShieldBroken:
                return new ShieldBrokenCondition(e,t);
            case TriggerEventType.PhobosHouseOwnsTechno:
            case TriggerEventType.PhobosHouseLacksTechno:
                return new SpecifiedHouseOwnsCondition(e, t);
            case TriggerEventType.HouseOwnsTechnoType:
                return new HouseOwnsTechnoTypeCondition(e, t);
            case TriggerEventType.HouseDoesNotOwnTechnoType:
                return new HouseDoesNotOwnTechnoTypeCondition(e, t);
            case TriggerEventType.AttackedOrDestroyedByAny:
                return new AttackedOrDestroyedByAnyCondition(e, t);
            case TriggerEventType.AttackedOrDestroyedByHouse:
                return new AttackedOrDestroyedByHouseCondition(e, t);
            case TriggerEventType.DestroyedByHouse:
                return new DestroyedByHouseCondition(e, t);
            case TriggerEventType.TechnoTypeDoesNotExistMoreThan:
                return new TechnoTypeDoesNotExistMoreThanCondition(e, t);
            case TriggerEventType.AllKeepAlivesDestroyed:
                return new AllKeepAlivesDestroyedCondition(e, t);
            case TriggerEventType.AllKeepAliveBuildingsDestroyed:
                return new AllKeepAliveBuildingsDestroyedCondition(e, t);
            default:
                throw new Error(`Unhandled trigger event type "${TriggerEventType[e.type]}"`);
        }
    }
}
