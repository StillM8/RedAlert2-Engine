import {PHOBOS_ACTION_TOGGLE_MCV_REDEPLOY} from "@/extensions/phobos/CampaignRedeployState";
import {PhobosCampaignRedeployExecutor} from "./executor/PhobosCampaignRedeployExecutor";
import { isPhobosVariableAction } from "@/extensions/phobos/MissionVariables";
import { PhobosIntegerExecutor } from "./executor/PhobosIntegerExecutor";
import { TriggerActionType } from "@/data/map/trigger/TriggerActionType";
import { AresFirestormExecutor } from "@/game/trigger/executor/AresFirestormExecutor";
import { AddSuperWeaponExecutor } from "@/game/trigger/executor/AddSuperWeaponExecutor";
import { AiTriggersExecutor } from "@/game/trigger/executor/AiTriggersExecutor";
import { AllianceExecutor } from "@/game/trigger/executor/AllianceExecutor";
import { AllToHuntExecutor } from "@/game/trigger/executor/AllToHuntExecutor";
import { ApplyDamageExecutor } from "@/game/trigger/executor/ApplyDamageExecutor";
import { ChangeHouseAllExecutor } from "@/game/trigger/executor/ChangeHouseAllExecutor";
import { ChangeHouseExecutor } from "@/game/trigger/executor/ChangeHouseExecutor";
import { CenterCameraExecutor } from "@/game/trigger/executor/CenterCameraExecutor";
import { CreateBuildingAtExecutor } from "@/game/trigger/executor/CreateBuildingAtExecutor";
import { CheerExecutor } from "@/game/trigger/executor/CheerExecutor";
import { CreateCrateExecutor } from "@/game/trigger/executor/CreateCrateExecutor";
import { CreateRadarEventExecutor } from "@/game/trigger/executor/CreateRadarEventExecutor";
import { DestroyAllExecutor } from "@/game/trigger/executor/DestroyAllExecutor";
import { DestroyObjectExecutor } from "@/game/trigger/executor/DestroyObjectExecutor";
import { DestroyTagExecutor } from "@/game/trigger/executor/DestroyTagExecutor";
import { DestroyTriggerExecutor } from "@/game/trigger/executor/DestroyTriggerExecutor";
import { DetonateWarheadExecutor } from "@/game/trigger/executor/DetonateWarheadExecutor";
import { DropZoneFlareExecutor } from "@/game/trigger/executor/DropZoneFlareExecutor";
import { EvictOccupiersExecutor } from "@/game/trigger/executor/EvictOccupiersExecutor";
import { FireSaleExecutor } from "@/game/trigger/executor/FireSaleExecutor";
import { ForceEndExecutor } from "@/game/trigger/executor/ForceEndExecutor";
import { FlashCameoExecutor } from "@/game/trigger/executor/FlashCameoExecutor";
import { ForceTriggerExecutor } from "@/game/trigger/executor/ForceTriggerExecutor";
import { GlobalVariableExecutor } from "@/game/trigger/executor/GlobalVariableExecutor";
import { IronCurtainExecutor } from "@/game/trigger/executor/IronCurtainExecutor";
import { LightningStrikeExecutor } from "@/game/trigger/executor/LightningStrikeExecutor";
import { InputLockExecutor } from "@/game/trigger/executor/InputLockExecutor";
import { LocalVariableExecutor } from "@/game/trigger/executor/LocalVariableExecutor";
import { NoActionExecutor } from "@/game/trigger/executor/NoActionExecutor";
import { NukeStrikeExecutor } from "@/game/trigger/executor/NukeStrikeExecutor";
import { PlayAnimAtExecutor } from "@/game/trigger/executor/PlayAnimAtExecutor";
import { PlaySoundFxAtExecutor } from "@/game/trigger/executor/PlaySoundFxAtExecutor";
import { PlaySoundFxExecutor } from "@/game/trigger/executor/PlaySoundFxExecutor";
import { PlayMusicThemeExecutor } from "@/game/trigger/executor/PlayMusicThemeExecutor";
import { PlaySpeechExecutor } from "@/game/trigger/executor/PlaySpeechExecutor";
import { ProductionBeginsExecutor } from "@/game/trigger/executor/ProductionBeginsExecutor";
import { ReshroudMapExecutor } from "@/game/trigger/executor/ReshroudMapExecutor";
import { ReinforcementExecutor } from "@/game/trigger/executor/ReinforcementExecutor";
import { ResizePlayerViewExecutor } from "@/game/trigger/executor/ResizePlayerViewExecutor";
import { RevealAroundWaypointExecutor } from "@/game/trigger/executor/RevealAroundWaypointExecutor";
import { RevealMapExecutor } from "@/game/trigger/executor/RevealMapExecutor";
import { RevealWaypointZoneExecutor } from "@/game/trigger/executor/RevealWaypointZoneExecutor";
import { SellBuildingExecutor } from "@/game/trigger/executor/SellBuildingExecutor";
import { SetAmbientLightExecutor } from "@/game/trigger/executor/SetAmbientLightExecutor";
import { SetAmbientRateExecutor } from "@/game/trigger/executor/SetAmbientRateExecutor";
import { SetAmbientStepExecutor } from "@/game/trigger/executor/SetAmbientStepExecutor";
import { SetBaseCenterCellExecutor } from "@/game/trigger/executor/SetBaseCenterCellExecutor";
import { SetObjectTechLevelExecutor } from "@/game/trigger/executor/SetObjectTechLevelExecutor";
import { SetSidebarTabExecutor } from "@/game/trigger/executor/SetSidebarTabExecutor";
import { SetAresPreferredTargetingCellExecutor } from "@/game/trigger/executor/SetAresPreferredTargetingCellExecutor";
import { StopSoundFxAtExecutor } from "@/game/trigger/executor/StopSoundFxAtExecutor";
import {
    SuperweaponResetExecutor,
    SuperweaponSetRechargeTimeExecutor,
} from "@/game/trigger/executor/SuperweaponActionExecutors";
import { TeamActionExecutor } from "@/game/trigger/executor/TeamActionExecutor";
import { TextTriggerExecutor } from "@/game/trigger/executor/TextTriggerExecutor";
import { TimerExtendExecutor } from "@/game/trigger/executor/TimerExtendExecutor";
import { TimerSetExecutor } from "@/game/trigger/executor/TimerSetExecutor";
import { TimerShortenExecutor } from "@/game/trigger/executor/TimerShortenExecutor";
import { TimerStartExecutor } from "@/game/trigger/executor/TimerStartExecutor";
import { TimerStopExecutor } from "@/game/trigger/executor/TimerStopExecutor";
import { TimerTextExecutor } from "@/game/trigger/executor/TimerTextExecutor";
import { ToggleTriggerExecutor } from "@/game/trigger/executor/ToggleTriggerExecutor";
import { TurnOnOffBuildingExecutor } from "@/game/trigger/executor/TurnOnOffBuildingExecutor";
import { UnrevealAroundWaypointExecutor } from "@/game/trigger/executor/UnrevealAroundWaypointExecutor";
import { WinLoseExecutor } from "@/game/trigger/executor/WinLoseExecutor";
import {
    AuxiliaryPowerExecutor,
    KillDriversOfExecutor,
    SetEvaVoiceExecutor,
    SetGroupExecutor,
} from "@/game/trigger/executor/AresTriggerActionExecutors";
import { UnsupportedActionExecutor } from "@/game/trigger/executor/UnsupportedActionExecutor";
import {
    AutoBaseBuildingExecutor,
    CenterCameraAtWaypointExecutor,
    DestroyAllBuildingsExecutor,
    DestroyAllLandUnitsExecutor,
    FlashBuildingsOfTypeExecutor,
    FlashTeamExecutor,
    JumpCameraHomeExecutor,
    LightningStrikeAtExecutor,
    MeteorShowerExecutor,
    MindControlBaseExecutor,
    ParticleAnimExecutor,
    PlaySoundEffectRandomExecutor,
    ReinforcementByChronoExecutor,
    RetintExecutor,
    TalkBubbleExecutor,
    WakeupAllSleepersExecutor,
} from "@/game/trigger/executor/RetailYrTriggerActionExecutors";
import {
    AnnounceOutcomeExecutor,
    PlayIngameMovieExecutor,
    PlayMovieExecutor,
} from "@/game/trigger/executor/RetailTriggerPresentationExecutors";
import {
    AiTeamRatioExecutor,
    BlackoutRadarExecutor,
    ChangeLightBehaviorExecutor,
    ClearBaseCenterCellExecutor,
    ClearDefensiveTargetCellExecutor,
    ClearPreferredTargetCellExecutor,
    MapGrowthExecutor,
    PreferredTargetExecutor,
} from "@/game/trigger/executor/RetailTriggerHouseExecutors";
import {
    ClearAllSmudgesExecutor,
    DestroyAllNavalUnitsExecutor,
    GoBerzerkExecutor,
    PauseGameExecutor,
    RestoreMindControlledBaseExecutor,
    RestoreStartingBuildingsExecutor,
    RestoreStartingUnitsExecutor,
    StartChronoScreenEffectExecutor,
    TeleportAllExecutor,
    ToggleTrainCargoExecutor,
    WakeupGroupExecutor,
    WakeupHouseExecutor,
    WakeupSelfExecutor,
} from "@/game/trigger/executor/RetailTriggerObjectExecutors";
import {
    ChangeZoomLevelExecutor,
    ChemMissileStrikeExecutor,
    CreateVoxelAnimExecutor,
    GrowShroudExecutor,
    IonCannonStrikeExecutor,
    IonStormExecutor,
    LightFlashExecutor,
    ReduceTiberiumExecutor,
    RemoveParticleAnimExecutor,
    ZoomExecutor,
} from "@/game/trigger/executor/RetailTriggerMapExecutors";
import {
    SetSuperWeaponChargeExecutor,
    SuperweaponResetRechargeTimeExecutor,
} from "@/game/trigger/executor/RetailTriggerSuperWeaponExecutors";
export class TriggerExecutorFactory {
    create(e: any, t: any) {
        if(e.type===PHOBOS_ACTION_TOGGLE_MCV_REDEPLOY)return new PhobosCampaignRedeployExecutor(e,t);
        if (isPhobosVariableAction(e.type)) return new PhobosIntegerExecutor(e,t);
        switch (e.type) {
            case TriggerActionType.NoAction:
                return new NoActionExecutor(e, t);
            case TriggerActionType.Win:
                return new WinLoseExecutor(e, t, "won");
            case TriggerActionType.Lose:
                return new WinLoseExecutor(e, t, "lost");
            case TriggerActionType.ProductionBegins:
                return new ProductionBeginsExecutor(e, t);
            case TriggerActionType.CreateTeam:
                return new TeamActionExecutor(e, t, false);
            case TriggerActionType.DestroyTeam:
                return new TeamActionExecutor(e, t, true);
            case TriggerActionType.AllToHunt:
                return new AllToHuntExecutor(e, t);
            case TriggerActionType.Reinforcement:
                return new ReinforcementExecutor(e, t, false);
            case TriggerActionType.DropZoneFlare:
                return new DropZoneFlareExecutor(e, t);
            case TriggerActionType.SetAresOffensivePreferredCell:
                return new SetAresPreferredTargetingCellExecutor(e, t, "offensive");
            case TriggerActionType.SetAresDefensivePreferredCell:
                return new SetAresPreferredTargetingCellExecutor(e, t, "defensive");
            case TriggerActionType.FireSale:
                return new FireSaleExecutor(e, t);
            case TriggerActionType.TextTrigger:
                return new TextTriggerExecutor(e, t);
            case TriggerActionType.DestroyTrigger:
                return new DestroyTriggerExecutor(e, t);
            case TriggerActionType.AutocreateBegins:
                return new NoActionExecutor(e, t);
            case TriggerActionType.ChangeHouse:
                return new ChangeHouseExecutor(e, t);
            case TriggerActionType.AllowWin:
                return new NoActionExecutor(e, t);
            case TriggerActionType.RevealMap:
                return new RevealMapExecutor(e, t);
            case TriggerActionType.RevealAroundWaypoint:
                return new RevealAroundWaypointExecutor(e, t);
            case TriggerActionType.RevealWaypointZone:
                return new RevealWaypointZoneExecutor(e, t);
            case TriggerActionType.PlaySoundFx:
                return new PlaySoundFxExecutor(e, t);
            case TriggerActionType.PlayMusicTheme:
                return new PlayMusicThemeExecutor(e, t);
            case TriggerActionType.PlaySpeech:
                return new PlaySpeechExecutor(e, t);
            case TriggerActionType.ForceTrigger:
                return new ForceTriggerExecutor(e, t);
            case TriggerActionType.TimerStart:
                return new TimerStartExecutor(e, t);
            case TriggerActionType.TimerStop:
                return new TimerStopExecutor(e, t);
            case TriggerActionType.TimerExtend:
                return new TimerExtendExecutor(e, t);
            case TriggerActionType.TimerShorten:
                return new TimerShortenExecutor(e, t);
            case TriggerActionType.TimerSet:
                return new TimerSetExecutor(e, t);
            case TriggerActionType.GlobalSet:
                return new GlobalVariableExecutor(e, t, true);
            case TriggerActionType.GlobalClear:
                return new GlobalVariableExecutor(e, t, false);
            case TriggerActionType.DestroyObject:
                return new DestroyObjectExecutor(e, t);
            case TriggerActionType.AddOneTimeSuperWeapon:
                return new AddSuperWeaponExecutor(e, t, true);
            case TriggerActionType.AddRepeatingSuperWeapon:
                return new AddSuperWeaponExecutor(e, t, false);
            case TriggerActionType.AllChangeHouse:
                return new ChangeHouseAllExecutor(e, t);
            case TriggerActionType.MakeAlly:
                return new AllianceExecutor(e, t, true);
            case TriggerActionType.MakeEnemy:
                return new AllianceExecutor(e, t, false);
            case TriggerActionType.ResizePlayerView:
                return new ResizePlayerViewExecutor(e, t);
            case TriggerActionType.PlayAnimAt:
                return new PlayAnimAtExecutor(e, t);
            case TriggerActionType.DetonateWarhead:
                return new DetonateWarheadExecutor(e, t);
            case TriggerActionType.LockInput:
                return new InputLockExecutor(e, t, true);
            case TriggerActionType.UnlockInput:
                return new InputLockExecutor(e, t, false);
            case TriggerActionType.MoveCameraToWaypoint:
                return new CenterCameraExecutor(e, t);
            case TriggerActionType.ReshroudMap:
                return new ReshroudMapExecutor(e, t);
            case TriggerActionType.EnableTrigger:
                return new ToggleTriggerExecutor(e, t, true);
            case TriggerActionType.DisableTrigger:
                return new ToggleTriggerExecutor(e, t, false);
            case TriggerActionType.CreateRadarEvent:
                return new CreateRadarEventExecutor(e, t);
            case TriggerActionType.LocalSet:
                return new LocalVariableExecutor(e, t, true);
            case TriggerActionType.LocalClear:
                return new LocalVariableExecutor(e, t, false);
            case TriggerActionType.SellBuilding:
                return new SellBuildingExecutor(e, t);
            case TriggerActionType.TurnOffBuilding:
                return new TurnOnOffBuildingExecutor(e, t, false);
            case TriggerActionType.TurnOnBuilding:
                return new TurnOnOffBuildingExecutor(e, t, true);
            case TriggerActionType.ApplyOneHundredDamage:
                return new ApplyDamageExecutor(e, t, 100);
            case TriggerActionType.ForceEnd:
                return new ForceEndExecutor(e, t);
            case TriggerActionType.DestroyTag:
                return new DestroyTagExecutor(e, t);
            case TriggerActionType.SetAmbientStep:
                return new SetAmbientStepExecutor(e, t);
            case TriggerActionType.SetAmbientRate:
                return new SetAmbientRateExecutor(e, t);
            case TriggerActionType.SetAmbientLight:
                return new SetAmbientLightExecutor(e, t);
            case TriggerActionType.AITriggersBegin:
                return new AiTriggersExecutor(e, t, true);
            case TriggerActionType.AITriggersStop:
                return new AiTriggersExecutor(e, t, false);
            case TriggerActionType.ReinforcementAtWaypoint:
                return new ReinforcementExecutor(e, t, true);
            case TriggerActionType.NukeStrike:
                return new NukeStrikeExecutor(e, t);
            case TriggerActionType.PlaySoundFxAt:
                return new PlaySoundFxAtExecutor(e, t);
            case TriggerActionType.UnrevealAroundWaypoint:
                return new UnrevealAroundWaypointExecutor(e, t);
            case TriggerActionType.LightningStrikeAt:
                return new LightningStrikeAtExecutor(e, t);
            case TriggerActionType.LightningStormStrike:
                return new LightningStrikeExecutor(e, t);
            case TriggerActionType.TimerText:
                return new TimerTextExecutor(e, t);
            case TriggerActionType.SetObjectTechLevel:
                return new SetObjectTechLevelExecutor(e, t);
            case TriggerActionType.CreateCrate:
                return new CreateCrateExecutor(e, t);
            case TriggerActionType.IronCurtainAt:
                return new IronCurtainExecutor(e, t);
            case TriggerActionType.EvictOccupiers:
                return new EvictOccupiersExecutor(e, t);
            case TriggerActionType.Cheer:
                return new CheerExecutor(e, t);
            case TriggerActionType.SetSidebarTab:
                return new SetSidebarTabExecutor(e, t);
            case TriggerActionType.FlashCameo:
                return new FlashCameoExecutor(e, t);
            case TriggerActionType.StopSoundsAt:
                return new StopSoundFxAtExecutor(e, t);
            case TriggerActionType.DestroyAll:
                return new DestroyAllExecutor(e, t);
            case TriggerActionType.CreateBuildingAt:
                return new CreateBuildingAtExecutor(e, t);
            case TriggerActionType.SuperweaponSetRechargeTime:
                return new SuperweaponSetRechargeTimeExecutor(e, t);
            case TriggerActionType.SuperweaponReset:
                return new SuperweaponResetExecutor(e, t);
            case TriggerActionType.SetBaseCenterCell:
                return new SetBaseCenterCellExecutor(e, t);
            case TriggerActionType.ActivateFirestorm:
                return new AresFirestormExecutor(e, t, true);
            case TriggerActionType.DeactivateFirestorm:
                return new AresFirestormExecutor(e, t, false);
            case TriggerActionType.AuxiliaryPower:
                return new AuxiliaryPowerExecutor(e, t);
            case TriggerActionType.KillDriversOf:
                return new KillDriversOfExecutor(e, t);
            case TriggerActionType.SetEvaVoice:
                return new SetEvaVoiceExecutor(e, t);
            case TriggerActionType.SetGroup:
                return new SetGroupExecutor(e, t);
            case TriggerActionType.ParticleAnim:
                return new ParticleAnimExecutor(e, t);
            case TriggerActionType.PlaySoundEffectRandom:
                return new PlaySoundEffectRandomExecutor(e, t);
            case TriggerActionType.FlashTeam:
                return new FlashTeamExecutor(e, t);
            case TriggerActionType.TalkBubble:
                return new TalkBubbleExecutor(e, t);
            case TriggerActionType.ReinforcementByChrono:
                return new ReinforcementByChronoExecutor(e, t);
            case TriggerActionType.CenterCameraAtWaypoint:
                return new CenterCameraAtWaypointExecutor(e, t);
            case TriggerActionType.DestroyAllBuildings:
                return new DestroyAllBuildingsExecutor(e, t);
            case TriggerActionType.DestroyAllLandUnits:
                return new DestroyAllLandUnitsExecutor(e, t);
            case TriggerActionType.MindControlBase:
                return new MindControlBaseExecutor(e, t);
            case TriggerActionType.FlashBuildingsOfType:
                return new FlashBuildingsOfTypeExecutor(e, t);
            case TriggerActionType.RetintRed:
                return new RetintExecutor(e, t, "red");
            case TriggerActionType.RetintGreen:
                return new RetintExecutor(e, t, "green");
            case TriggerActionType.RetintBlue:
                return new RetintExecutor(e, t, "blue");
            case TriggerActionType.JumpCameraHome:
                return new JumpCameraHomeExecutor(e, t);
            case TriggerActionType.LightningStrikeAt:
                return new LightningStrikeAtExecutor(e, t);
            case TriggerActionType.WakeupAllSleepers:
                return new WakeupAllSleepersExecutor(e, t);
            case TriggerActionType.AutoBaseBuilding:
                return new AutoBaseBuildingExecutor(e, t);
            case TriggerActionType.MeteorShower:
                return new MeteorShowerExecutor(e, t);
            case TriggerActionType.PlayMovie:
                return new PlayMovieExecutor(e, t);
            case TriggerActionType.PlayIngameMovie:
                return new PlayIngameMovieExecutor(e, t, false);
            case TriggerActionType.PlayIngameMovieAndPause:
                return new PlayIngameMovieExecutor(e, t, true);
            case TriggerActionType.AnnounceWin:
                return new AnnounceOutcomeExecutor(e, t, true);
            case TriggerActionType.AnnounceLose:
                return new AnnounceOutcomeExecutor(e, t, false);
            case TriggerActionType.PreferredTarget:
                return new PreferredTargetExecutor(e, t);
            case TriggerActionType.RatioOfAITriggerTeams:
                return new AiTeamRatioExecutor(e, t, "aiTriggerTeams");
            case TriggerActionType.RatioOfTeamAircraft:
                return new AiTeamRatioExecutor(e, t, "aircraft");
            case TriggerActionType.RatioOfTeamInfantry:
                return new AiTeamRatioExecutor(e, t, "infantry");
            case TriggerActionType.RatioOfTeamUnits:
                return new AiTeamRatioExecutor(e, t, "units");
            case TriggerActionType.VeinGrowth:
                return new MapGrowthExecutor(e, t, "vein");
            case TriggerActionType.TiberiumGrowth:
                return new MapGrowthExecutor(e, t, "tiberium");
            case TriggerActionType.IceGrowth:
                return new MapGrowthExecutor(e, t, "ice");
            case TriggerActionType.ChangeLightBehavior:
                return new ChangeLightBehaviorExecutor(e, t);
            case TriggerActionType.ClearPreferredTargetCell:
                return new ClearPreferredTargetCellExecutor(e, t);
            case TriggerActionType.ClearDefensiveTargetCell:
                return new ClearDefensiveTargetCellExecutor(e, t);
            case TriggerActionType.ClearBaseCenterCell:
                return new ClearBaseCenterCellExecutor(e, t);
            case TriggerActionType.BlackoutRadar:
                return new BlackoutRadarExecutor(e, t);
            case TriggerActionType.WakeupSelf:
                return new WakeupSelfExecutor(e, t);
            case TriggerActionType.WakeupAllHarmless:
                return new WakeupHouseExecutor(e, t, true);
            case TriggerActionType.WakeupGroup:
                return new WakeupGroupExecutor(e, t);
            case TriggerActionType.GoBerzerk:
                return new GoBerzerkExecutor(e, t);
            case TriggerActionType.ToggleTrainCargo:
                return new ToggleTrainCargoExecutor(e, t);
            case TriggerActionType.ClearAllSmudges:
                return new ClearAllSmudgesExecutor(e, t);
            case TriggerActionType.DestroyAllNavalUnits:
                return new DestroyAllNavalUnitsExecutor(e, t);
            case TriggerActionType.RestoreMindControlledBase:
                return new RestoreMindControlledBaseExecutor(e, t);
            case TriggerActionType.RestoreStartingUnits:
                return new RestoreStartingUnitsExecutor(e, t);
            case TriggerActionType.RestoreStartingBuildings:
                return new RestoreStartingBuildingsExecutor(e, t);
            case TriggerActionType.TeleportAll:
                return new TeleportAllExecutor(e, t);
            case TriggerActionType.StartChronoScreenEffect:
                return new StartChronoScreenEffectExecutor(e, t);
            case TriggerActionType.PauseGame:
                return new PauseGameExecutor(e, t);
            case TriggerActionType.IonStormStart:
                return new IonStormExecutor(e, t, true);
            case TriggerActionType.IonStormStop:
                return new IonStormExecutor(e, t, false);
            case TriggerActionType.IonCannonStrike:
                return new IonCannonStrikeExecutor(e, t);
            case TriggerActionType.ChemMissileStrike:
                return new ChemMissileStrikeExecutor(e, t);
            case TriggerActionType.RemoveParticleAnim:
                return new RemoveParticleAnimExecutor(e, t);
            case TriggerActionType.CreateVoxelAnim:
                return new CreateVoxelAnimExecutor(e, t);
            case TriggerActionType.ReduceTiberium:
                return new ReduceTiberiumExecutor(e, t);
            case TriggerActionType.SmallLightFlash:
                return new LightFlashExecutor(e, t, "small");
            case TriggerActionType.MediumLightFlash:
                return new LightFlashExecutor(e, t, "medium");
            case TriggerActionType.LargeLightFlash:
                return new LightFlashExecutor(e, t, "large");
            case TriggerActionType.GrowShroud:
                return new GrowShroudExecutor(e, t);
            case TriggerActionType.ZoomIn:
                return new ZoomExecutor(e, t, true);
            case TriggerActionType.ZoomOut:
                return new ZoomExecutor(e, t, false);
            case TriggerActionType.ChangeZoomLevel:
                return new ChangeZoomLevelExecutor(e, t);
            case TriggerActionType.SetSuperWeaponCharge:
                return new SetSuperWeaponChargeExecutor(e, t);
            case TriggerActionType.SuperWeaponResetRechargeTime:
                return new SuperweaponResetRechargeTimeExecutor(e, t);
            default:
                // An action id the engine does not implement must not abort the
                // match. A map that uses an action from a mod the engine does
                // not support would otherwise crash on the first trigger it
                // fires. Report it once, clearly, and carry on.
                return new UnsupportedActionExecutor(e, t);
        }
    }
}
