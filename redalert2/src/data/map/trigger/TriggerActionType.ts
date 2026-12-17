export const SET_OBJECT_TECH_LEVEL_OBJECT_MARKER = 9 as const;

export enum TriggerActionType {
    NoAction = 0,
    Win = 1,
    Lose = 2,
    ProductionBegins = 3,
    CreateTeam = 4,
    DestroyTeam = 5,
    AllToHunt = 6,
    Reinforcement = 7,
    DropZoneFlare = 8,
    FireSale = 9,
    TextTrigger = 11,
    DestroyTrigger = 12,
    AutocreateBegins = 13,
    ChangeHouse = 14,
    AllowWin = 15,
    RevealMap = 16,
    RevealAroundWaypoint = 17,
    RevealWaypointZone = 18,
    PlaySoundFx = 19,
    PlayMusicTheme = 20,
    PlaySpeech = 21,
    ForceTrigger = 22,
    TimerStart = 23,
    TimerStop = 24,
    TimerExtend = 25,
    TimerShorten = 26,
    TimerSet = 27,
    GlobalSet = 28,
    GlobalClear = 29,
    DestroyObject = 32,
    AddOneTimeSuperWeapon = 33,
    AddRepeatingSuperWeapon = 34,
    AllChangeHouse = 36,
    MakeAlly = 37,
    MakeEnemy = 38,
    ResizePlayerView = 40,
    PlayAnimAt = 41,
    DetonateWarhead = 42,
    LockInput = 46,
    UnlockInput = 47,
    /** Retail id 48 is "Move Camera To Waypoint", distinct from id 112. */
    MoveCameraToWaypoint = 48,
    ReshroudMap = 51,
    EnableTrigger = 53,
    DisableTrigger = 54,
    CreateRadarEvent = 55,
    LocalSet = 56,
    LocalClear = 57,
    SellBuilding = 60,
    TurnOffBuilding = 61,
    TurnOnBuilding = 62,
    ApplyOneHundredDamage = 63,
    ForceEnd = 69,
    DestroyTag = 70,
    SetAmbientStep = 71,
    SetAmbientRate = 72,
    SetAmbientLight = 73,
    AITriggersBegin = 74,
    AITriggersStop = 75,
    ReinforcementAtWaypoint = 80,
    NukeStrike = 95,
    PlaySoundFxAt = 99,
    UnrevealAroundWaypoint = 101,
    /** Retail id 102 is "Lightning Storm Strike"; id 90 is a single strike. */
    LightningStormStrike = 102,
    TimerText = 103,
    SetObjectTechLevel = 106,
    CreateCrate = 108,
    IronCurtainAt = 109,
    EvictOccupiers = 111,
    Cheer = 113,
    SetSidebarTab = 114,
    FlashCameo = 115,
    StopSoundsAt = 116,
    DestroyAll = 119,
    ActivateFirestorm = 92,
    DeactivateFirestorm = 93,
    CreateBuildingAt = 125,
    SuperweaponSetRechargeTime = 132,
    SuperweaponReset = 134,
    SetBaseCenterCell = 137,
    // Retail Yuri's Revenge actions the engine had not implemented. A trigger
    // using one of these was skipped in its entirety, so they disabled every
    // other action on the same trigger.
    ParticleAnim = 88,
    PlaySoundEffectRandom = 98,
    FlashTeam = 104,
    TalkBubble = 105,
    ReinforcementByChrono = 107,
    CenterCameraAtWaypoint = 112,
    DestroyAllBuildings = 120,
    DestroyAllLandUnits = 121,
    MindControlBase = 123,
    FlashBuildingsOfType = 131,
    RetintRed = 142,
    RetintGreen = 143,
    RetintBlue = 144,
    JumpCameraHome = 145,
    /** Retail id 90: a single lightning strike, distinct from id 102. */
    LightningStrikeAt = 90,
    /** Retail id 82: wakes every sleeping unit on the map. */
    WakeupAllSleepers = 82,
    /** Retail id 30: toggles a house's automatic base building. */
    AutoBaseBuilding = 30,
    /** Retail id 58: rains meteors onto a waypoint. */
    MeteorShower = 58,
    // Ares map actions: preferred AI targeting cells for the trigger house.
    SetAresOffensivePreferredCell = 135,
    SetAresDefensivePreferredCell = 140,
    // Ares trigger actions (documented in the Ares 3.0p1 trigger action
    // reference). These extend the trigger system; they never change how a
    // vanilla map behaves.
    /** Auxiliary Power: adds an amount to a house's auxiliary power. */
    AuxiliaryPower = 146,
    /** Kill Drivers Of: kills the drivers of the objects carrying the trigger. */
    KillDriversOf = 147,
    /** Set EVA Voice: sets the house's EVA voice index. */
    SetEvaVoice = 148,
    /** Set Group: sets the group number of the object that triggered it. */
    SetGroup = 149,
    // Retail Yuri's Revenge actions that were still missing after the first
    // pass. They use the retail numbering, so a map that authored them is
    // read and executed instead of silently disabling its whole trigger.
    /** Retail id 10: plays a full-screen movie and pauses the game. */
    PlayMovie = 10,
    /** Retail id 31: expands the shroud by one cell. */
    GrowShroud = 31,
    /** Retail id 35: sets the house's preferred quarry type for targeting. */
    PreferredTarget = 35,
    /** Retail id 39: changes the radar zoom level (1 normal, 2 zoomed out). */
    ChangeZoomLevel = 39,
    /** Retail id 43: creates a voxel animation at a waypoint. */
    CreateVoxelAnim = 43,
    /** Retail id 44: starts an ion storm sequence for a number of frames. */
    IonStormStart = 44,
    /** Retail id 45: stops a running ion storm. */
    IonStormStop = 45,
    /** Retail id 49: zooms the tactical map in. */
    ZoomIn = 49,
    /** Retail id 50: zooms the tactical map out. */
    ZoomOut = 50,
    /** Retail id 52: changes the spotlight behaviour of attached buildings. */
    ChangeLightBehavior = 52,
    /** Retail id 59: reduces the tiberium around a waypoint. */
    ReduceTiberium = 59,
    /** Retail id 64: shows a small light flash at a waypoint. */
    SmallLightFlash = 64,
    /** Retail id 65: shows a medium light flash at a waypoint. */
    MediumLightFlash = 65,
    /** Retail id 66: shows a large light flash at a waypoint. */
    LargeLightFlash = 66,
    /** Retail id 67: announces that the player has won. */
    AnnounceWin = 67,
    /** Retail id 68: announces that the player has lost. */
    AnnounceLose = 68,
    /** Retail id 76: percentage chance that each house AI trigger is created. */
    RatioOfAITriggerTeams = 76,
    /** Retail id 77: percentage of team aircraft created for AI triggers. */
    RatioOfTeamAircraft = 77,
    /** Retail id 78: percentage of team infantry created for AI triggers. */
    RatioOfTeamInfantry = 78,
    /** Retail id 79: percentage of team units created for AI triggers. */
    RatioOfTeamUnits = 79,
    /** Retail id 81: breaks the attached object out of sleep/harmless mode. */
    WakeupSelf = 81,
    /** Retail id 83: breaks all of the house's units out of harmless mode. */
    WakeupAllHarmless = 83,
    /** Retail id 84: wakes the house's units that belong to a group. */
    WakeupGroup = 84,
    /** Retail id 85: turns vein growth on or off. */
    VeinGrowth = 85,
    /** Retail id 86: turns tiberium growth on or off. */
    TiberiumGrowth = 86,
    /** Retail id 87: turns ice growth on or off. */
    IceGrowth = 87,
    /** Retail id 89: removes the persistent particles at a waypoint. */
    RemoveParticleAnim = 89,
    /** Retail id 91: makes the attached object go berserk. */
    GoBerzerk = 91,
    /** Retail id 94: fires an ion-cannon strike at a waypoint. */
    IonCannonStrike = 94,
    /** Retail id 96: fires a chemical missile strike at a waypoint. */
    ChemMissileStrike = 96,
    /** Retail id 97: toggles the train-crate state. */
    ToggleTrainCargo = 97,
    /** Retail id 100: plays a movie in the sidebar without pausing the game. */
    PlayIngameMovie = 100,
    /** Retail id 110: pauses the game for a number of seconds. */
    PauseGame = 110,
    /** Retail id 117: plays a sidebar movie and pauses the game. */
    PlayIngameMovieAndPause = 117,
    /** Retail id 118: deletes every smudge object from the map. */
    ClearAllSmudges = 118,
    /** Retail id 122: destroys every naval unit owned by a house. */
    DestroyAllNavalUnits = 122,
    /** Retail id 124: returns a mind-controlled base to its original house. */
    RestoreMindControlledBase = 124,
    /** Retail id 126: recreates the units a house started the game with. */
    RestoreStartingUnits = 126,
    /** Retail id 127: shows the chrono screen effect for a number of frames. */
    StartChronoScreenEffect = 127,
    /** Retail id 128: teleports all of the house's units to a waypoint. */
    TeleportAll = 128,
    /** Retail id 129: sets a superweapon's charge to a percentage. */
    SetSuperWeaponCharge = 129,
    /** Retail id 130: restores the house's starting buildings to full health. */
    RestoreStartingBuildings = 130,
    /** Retail id 133: resets a superweapon's recharge time to its normal value. */
    SuperWeaponResetRechargeTime = 133,
    /** Retail id 136: clears the house's preferred superweapon target cell. */
    ClearPreferredTargetCell = 136,
    /** Retail id 138: clears the house's base center cell. */
    ClearBaseCenterCell = 138,
    /** Retail id 139: disables the house's radar for a number of frames. */
    BlackoutRadar = 139,
    /** Retail id 141: clears the house's defensive target cell. */
    ClearDefensiveTargetCell = 141
}
