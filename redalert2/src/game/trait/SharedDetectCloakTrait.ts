import { NotifyOwnerChange } from "@/game/trait/interface/NotifyOwnerChange";
import { NotifySpawn } from "@/game/trait/interface/NotifySpawn";
import { NotifyTileChange } from "@/game/trait/interface/NotifyTileChange";
import { NotifyUnspawn } from "@/game/trait/interface/NotifyUnspawn";
import { RangeHelper } from "@/game/gameobject/unit/RangeHelper";
import { NotifyPower } from "@/game/trait/interface/NotifyPower";
import { NotifyTick } from "@/game/trait/interface/NotifyTick";
import { RadarTrait } from "@/game/trait/RadarTrait";
import { RadarEventType } from "@/game/rules/general/RadarRules";
import { TriggerSoundFxEvent } from "@/game/event/TriggerSoundFxEvent";
import { NotifyObjectTraitAdd } from "@/game/trait/interface/NotifyObjectTraitAdd";
import { CloakableTrait } from "@/game/gameobject/trait/CloakableTrait";
import { SensorsTrait } from "@/game/gameobject/trait/SensorsTrait";
import { Vector2 } from "@/game/math/Vector2";
import { Box2 } from "@/game/math/Box2";
export class SharedDetectCloakTrait {
    private detectors: Set<any> = new Set();
    [NotifySpawn.onSpawn](object: any, game: any) {
        if (this.isGlobalDetector(object)) {
            this.detectors.add(object);
            this.updateAroundDetector(object, game);
        }
        if (this.isCloakable(object)) {
            this.detect(object, game);
        }
    }
    [NotifyUnspawn.onUnspawn](object: any, game: any) {
        if (object.isTechno() && this.isGlobalDetector(object)) {
            this.detectors.delete(object);
        }
    }
    [NotifyOwnerChange.onChange](object: any, oldOwner: any, game: any) {
        if (this.isGlobalDetector(object)) {
            this.updateAroundDetector(object, game);
        }
        if (this.isCloakable(object)) {
            this.detect(object, game);
        }
    }
    [NotifyTileChange.onTileChange](object: any, game: any, oldTile: any) {
        if (this.isGlobalDetector(object)) {
            this.updateAroundDetector(object, game);
        }
        if (this.isCloakable(object)) {
            this.detect(object, game);
        }
    }
    [NotifyObjectTraitAdd.onAdd](object: any, trait: any, game: any) {
        if (object.isTechno()) {
            if (trait instanceof CloakableTrait) {
                if (this.isCloakable(object)) {
                    this.detect(object, game);
                }
            }
            else if (trait instanceof SensorsTrait && this.isGlobalDetector(object)) {
                this.updateAroundDetector(object, game);
            }
        }
    }
    [NotifyPower.onPowerLow](object: any, game: any) { }
    [NotifyPower.onPowerRestore](owner: any, game: any) {
        const poweredDetectors = [...this.detectors].filter((detector) => detector.owner === owner && detector.isBuilding() &&
            (detector.poweredTrait || this.isNpatchPoweredSensor(detector, game)));
        this.updateAroundDetectors(poweredDetectors, game);
    }
    [NotifyPower.onPowerChange](object: any, game: any) { }
    [NotifyTick.onTick](game: any) {
        // detect() only ever loops over this.detectors, so with no global
        // detector on the field the scan below cannot change anything. It was
        // walking every object of every player 60 times a second — in most
        // matches nobody ever builds a psychic sensor at all.
        if (this.detectors.size === 0) {
            return;
        }
        for (const combatant of game.getCombatants()) {
            for (const object of combatant.getOwnedObjects()) {
                if (object.cloakableTrait && !object.cloakableTrait.isCloaked()) {
                    this.detect(object, game);
                }
            }
        }
    }
    private updateAroundDetectors(detectors: any[], game: any) {
        const detectedObjects = new Set();
        for (const detector of detectors) {
            for (const object of this.findTechnosAroundDetector(detector, game)) {
                detectedObjects.add(object);
            }
        }
        for (const object of detectedObjects) {
            if (this.isCloakable(object)) {
                this.detect(object, game);
            }
        }
    }
    private updateAroundDetector(detector: any, game: any) {
        for (const object of this.findTechnosAroundDetector(detector, game)) {
            if (this.isCloakable(object)) {
                this.detect(object, game);
            }
        }
    }
    private findTechnosAroundDetector(detector: any, game: any) {
        const foundation = detector.getFoundation();
        const size = Math.max(foundation.width, foundation.height);
        const range = detector.rules.sensorsSight + size;
        const minPoint = new Vector2(detector.tile.rx, detector.tile.ry).addScalar(-range);
        const maxPoint = new Vector2(detector.tile.rx, detector.tile.ry).addScalar(range);
        return game.map.technosByTile.queryRange(new Box2(minPoint, maxPoint));
    }
    // #169 bug 12 also applies to Powered=yes arrays that do not draw
    // their own power. Building only attaches PoweredTrait to nonzero-power
    // types; preserve that general rule for all other systems/profiles.
    private isNpatchPoweredSensor(detector: any, game: any): boolean {
        return game.rules?.npatchEdition === "extended-169" &&
            detector.rules?.sensorArray === true && detector.rules?.powered === true;
    }
    private hasDetectorPower(detector: any, game: any): boolean {
        if (!detector.isBuilding()) return true;
        if (detector.poweredTrait) return detector.poweredTrait.isPoweredOn();
        if (this.isNpatchPoweredSensor(detector, game)) {
            return detector.owner?.powerTrait?.isLowPower?.() === false;
        }
        return true;
    }
    private detect(object: any, game: any) {
        const rangeHelper = new RangeHelper(game.map.tileOccupation);
        for (const detector of this.detectors) {
            if (!game.areFriendly(detector, object)) {
                const sightRange = detector.rules.sensorsSight;
                if (this.hasDetectorPower(detector, game) &&
                    rangeHelper.tileDistance(object, detector.tile) <= sightRange) {
                    const wasCloaked = object.cloakableTrait?.isCloaked();
                    // Antares `SensorArray.Warn`: the sensor array announces
                    // what it detects, and the announcement is on unless the
                    // content turns it off.
                    if (detector.rules.sensorArrayWarn !== false) {
                        this.announceDetection(detector, object, game);
                    }
                    object.cloakableTrait.uncloak(game);
                    if (wasCloaked) {
                        for (const player of [detector.owner, ...game.alliances.getAllies(detector.owner)]) {
                            game.traits
                                .get(RadarTrait)
                                .addEventForPlayer(RadarEventType.GenericNonCombat, player, object.tile, game);
                        }
                    }
                    break;
                }
            }
        }
    }
    /**
     * Announce that the sensor array detected something.
     *
     * Ares plays a voice and puts the detection on the radar. The voice
     * differs for a cloaked unit and for a unit that is under the ground.
     */
    private announceDetection(detector: any, object: any, game: any): void {
        const radarTrait = game.traits?.get?.(RadarTrait);
        if (!radarTrait) {
            return;
        }
        const wasCloaked = object.cloakableTrait?.isCloaked() === true;
        const voice = wasCloaked
            ? "EVA_CloakedUnitDetected"
            : "EVA_SubterraneanUnitDetected";
        game.events?.dispatch?.(new TriggerSoundFxEvent(voice, object.tile));
        for (const player of [detector.owner, ...game.alliances.getAllies(detector.owner)]) {
            radarTrait.addEventForPlayer(RadarEventType.EnemyObjectSensed, player, object.tile, game);
        }
    }

    private isGlobalDetector(object: any): boolean {
        return !(!object.isTechno() ||
            (!object.sensorsTrait && !object.rules.sensorArray) ||
            !object.rules.sensorsSight);
    }
    private isCloakable(object: any): boolean {
        return object.isTechno() && !!object.cloakableTrait;
    }
}
