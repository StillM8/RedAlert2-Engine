import { VeteranAbility } from "@/game/gameobject/unit/VeteranAbility";
import { ObjectType } from "@/engine/type/ObjectType";
import { Building } from "@/game/gameobject/Building";
import { Terrain } from "@/game/gameobject/Terrain";
import { Overlay } from "@/game/gameobject/Overlay";
import { Smudge } from "@/game/gameobject/Smudge";
import { Infantry } from "@/game/gameobject/Infantry";
import { Vehicle } from "@/game/gameobject/Vehicle";
import { Aircraft } from "@/game/gameobject/Aircraft";
import { ObjectArt } from "@/game/art/ObjectArt";
import { IniSection } from "@/data/IniSection";
import { UnitOrderTrait } from "@/game/gameobject/trait/UnitOrderTrait";
import { ObjectPosition } from "@/game/gameobject/ObjectPosition";
import { AttackTrait } from "@/game/gameobject/trait/AttackTrait";
import { GattlingTrait } from "@/game/gameobject/trait/GattlingTrait";
import { Projectile } from "@/game/gameobject/Projectile";
import { DeployerTrait } from "@/game/gameobject/trait/DeployerTrait";
import { AresConvertTrait } from "@/game/gameobject/trait/AresConvertTrait";
import { HealthTrait } from "@/game/gameobject/trait/HealthTrait";
import { BridgeTrait } from "@/game/gameobject/trait/BridgeTrait";
import { BridgeOverlayTypes, OverlayBridgeType } from "@/game/map/BridgeOverlayTypes";
import { OreOverlayTypes } from "@/game/map/OreOverlayTypes";
import { OverlayTibType } from "@/engine/type/OverlayTibType";
import { TiberiumTrait } from "@/game/gameobject/trait/TiberiumTrait";
import { TiberiumTreeTrait } from "@/game/gameobject/trait/TiberiumTreeTrait";
import { AutoRepairTrait } from "@/game/gameobject/trait/AutoRepairTrait";
import { VeteranTrait } from "@/game/gameobject/trait/VeteranTrait";
import { AresVeteranAbilityTrait } from "@/game/gameobject/trait/AresVeteranAbilityTrait";
import { ArmedTrait } from "@/game/gameobject/trait/ArmedTrait";
import { SelfHealingTrait } from "@/game/gameobject/trait/SelfHealingTrait";
import { AmmoTrait } from "@/game/gameobject/trait/AmmoTrait";
import { DisguiseTrait } from "@/game/gameobject/trait/DisguiseTrait";
import { InvulnerableTrait } from "@/game/gameobject/trait/InvulnerableTrait";
import { WarpedOutTrait } from "@/game/gameobject/trait/WarpedOutTrait";
import { TntChargeTrait } from "@/game/gameobject/trait/TntChargeTrait";
import { MindControllableTrait } from "@/game/gameobject/trait/MindControllableTrait";
import { MagnetizedTrait } from "@/game/gameobject/trait/MagnetizedTrait";
import { MindControllerTrait } from "@/game/gameobject/trait/MindControllerTrait";
import { BerserkTrait } from "@/game/gameobject/trait/BerserkTrait";
import { RobotControlTrait } from "@/game/gameobject/trait/RobotControlTrait";
import { AresPoweredByTrait } from "@/game/gameobject/trait/AresPoweredByTrait";
import { AresAttachEffectTrait } from "@/game/gameobject/trait/AresAttachEffectTrait";
import { TemporalTrait } from "@/game/gameobject/trait/TemporalTrait";
import { CloakableTrait } from "@/game/gameobject/trait/CloakableTrait";
import { AirSpawnTrait } from "@/game/gameobject/trait/AirSpawnTrait";
import { AirstrikeTrait } from "@/game/gameobject/trait/AirstrikeTrait";
import { SpawnDebrisTrait } from "@/game/gameobject/trait/SpawnDebrisTrait";
import { AresTiberiumTrait } from "@/game/gameobject/trait/AresTiberiumTrait";
import { Debris } from "@/game/gameobject/Debris";
import { DebrisRules } from "@/game/rules/DebrisRules";
import { NotifyTick } from "@/game/gameobject/trait/interface/NotifyTick";
import { SensorsTrait } from "@/game/gameobject/trait/SensorsTrait";
import { AresSpotlightTrait } from "@/game/gameobject/trait/AresSpotlightTrait";
import { AresWarheadEffectTrait } from "@/game/gameobject/trait/AresWarheadEffectTrait";
import { FlashTrait } from "@/game/gameobject/trait/FlashTrait";
import { EmpTrait } from "@/game/gameobject/trait/EmpTrait";
import { AresOperatorTrait } from "@/game/gameobject/trait/AresOperatorTrait";
import { TransportTrait } from "@/game/gameobject/trait/TransportTrait";
import { AresDriverTrait } from "@/extensions/ares/AresKillingDrivers";
import { AresVehicleHijackerTrait } from "@/extensions/ares/AresVehicleThief";
import { PhobosShieldTrait } from "@/game/gameobject/trait/PhobosShieldTrait";
export class ObjectFactory {
    private tiles: any;
    private tileOccupation: any;
    private bridges: any;
    private nextObjectId: any;
    /** Deterministic PlayerList order source for canonical snapshot identity. */
    private playerList: { getAll?(): any[] } | undefined;
    constructor(tiles: any, tileOccupation: any, bridges: any, nextObjectId: any, playerList?: { getAll?(): any[] }) {
        this.tiles = tiles;
        this.tileOccupation = tileOccupation;
        this.bridges = bridges;
        this.nextObjectId = nextObjectId;
        this.playerList = playerList;
    }
    create(objectType: any, name: string, rulesIni: any, artIni: any): any {
        return this.construct(objectType, name, rulesIni, artIni);
    }
    /** Rebuild a detached terminal target without consuming an identity.
     * This creates no world membership and must never be used for spawning. */
    createRetiredBuilding(name: string, rulesIni: any, artIni: any, retainedId: number): any {
        return this.construct(ObjectType.Building, name, rulesIni, artIni, retainedId);
    }
    private construct(objectType: any, name: string, rulesIni: any, artIni: any, retainedId?: number): any {
        let rules: any;
        let art: any;
        if (objectType === ObjectType.Debris) {
            if (rulesIni.hasObject(name, ObjectType.VoxelAnim)) {
                art = artIni.getObject(name, ObjectType.VoxelAnim);
                rules = rulesIni.getObject(name, ObjectType.VoxelAnim);
            }
            else {
                art = artIni.getAnimation(name);
                rules = new DebrisRules(ObjectType.Debris, artIni.getIni().getOrCreateSection(name));
            }
        }
        else {
            if (objectType === ObjectType.Projectile) {
                rules = rulesIni.getProjectile(name);
                if (rules.inviso) {
                    art = new ObjectArt(ObjectType.Projectile, rules, new IniSection(name));
                }
                else {
                    art = artIni.getProjectile(name);
                }
            }
            else {
                rules = rulesIni.getObject(name, objectType);
                art = artIni.getObject(name, objectType);
            }
        }
        let gameObject: any;
        switch (objectType) {
            case ObjectType.Building:
                gameObject = Building.factory(name, rules, rulesIni, art, this.tiles, this.bridges);
                break;
            case ObjectType.Infantry:
                gameObject = Infantry.factory(name, rules, art, this.tileOccupation);
                break;
            case ObjectType.Vehicle:
                gameObject = Vehicle.factory(name, rules, art, rulesIni, this.tileOccupation);
                break;
            case ObjectType.Aircraft:
                gameObject = Aircraft.factory(name, rules, art, rulesIni, this.tileOccupation);
                break;
            case ObjectType.Terrain:
                gameObject = Terrain.factory(name, rules, art);
                break;
            case ObjectType.Overlay:
                gameObject = Overlay.factory(name, rules, art);
                break;
            case ObjectType.Smudge:
                gameObject = Smudge.factory(name, rules, art);
                break;
            case ObjectType.Projectile:
                gameObject = Projectile.factory(name, rules, art, this.tileOccupation);
                break;
            case ObjectType.Debris:
                gameObject = Debris.factory(name, rules, art, this.tileOccupation);
                break;
            default:
                throw new Error("Not implemented");
        }
        gameObject.id = retainedId ?? this.nextObjectId.value++;
        gameObject.position = new ObjectPosition(this.tiles, this.tileOccupation);
        if (gameObject.isUnit()) {
            gameObject.position.subCell = 0;
        }
        else if (gameObject.isBuilding()) {
            gameObject.position.setCenterOffset(gameObject.getFoundationCenterOffset());
        }
        if (gameObject.isTechno()) {
            const shield=rulesIni.phobosShieldTypes?.get(gameObject.rules.phobosShieldType);
            if (shield) {
                gameObject.phobosShieldTrait = new PhobosShieldTrait(shield);
                gameObject.traits.add(gameObject.phobosShieldTrait);
            }
            // Ares Abductor checks generic TechnoClass passenger capacity, not
            // only the vehicle transport subclasses exposed by retail UI. Give
            // any Techno with Passengers>0 a shared hold when its native
            // factory did not already create one. The hold is intentionally
            // non-interactive: it exists for Abductor/script state only and
            // cannot be targeted by ordinary board/unload player actions.
            if (Number(gameObject.rules.passengers ?? 0) > 0 && !gameObject.transportTrait) {
                gameObject.transportTrait = new TransportTrait(gameObject, {
                    manualEntry: false,
                    manualUnload: false,
                });
                gameObject.traits.add(gameObject.transportTrait);
            }
            if (gameObject.rules.primary ||
                gameObject.rules.secondary ||
                gameObject.rules.weaponCount ||
                gameObject.rules.explodes) {
                gameObject.armedTrait = new ArmedTrait(gameObject, rulesIni);
                gameObject.traits.add(gameObject.armedTrait);
            }
            if (gameObject.rules.ammo !== -1) {
                const initialAmmo = gameObject.rules.initialAmmo;
                gameObject.ammoTrait = new AmmoTrait(gameObject.rules.ammo,
                    initialAmmo !== -1 ? initialAmmo : undefined, gameObject.rules.groundAmmoReload);
                gameObject.traits.add(gameObject.ammoTrait);
            }
            gameObject.unitOrderTrait = new UnitOrderTrait(gameObject);
            gameObject.traits.addToFront(gameObject.unitOrderTrait);
            if (gameObject.primaryWeapon || gameObject.secondaryWeapon) {
                gameObject.attackTrait = new AttackTrait(this.tiles, this.tileOccupation);
                gameObject.traits.add(gameObject.attackTrait);
                if (gameObject.rules.isGattling) {
                    gameObject.traits.add(new GattlingTrait());
                }
            }
            if ((gameObject.isInfantry() || gameObject.isVehicle()) && gameObject.rules.deployer) {
                gameObject.deployerTrait = new DeployerTrait(gameObject);
                gameObject.traits.add(gameObject.deployerTrait);
            }
            // Antares type conversion: a type that names Convert.Water,
            // Convert.Land or Convert.Script turns into the other type when
            // the condition is met.
            if (gameObject.rules.aresAntaresType?.convert &&
                (gameObject.isInfantry() || gameObject.isVehicle() || gameObject.isAircraft())) {
                gameObject.aresConvertTrait = new AresConvertTrait(gameObject);
                gameObject.traits.add(gameObject.aresConvertTrait);
            }
            if ((gameObject.isInfantry() || gameObject.isVehicle()) && gameObject.rules.canDisguise) {
                gameObject.disguiseTrait = new DisguiseTrait(rulesIni.phobosEdition === "0.4.0.2");
                gameObject.traits.add(gameObject.disguiseTrait);
            }
            if (gameObject.rules.cloakable || gameObject.rules.aresAttachEffect?.cloakable) {
                gameObject.cloakableTrait = new CloakableTrait(
                    gameObject,
                    rulesIni.general.cloakDelay,
                    gameObject.rules.cloakable === true,
                    gameObject.rules.aresUnit?.cloak,
                    gameObject.rules.aresUnit?.cloak.stages,
                );
                gameObject.traits.add(gameObject.cloakableTrait);
            }
            if (gameObject.rules.sensors) {
                gameObject.sensorsTrait = new SensorsTrait();
                gameObject.traits.add(gameObject.sensorsTrait);
            }
            gameObject.autoRepairTrait = new AutoRepairTrait(!gameObject.isBuilding());
            gameObject.traits.add(gameObject.autoRepairTrait);
            if (gameObject.rules.trainable) {
                gameObject.veteranTrait = new VeteranTrait(gameObject, rulesIni.general.veteran);
                gameObject.traits.add(gameObject.veteranTrait);
            }
            // Ares veteran abilities that are a state rather than a
            // statistic: the guard-area posture and the crusher power. The
            // trait owns both, so they are part of the unit's canonical
            // fingerprint and survive a save.
            gameObject.aresVeteranAbilityTrait = new AresVeteranAbilityTrait(gameObject);
            gameObject.traits.add(gameObject.aresVeteranAbilityTrait);
            if (gameObject.rules.selfHealing) {
                gameObject.traits.add(new SelfHealingTrait());
            } else if (gameObject.rules.trainable && (
                gameObject.rules.veteranAbilities?.has(VeteranAbility.SELF_HEAL) ||
                gameObject.rules.eliteAbilities?.has(VeteranAbility.SELF_HEAL))) {
                // Factory-install the dormant ability so a cold checkpoint can
                // restore rank and active timers without replaying a promotion.
                gameObject.traits.add(new SelfHealingTrait(true));
            }
            gameObject.invulnerableTrait = new InvulnerableTrait();
            gameObject.traits.add(gameObject.invulnerableTrait);
            gameObject.warpedOutTrait = new WarpedOutTrait(gameObject);
            gameObject.traits.add(gameObject.warpedOutTrait);
            gameObject.temporalTrait = new TemporalTrait(gameObject);
            gameObject.traits.add(gameObject.temporalTrait);
            if (gameObject.rules.bombable) {
                gameObject.tntChargeTrait = new TntChargeTrait();
                gameObject.traits.add(gameObject.tntChargeTrait);
            }
            if (!gameObject.rules.immuneToPsionics) {
                gameObject.mindControllableTrait = new MindControllableTrait(gameObject, {
                    getPlayerIndex: (player: any) => {
                        const players = this.playerList?.getAll?.() ?? [];
                        const index = players.indexOf(player);
                        return index === -1 ? undefined : index;
                    },
                });
                gameObject.traits.add(gameObject.mindControllableTrait);
            }
            if (gameObject.isVehicle()) {
                gameObject.magnetizedTrait = new MagnetizedTrait();
                gameObject.traits.add(gameObject.magnetizedTrait);
            }
            // Psychedelic (berserk) gas affects all vehicles and infantry,
            // even psionics-immune ones.
            if (gameObject.isVehicle() || gameObject.isInfantry()) {
                gameObject.berserkTrait = new BerserkTrait(gameObject);
                gameObject.traits.add(gameObject.berserkTrait);
            }
            if (gameObject.isUnit() && gameObject.rules.ares?.poweredBy?.providers?.length) {
                gameObject.aresPoweredByTrait = new AresPoweredByTrait(gameObject);
                gameObject.traits.add(gameObject.aresPoweredByTrait);
            }
            else if (gameObject.rules.poweredUnit && gameObject.isUnit()) {
                gameObject.robotControlTrait = new RobotControlTrait(gameObject);
                gameObject.traits.add(gameObject.robotControlTrait);
            }
            const namedEffect=rulesIni.phobosInnateEffects?.create(gameObject.name,gameObject);
            if(namedEffect){gameObject.phobosInnateEffectTrait=namedEffect;gameObject.traits.add(namedEffect);}
            if (gameObject.rules.aresAttachEffect) {
                gameObject.aresAttachEffectTrait = new AresAttachEffectTrait({
                    gameObject,
                    // Canonical snapshot identity for damage attribution: the
                    // player's index in the deterministic PlayerList order.
                    getPlayerIndex: (player: any) => {
                        const players = this.playerList?.getAll?.() ?? [];
                        const index = players.indexOf(player);
                        return index === -1 ? undefined : index;
                    },
                    automaticEffect: {
                        effectId: gameObject.name,
                        definition: gameObject.rules.aresAttachEffect,
                    },
                });
                gameObject.traits.add(gameObject.aresAttachEffectTrait);
            }
            if (gameObject.rules.operatorAny || gameObject.rules.operator?.length) {
                gameObject.operatorTrait = new AresOperatorTrait();
                gameObject.traits.add(gameObject.operatorTrait);
            }
            if (gameObject.isVehicle() || gameObject.isAircraft()) {
                // Antares stores DriverKilled as extension state on all
                // vehicle/aircraft technos.  It is deliberately independent
                // from owner identity so it survives the neutral transfer.
                gameObject.aresDriverTrait = new AresDriverTrait();
                gameObject.traits.add(gameObject.aresDriverTrait);
                // A stolen vehicle retains its absorbed VehicleThief in
                // extension state so the infantry can be recovered when the
                // vehicle is destroyed, matching Antares' hijacker lifecycle.
                gameObject.aresVehicleHijackerTrait = new AresVehicleHijackerTrait();
                gameObject.traits.add(gameObject.aresVehicleHijackerTrait);
            }
            const weapons = [gameObject.primaryWeapon, gameObject.secondaryWeapon];
            if (weapons.some(weapon => weapon?.warhead.rules.mindControl)) {
                // Retail keys multi-control on the weapon name: the Mastermind
                // (MultipleMindControlTank) holds unlimited targets, the
                // Psychic Tower (MultipleMindControlTower) three, Yuri clones
                // (MindControl) one at a time.
                const multi = weapons.some(weapon => weapon?.rules.name?.startsWith("MultipleMindControl"));
                const capacity = multi
                    ? (gameObject.isBuilding() ? 3 : Number.POSITIVE_INFINITY)
                    : 1;
                gameObject.mindControllerTrait = new MindControllerTrait(gameObject, capacity);
                gameObject.traits.add(gameObject.mindControllerTrait);
            }
            if (gameObject.rules.airstrikeTeamType &&
                weapons.some(weapon => weapon?.warhead.rules.airstrike)) {
                gameObject.airstrikeTrait = new AirstrikeTrait();
                gameObject.traits.add(gameObject.airstrikeTrait);
            }
            if (gameObject.rules.spawns) {
                gameObject.airSpawnTrait = new AirSpawnTrait();
                gameObject.traits.add(gameObject.airSpawnTrait);
            }
            if (gameObject.rules.maxDebris) {
                gameObject.traits.add(new SpawnDebrisTrait());
            }
            // Antares `Tiberium.*` rules: the unit may leave tiberium behind
            // when it dies, spill the tiberium it stores, and be immune to
            // tiberium damage.
            if (gameObject.rules.aresUnit?.tiberium) {
                gameObject.aresTiberiumTrait = new AresTiberiumTrait(gameObject);
                gameObject.traits.add(gameObject.aresTiberiumTrait);
            }
            // Every Techno owns an EMP counter, including objects whose
            // default rules make them immune.  This preserves the state for
            // explicit ImmuneToEMP overrides and for later transformations.
            gameObject.empTrait = new EmpTrait(gameObject);
            gameObject.traits.add(gameObject.empTrait);
            // Every object can flash: an object that takes damage flashes
            // white for a few frames.
            gameObject.flashTrait = new FlashTrait(gameObject);
            gameObject.traits.add(gameObject.flashTrait);
            // Every Techno carries the Ares warhead effects that stop it
            // firing or reveal it by the sonar.
            gameObject.aresWarheadEffectTrait = new AresWarheadEffectTrait(gameObject);
            gameObject.traits.add(gameObject.aresWarheadEffectTrait);
            // A Techno whose type authors a spotlight carries the cone that
            // uncovers what it shines on.
            if (gameObject.rules?.aresSpotlight?.enabled) {
                gameObject.aresSpotlightTrait = new AresSpotlightTrait(gameObject);
                gameObject.traits.add(gameObject.aresSpotlightTrait);
            }
        }
        if (gameObject.isTechno() || gameObject.isOverlay() || gameObject.isTerrain()) {
            const isBridgeOverlay = gameObject.isOverlay() &&
                BridgeOverlayTypes.isBridge(rulesIni.getOverlayId(gameObject.name));
            let strength = gameObject.rules.strength;
            if (!strength && gameObject.isTerrain()) {
                strength = rulesIni.general.treeStrength;
            }
            if (isBridgeOverlay) {
                strength = rulesIni.combatDamage.bridgeStrength;
            }
            const hitPointsRaw = strength;
            let hitPoints = typeof hitPointsRaw === "number" && Number.isFinite(hitPointsRaw)
                ? Math.floor(hitPointsRaw)
                : 0;
            if (hitPoints <= 0) {
                hitPoints = 1;
            }
            if (hitPoints || gameObject.isTechno()) {
                // Phobos v0.4.0.2 Init hooks change current starting HP,
                // never the type's maximum Strength. Explicit scenario/map,
                // morph, or restore health assignment retains its precedence.
                const authoredInitialStrength=gameObject.isTechno() && rulesIni.phobosEdition === "0.4.0.2"
                    ? gameObject.rules.phobosInitialStrength : undefined;
                const initialHitPoints=authoredInitialStrength===undefined ? hitPoints :
                    Math.max(1,Math.min(hitPoints,authoredInitialStrength));
                gameObject.healthTrait = new HealthTrait(hitPoints, gameObject, rulesIni.audioVisual.conditionYellow,
                    rulesIni.audioVisual.conditionRed,initialHitPoints);
                gameObject.traits.add(gameObject.healthTrait);
            }
            if (gameObject.isOverlay() && isBridgeOverlay) {
                gameObject.bridgeTrait = new BridgeTrait(this.bridges);
                gameObject.traits.add(gameObject.bridgeTrait);
                if (BridgeOverlayTypes.getOverlayBridgeType(rulesIni.getOverlayId(gameObject.name)) === OverlayBridgeType.Concrete) {
                    gameObject.traits.add(new SpawnDebrisTrait());
                }
            }
        }
        if (gameObject.isOverlay() &&
            OreOverlayTypes.getOverlayTibType(rulesIni.getOverlayId(gameObject.name)) !== OverlayTibType.NotSpecial) {
            gameObject.traits.add(new TiberiumTrait(gameObject));
        }
        if (gameObject.isTerrain() && gameObject.rules.spawnsTiberium) {
            gameObject.traits.add(new TiberiumTreeTrait(gameObject.rules));
        }
        gameObject.cachedTraits.tick.push(...gameObject.traits.filter(NotifyTick));
        return gameObject;
    }
}
