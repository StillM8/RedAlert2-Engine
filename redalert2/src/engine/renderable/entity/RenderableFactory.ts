import { NpatchTractionLinkPlugin } from "@/engine/renderable/entity/plugin/NpatchTractionLinkPlugin";
import { NpatchVehicleCanopyPlugin } from "@/engine/renderable/entity/plugin/NpatchVehicleCanopyPlugin";
import { Building } from "@/engine/renderable/entity/Building";
import { Vehicle } from "@/engine/renderable/entity/Vehicle";
import { Terrain } from "@/engine/renderable/entity/Terrain";
import { Overlay } from "@/engine/renderable/entity/Overlay";
import { Smudge } from "@/engine/renderable/entity/Smudge";
import { AnimationType } from "@/engine/renderable/entity/building/AnimationType";
import { Infantry } from "@/engine/renderable/entity/Infantry";
import { PipOverlay } from "@/engine/renderable/entity/PipOverlay";
import { Aircraft } from "@/engine/renderable/entity/Aircraft";
import { TransientAnim } from "@/engine/renderable/entity/TransientAnim";
import { Projectile } from "@/engine/renderable/entity/Projectile";
import { ObjectType } from "@/engine/type/ObjectType";
import { HarvesterPlugin } from "@/engine/renderable/entity/plugin/HarvesterPlugin";
import { Anim } from "@/engine/renderable/entity/Anim";
import { MoveSoundFxPlugin } from "@/engine/renderable/entity/plugin/MoveSoundFxPlugin";
import { VehicleDisguisePlugin } from "@/engine/renderable/entity/plugin/VehicleDisguisePlugin";
import { ChronoSparkleFxPlugin } from "@/engine/renderable/entity/plugin/ChronoSparkleFxPlugin";
import { AresSpotlightConePlugin } from "@/engine/renderable/entity/plugin/AresSpotlightConePlugin";
import { AresEmpSparklePlugin } from "@/engine/renderable/entity/plugin/AresEmpSparklePlugin";
import { resolveAresEmpSparkleAnimation } from "@/extensions/ares/AresEMP";
import { TntFxPlugin } from "@/engine/renderable/entity/plugin/TntFxPlugin";
import { DominatorControlAnimationPlugin, MindControlLinkPlugin, needsMindControlLinkPlugin } from "@/engine/renderable/entity/plugin/MindControlLinkPlugin";
import { InfantryDisguisePlugin } from "@/engine/renderable/entity/plugin/InfantryDisguisePlugin";
import { PsychicDetectPlugin } from "@/engine/renderable/entity/building/PsychicDetectPlugin";
import { TrailerSmokePlugin } from "@/engine/renderable/entity/plugin/TrailerSmokePlugin";
import { DamageSmokePlugin } from "@/engine/renderable/entity/plugin/DamageSmokePlugin";
import { AresPromotionFlashPlugin } from "@/engine/renderable/entity/plugin/AresPromotionFlashPlugin";
import { AresAttachEffectPlugin } from "@/engine/renderable/entity/plugin/AresAttachEffectPlugin";
import { AresAttachedSystemPlugin } from "@/engine/renderable/entity/plugin/AresAttachedSystemPlugin";
import type { AresDamageParticleSelection } from "@/extensions/ares/AresDamageParticles";
import { LocomotorType } from "@/game/type/LocomotorType";
import { ShipWakeTrailPlugin } from "@/engine/renderable/entity/plugin/ShipWakeTrailPlugin";
import { ObjectCloakPlugin } from "@/engine/renderable/entity/plugin/ObjectCloakPlugin";
import { Debris } from "@/engine/renderable/entity/Debris";
import { ShpAggregator } from "@/engine/renderable/builder/ShpAggregator";
import type { NpatchEdition } from "@/extensions/npatch/Edition";
import type { AresParticleSystemRules } from "@/extensions/ares/AresParticleSystems";
import type { AresTypeSmokeRules } from "@/extensions/ares/AresAntaresTypeRules";
interface Position {
    x: number;
    y: number;
}
interface GameEntity {
    art: {
        paletteType: string;
        customPaletteName?: string;
    };
    rules: {
        moveSound?: string;
        damageParticleSystems: any[];
        damageParticleSystemDefinitions?: AresParticleSystemRules[];
        damageSmokeParticleSystemDefinitions?: AresParticleSystemRules[];
        damageSparksParticleSystemDefinitions?: AresParticleSystemRules[];
        damageSparksEnabled?: boolean;
        /** Antares per-TechnoType rules, including the smoke settings. */
        aresAntaresType?: { smoke?: AresTypeSmokeRules };
        aresDamageParticles?: AresDamageParticleSelection;
        locomotor: LocomotorType;
    };
    type: string;
    /** The Ares EMP counter, when the unit has one. */
    empTrait?: any;
    mindControllerTrait?: any;
    mindControllableTrait?: any;
    magnetizedTrait?: any;
    psychicDetectorTrait?: any;
    harvesterTrait?: any;
    disguiseTrait?: any;
    tntChargeTrait?: any;
    veteranTrait?: any;
    isAircraft(): boolean;
    isProjectile(): boolean;
    isDebris(): boolean;
    isTechno(): boolean;
    isUnit(): boolean;
    isBuilding(): boolean;
    isVehicle(): boolean;
    isInfantry(): boolean;
    isTerrain(): boolean;
    isOverlay(): boolean;
    isSmudge(): boolean;
}
interface LocalPlayer {
}
interface UnitSelection {
    getOrCreateSelectionModel(entity: any): any;
}
interface Alliances {
}
interface Rules {
    readonly npatchEdition?: NpatchEdition;
    general: any;
    audioVisual: any;
    combatDamage: any;
    aresParticleSystemRules?: ReadonlyMap<string, AresParticleSystemRules>;
    warheadRules?: ReadonlyMap<string, { aresAttachEffect?: unknown }>;
}
interface Art {
    getObject(name: string, type: ObjectType): any;
    getAnimation(name: string): any;
    hasObject(name: string, type: ObjectType): boolean;
}
interface MapRenderable {
    getShroud?(): {isShrouded(tile: any, elevation: number): boolean} | undefined;
    terrainLayer?: any;
    overlayLayer?: any;
    smudgeLayer?: any;
}
interface ImageFinder {
    findByObjectArt(art: any): any;
}
interface Palettes {
    get(name: string): any;
}
interface Voxels {
}
interface VoxelAnims {
}
interface Theater {
    getPalette(paletteType: string, customPaletteName?: string): any;
    unitPalette: any;
    animPalette: any;
    isoPalette: any;
}
interface Camera {
}
interface Lighting {
}
interface LightingDirector {
}
interface DebugWireframes {
}
interface DebugText {
}
interface GameSpeed {
    value: number;
}
interface WorldSound {
}
interface Strings {
}
interface FlyerHelperOpt {
}
interface HiddenObjectsOpt {
}
interface VxlBuilderFactory {
}
interface BuildingImageDataCache {
}
interface Plugin {
}
interface RenderableEntity {
    registerPlugin(plugin: Plugin): void;
}

/**
 * Select the smoke candidates used to gate the legacy damage-smoke plugin.
 * A pre-resolved Ares selection owns precedence when present; vanilla keeps
 * using the existing DamageParticleSystems list.
 */
export function getDamageSmokeParticleSystems(
    rules: Pick<GameEntity["rules"], "damageParticleSystems" | "damageParticleSystemDefinitions" | "damageSmokeParticleSystemDefinitions" | "aresDamageParticles">,
): readonly any[] {
    return rules.aresDamageParticles?.damageSmokeParticleSystems ??
        rules.damageSmokeParticleSystemDefinitions ??
        rules.damageParticleSystemDefinitions ??
        rules.damageParticleSystems;
}

export function getDamageSparkParticleSystems(
    rules: Pick<GameEntity["rules"], "damageParticleSystems" | "damageSparksParticleSystemDefinitions" | "aresDamageParticles">,
): readonly any[] {
    return rules.aresDamageParticles?.damageSparksParticleSystems ??
        rules.damageSparksParticleSystemDefinitions ??
        rules.damageParticleSystems;
}

export class RenderableFactory {
    private localPlayer: LocalPlayer;
    private unitSelection: UnitSelection;
    private alliances: Alliances;
    private rules: Rules;
    private art: Art;
    private mapRenderable: MapRenderable | null;
    private imageFinder: ImageFinder;
    private palettes: Palettes;
    private voxels: Voxels;
    private voxelAnims: VoxelAnims;
    private theater: Theater;
    private camera: Camera;
    private lighting: Lighting;
    private lightingDirector: LightingDirector;
    private debugWireframes: DebugWireframes;
    private debugText: DebugText;
    private gameSpeed: GameSpeed;
    private worldSound: WorldSound | null;
    private strings: Strings;
    private flyerHelperOpt: FlyerHelperOpt;
    private hiddenObjectsOpt: HiddenObjectsOpt;
    private vxlBuilderFactory: VxlBuilderFactory;
    private buildingImageDataCache: BuildingImageDataCache;
    private useSpriteBatching: boolean;
    private useMeshInstancing: boolean;
    private bridgeImageCache: Map<any, any>;
    private hasWarheadAttachEffects: boolean;
    constructor(localPlayer: LocalPlayer, unitSelection: UnitSelection, alliances: Alliances, rules: Rules, art: Art, mapRenderable: MapRenderable | null, imageFinder: ImageFinder, palettes: Palettes, voxels: Voxels, voxelAnims: VoxelAnims, theater: Theater, camera: Camera, lighting: Lighting, lightingDirector: LightingDirector, debugWireframes: DebugWireframes, debugText: DebugText, gameSpeed: GameSpeed, worldSound: WorldSound | null, strings: Strings, flyerHelperOpt: FlyerHelperOpt, hiddenObjectsOpt: HiddenObjectsOpt, vxlBuilderFactory: VxlBuilderFactory, buildingImageDataCache: BuildingImageDataCache, useSpriteBatching: boolean = false, useMeshInstancing: boolean = false) {
        this.localPlayer = localPlayer;
        this.unitSelection = unitSelection;
        this.alliances = alliances;
        this.rules = rules;
        this.art = art;
        this.mapRenderable = mapRenderable;
        this.imageFinder = imageFinder;
        this.palettes = palettes;
        this.voxels = voxels;
        this.voxelAnims = voxelAnims;
        this.theater = theater;
        this.camera = camera;
        this.lighting = lighting;
        this.lightingDirector = lightingDirector;
        this.debugWireframes = debugWireframes;
        this.debugText = debugText;
        this.gameSpeed = gameSpeed;
        this.worldSound = worldSound;
        this.strings = strings;
        this.flyerHelperOpt = flyerHelperOpt;
        this.hiddenObjectsOpt = hiddenObjectsOpt;
        this.vxlBuilderFactory = vxlBuilderFactory;
        this.buildingImageDataCache = buildingImageDataCache;
        this.useSpriteBatching = useSpriteBatching;
        this.useMeshInstancing = useMeshInstancing;
        this.bridgeImageCache = new Map();
        this.hasWarheadAttachEffects = [...(this.rules.warheadRules?.values?.() ?? [])]
            .some((warhead) => warhead.aresAttachEffect !== undefined);
    }
    createTransientAnim(name: string, callback?: any, onFinished?: () => void): TransientAnim {
        const artObject = this.art.getObject(name, ObjectType.Animation);
        return new TransientAnim(name, artObject, { x: 0, y: 0 }, this.imageFinder, this.theater, this.camera, this.debugWireframes, this.gameSpeed, this.useSpriteBatching, callback, this.worldSound, onFinished);
    }
    createAnim(name: string, palette?: any): Anim {
        const artObject = this.art.getObject(name, ObjectType.Animation);
        return new Anim(name, artObject, { x: 0, y: 0 }, this.imageFinder as any, this.theater, this.camera, this.debugWireframes as any, this.gameSpeed as any, this.useSpriteBatching, undefined, this.worldSound as any, palette);
    }
    create(entity: GameEntity): RenderableEntity {
        let palette = this.theater.getPalette(entity.art.paletteType, entity.art.customPaletteName);
        const plugins: Plugin[] = [];
        if (entity.isAircraft() ||
            entity.isProjectile() ||
            entity.isDebris()) {
            plugins.push(new TrailerSmokePlugin(entity, this.art, this.theater, this.imageFinder, this.gameSpeed));
        }
        if (entity.isTechno()) {
            palette = palette.clone();
            const selectionModel = this.unitSelection.getOrCreateSelectionModel(entity);
            const pipOverlay = new PipOverlay(this.rules.general.paradrop, this.rules.audioVisual, entity as any, this.localPlayer, this.alliances, selectionModel, this.imageFinder, this.theater.unitPalette, this.camera as any, this.strings as any, this.flyerHelperOpt as any, this.hiddenObjectsOpt as any, this.debugText as any, (name: string) => this.createAnim(name), this.useSpriteBatching, this.useMeshInstancing, this.rules.general.enemyWrench);
            if (entity.isUnit()) {
                const moveSound = entity.rules.moveSound;
                if (moveSound && this.worldSound) {
                    plugins.push(new MoveSoundFxPlugin(entity as any, moveSound, this.worldSound));
                }
            }
            plugins.push(new ChronoSparkleFxPlugin(entity, this.rules.audioVisual.chronoSparkle1));
            // Antares `EMP.Sparkles`: a sparkle plays over a unit while it is
            // under the effects of an EMP. The type's own animation wins over
            // the global one.
            if (entity.empTrait) {
                const sparkleAnimation = resolveAresEmpSparkleAnimation(
                    (entity.rules as any).empSparkles,
                    this.rules.general?.empulseSparkles,
                );
                if (sparkleAnimation) {
                    plugins.push(new AresEmpSparklePlugin(entity, sparkleAnimation));
                }
            }
            // Antares `HasSpotlight`: the unit throws a cone of light that
            // uncovers what it shines on.
            if ((entity.rules as any)?.aresSpotlight?.enabled) {
                plugins.push(new AresSpotlightConePlugin(entity));
            }
            if (needsMindControlLinkPlugin(entity, this.rules.npatchEdition)) {
                plugins.push(new MindControlLinkPlugin(entity, selectionModel, this.alliances, this.localPlayer as any, this.rules.npatchEdition));
            }
            let renderable: RenderableEntity;
            if (entity.isBuilding()) {
                const animPalette = this.theater.animPalette;
                const isoPalette = this.theater.isoPalette;
                renderable = new Building(entity, selectionModel, this.rules, this.art, this.imageFinder, this.theater, this.voxels, this.voxelAnims, palette, animPalette, isoPalette, this.camera, this.lighting, this.debugWireframes, this.gameSpeed, this.vxlBuilderFactory, this.useSpriteBatching, new ShpAggregator(), this.buildingImageDataCache, pipOverlay, this.worldSound, AnimationType.BUILDUP);
                if (entity.psychicDetectorTrait) {
                    plugins.push(new PsychicDetectPlugin(entity, entity.psychicDetectorTrait, this.localPlayer as any, this.camera as any));
                }
            }
            else if (entity.isVehicle()) {
                renderable = new Vehicle(entity, this.rules, this.art, this.imageFinder, this.theater, this.voxels, this.voxelAnims, palette, this.camera, this.lighting, this.debugWireframes, this.gameSpeed, selectionModel, this.vxlBuilderFactory, this.useSpriteBatching, pipOverlay, this.worldSound);
                if (this.rules.npatchEdition === "extended-169" && entity.magnetizedTrait) {
                    plugins.push(new NpatchTractionLinkPlugin(entity, renderable as Vehicle, this.localPlayer,
                        () => this.mapRenderable?.getShroud?.()));
                }
                if (this.rules.audioVisual.bombParachute) {
                    plugins.push(new NpatchVehicleCanopyPlugin(entity, renderable as Vehicle, this.rules.audioVisual.bombParachute));
                }
                if (entity.rules.locomotor === LocomotorType.Ship ||
                    entity.rules.locomotor === LocomotorType.Hover) {
                    plugins.push(new ShipWakeTrailPlugin(entity, this.rules, this.art, this.theater, this.imageFinder, this.gameSpeed));
                }
                if (entity.harvesterTrait && this.mapRenderable) {
                    plugins.push(new HarvesterPlugin(entity, entity.harvesterTrait));
                }
                if (entity.disguiseTrait) {
                    plugins.push(new VehicleDisguisePlugin(entity, entity.disguiseTrait, this.localPlayer, this.alliances, renderable, this.art, this.imageFinder, this.theater, this.camera, this.lighting, this.gameSpeed, this.useSpriteBatching));
                }
            }
            else if (entity.isInfantry()) {
                renderable = new Infantry(entity, this.rules, this.art, this.imageFinder, this.theater, palette, this.camera, this.lighting, this.debugWireframes, this.gameSpeed, selectionModel, this.useSpriteBatching, this.useMeshInstancing, pipOverlay, this.worldSound);
                if (entity.disguiseTrait) {
                    plugins.push(new InfantryDisguisePlugin(entity, entity.disguiseTrait, this.localPlayer, this.alliances, renderable, this.art, this.gameSpeed));
                }
            }
            else if (entity.isAircraft()) {
                renderable = new Aircraft(entity as any, this.rules as any, this.voxels as any, this.voxelAnims as any, palette, this.lighting as any, this.debugWireframes as any, this.gameSpeed, selectionModel, this.vxlBuilderFactory as any, this.useSpriteBatching, pipOverlay, this.imageFinder, this.camera);
            }
            else {
                throw new Error("Unhandled game object type " + entity.type);
            }
            if (entity.veteranTrait && entity.isUnit()) {
                plugins.push(new AresPromotionFlashPlugin(entity, this.rules.audioVisual));
            }
            if (entity.mindControllableTrait && entity.isUnit()) {
                plugins.push(new DominatorControlAnimationPlugin(entity, renderable, this.rules.npatchEdition,
                    this.rules.combatDamage.controlledAnimationType));
            }
            const damageSmokeParticleSystems = getDamageSmokeParticleSystems(entity.rules);
            const damageSparkParticleSystems = getDamageSparkParticleSystems(entity.rules);
            if (damageSmokeParticleSystems.length ||
                (entity.rules.damageSparksEnabled && damageSparkParticleSystems.length)) {
                plugins.push(new DamageSmokePlugin(
                    entity,
                    this.art,
                    this.theater,
                    this.imageFinder,
                    this.gameSpeed,
                    damageSmokeParticleSystems,
                    this.rules.audioVisual.conditionYellow,
                    damageSparkParticleSystems,
                    entity.rules.damageSparksEnabled,
                    entity.rules.aresAntaresType?.smoke,
                ));
            }
            if (entity.tntChargeTrait) {
                plugins.push(new TntFxPlugin(entity as any, entity.tntChargeTrait, this.rules.combatDamage.ivanIconFlickerRate, renderable, this.imageFinder, this.art, this.alliances, this.localPlayer, this.worldSound, (name: string) => this.createAnim(name)));
            }
            if ((entity as any).aresAttachEffectTrait || this.hasWarheadAttachEffects) {
                plugins.push(new AresAttachEffectPlugin(entity, renderable));
            }
            plugins.push(new ObjectCloakPlugin(entity, this.localPlayer, this.alliances, renderable));
            plugins.forEach((plugin) => renderable.registerPlugin(plugin));
            return renderable;
        }
        if (entity.isTerrain()) {
            return new Terrain(entity, this.mapRenderable?.terrainLayer, this.imageFinder as any, palette, this.camera, this.lighting, this.debugWireframes, this.gameSpeed, this.useSpriteBatching) as any;
        }
        if (entity.isOverlay()) {
            return new Overlay(entity as any, this.rules as any, this.art, this.imageFinder as any, palette, this.camera, this.lighting as any, this.debugWireframes as any, this.bridgeImageCache, this.mapRenderable?.overlayLayer, this.useSpriteBatching) as any;
        }
        if (entity.isProjectile()) {
            const projectile = new Projectile(entity, this.rules, this.imageFinder, this.voxels, this.voxelAnims, this.theater, palette, this.palettes.get("palette.pal"), this.camera, this.gameSpeed, this.lighting, this.lightingDirector, this.vxlBuilderFactory, this.useSpriteBatching, this.useMeshInstancing);
            const attachedSystemName = (entity.rules as any).attachedSystem?.trim();
            const attachedSystem = attachedSystemName
                ? this.rules.aresParticleSystemRules?.get(attachedSystemName.toLocaleLowerCase("en-US"))
                : undefined;
            if (attachedSystem) {
                plugins.push(new AresAttachedSystemPlugin(
                    entity,
                    this.art,
                    this.theater,
                    this.imageFinder,
                    this.gameSpeed,
                    attachedSystem,
                ));
            }
            plugins.forEach((plugin) => projectile.registerPlugin(plugin));
            return projectile;
        }
        if (entity.isSmudge()) {
            return new Smudge(entity, this.imageFinder as any, palette, this.camera, this.lighting, this.debugWireframes, this.mapRenderable?.smudgeLayer) as any;
        }
        if (entity.isDebris()) {
            const debris = new Debris(entity as any, this.rules as any, this.imageFinder as any, this.voxels as any, this.voxelAnims, palette, this.camera, this.lighting as any, this.gameSpeed, this.vxlBuilderFactory as any, this.useSpriteBatching);
            plugins.forEach((plugin) => debris.registerPlugin(plugin as any));
            return debris;
        }
        throw new Error("Not implemented");
    }
}
