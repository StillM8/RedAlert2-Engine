import { CompositeDisposable } from '@/util/disposable/CompositeDisposable';
import { resolveNpatchPowerCue } from '@/extensions/npatch/PowerCues';
import { EventType } from '@/game/event/EventType';
import { BuildStatus } from '@/game/gameobject/BuildStatus';
import { SoundKey } from '@/engine/sound/SoundKey';
import { ChannelType } from '@/engine/sound/ChannelType';
import { SoundControl } from '@/engine/sound/SoundSpecs';
import { aiUiNames } from '@/game/gameopts/constants';
import { Coords } from '@/game/Coords';
import { PowerupType } from '@/game/type/PowerupType';
import { SuperWeaponType } from '@/game/type/SuperWeaponType';
import { RadarEventType } from '@/game/rules/general/RadarRules';
import { OrderType } from '@/game/order/OrderType';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import { OrderFeedbackType } from '@/game/order/OrderFeedbackType';
import { QueueType, QueueStatus } from '@/game/player/production/ProductionQueue';
import { VeteranLevel } from '@/game/gameobject/unit/VeteranLevel';
import { getAvailableBuildingSuperWeapon } from '@/game/gameobject/trait/SuperWeaponTrait';
import {
    resolveAresSuperWeaponMessageColor,
    resolveAresSuperWeaponEva,
    resolveAresSuperWeaponMessage,
} from '@/extensions/ares/AresSuperWeaponPresentation';

const detectedSuperWeaponEvaByType = new Map([
    [SuperWeaponType.MultiMissile, 'EVA_NuclearSiloDetected'],
    [SuperWeaponType.IronCurtain, 'EVA_IronCurtainDetected'],
    [SuperWeaponType.ChronoSphere, 'EVA_ChronosphereDetected'],
    [SuperWeaponType.LightningStorm, 'EVA_WeatherDeviceReady'],
    [SuperWeaponType.PsychicDominator, 'EVA_PsychicDominatorDetected'],
    [SuperWeaponType.GeneticConverter, 'EVA_GeneticMutatorDetected'],
]);

const superWeaponReadyEvaByType = new Map([
    [SuperWeaponType.MultiMissile, 'EVA_NuclearMissileReady'],
    [SuperWeaponType.IronCurtain, 'EVA_IronCurtainReady'],
    [SuperWeaponType.ChronoSphere, 'EVA_ChronosphereReady'],
    [SuperWeaponType.LightningStorm, 'EVA_LightningStormReady'],
    [SuperWeaponType.ParaDrop, 'EVA_ReinforcementsReady'],
    [SuperWeaponType.AmerParaDrop, 'EVA_ReinforcementsReady'],
    [SuperWeaponType.PsychicDominator, 'EVA_PsychicDominatorReady'],
    [SuperWeaponType.GeneticConverter, 'EVA_GeneticMutatorReady'],
    [SuperWeaponType.ForceShield, 'EVA_ForceShieldReady'],
    [SuperWeaponType.PsychicReveal, 'EVA_PsychicRevealReady'],
    [SuperWeaponType.SpyPlane, 'EVA_SpyPlaneReady'],
]);

const superWeaponActivateEvaByType = new Map([
    [SuperWeaponType.MultiMissile, 'EVA_NuclearMissileLaunched'],
    [SuperWeaponType.IronCurtain, 'EVA_IronCurtainActivated'],
    [SuperWeaponType.ChronoSphere, 'EVA_ChronosphereActivated'],
    [SuperWeaponType.LightningStorm, 'EVA_LightningStormCreated'],
    [SuperWeaponType.PsychicDominator, 'EVA_PsychicDominatorActivated'],
    [SuperWeaponType.GeneticConverter, 'EVA_GeneticMutatorActivated'],
    [SuperWeaponType.ForceShield, 'EVA_ForceShieldActivated'],
]);

const superWeaponActivateSoundByType = new Map([
    [SuperWeaponType.MultiMissile, SoundKey.DigSound],
]);

const superWeaponActivateMessageByType = new Map([
    [SuperWeaponType.LightningStorm, 'TXT_LIGHTNING_STORM_APPROACHING'],
]);

const crateSoundByType = new Map([
    [PowerupType.Veteran, SoundKey.CratePromoteSound],
    [PowerupType.Money, SoundKey.CrateMoneySound],
    [PowerupType.Reveal, SoundKey.CrateRevealSound],
    [PowerupType.Firepower, SoundKey.CrateFireSound],
    [PowerupType.Armor, SoundKey.CrateArmourSound],
    [PowerupType.Speed, SoundKey.CrateSpeedSound],
    [PowerupType.Unit, SoundKey.CrateUnitSound],
]);

const crateEvaByType = new Map([
    [PowerupType.Armor, 'EVA_UnitArmorUpgraded'],
    [PowerupType.Firepower, 'EVA_UnitFirePowerUpgraded'],
    [PowerupType.Speed, 'EVA_UnitSpeedUpgraded'],
]);

export class SoundHandler {
    private lastAvailableObjectNames: string[] = [];
    private lastQueueStatuses = new Map();
    private lastAvailableNames?: Set<string>;
    private triggerSoundHandles = new Map();
    private disposables = new CompositeDisposable();
    private lastFeedbackTime?: number;
    private weaponLoopHandles = new Map<any, { handle: any; soundName: string }>();
    // Report -> is it a Loop/Ambient spec. getSoundSpec() is not memoised and
    // console.warn()s for every report with no sound.ini section (e.g.
    // GuardianGIDeployedAttack, SILENCER, JUMPJET1), so resolving it per shot
    // on the hottest event in the game is a real cost on device.
    private loopingReportCache = new Map<string, boolean>();
    // sound.ini caps GattlingGunAttackLoop1/2/3 at Limit=2 each; anything past
    // ~6 loops is hard-muted by WorldSound yet still schedules audio forever.
    private static readonly MAX_WEAPON_LOOPS = 6;
    private weaponLoopTimer?: ReturnType<typeof setInterval>;
    constructor(private game: any, private worldSound: any, private eva: any, private sound: any, private gameEvents: any, private messageList: any, private strings: any, private player: any) { }
    init(): void {
        this.disposables.add(this.gameEvents.subscribe((event: any) => this.handleGameEvent(event)));
        // Looping weapon reports (gattling) have no cease-fire event; poll the
        // shooter's sim state to spin the loop down when firing stops.
        this.weaponLoopTimer = setInterval(() => this.updateWeaponLoops(), 100);
    }
    dispose(): void {
        this.disposables.dispose();
        if (this.weaponLoopTimer !== undefined) {
            clearInterval(this.weaponLoopTimer);
            this.weaponLoopTimer = undefined;
        }
        for (const [, loop] of this.weaponLoopHandles) {
            loop.handle.stop();
        }
        this.weaponLoopHandles.clear();
    }
    private handleGameEvent(event: any): void {
        switch (event.type) {
            case EventType.Cheer:
                this.sound.play(SoundKey.CheerSound, ChannelType.Effect);
                break;
            case EventType.UnitDeployUndeploy:
                const isUndeploy = event.deployType === 'undeploy';
                const unit = event.unit;
                const deploySound = event.soundOverride !== undefined ? event.soundOverride :
                    (isUndeploy ? unit.rules.undeploySound : unit.rules.deploySound);
                if (deploySound) {
                    this.worldSound.playEffect(deploySound, unit, unit.owner);
                }
                break;
            case EventType.WeaponFire:
                this.handleWeaponFireSound(event);
                break;
            case EventType.AresIvanBombAttach:
                this.handleAresIvanBombAttachSound(event);
                break;
            case EventType.PrismSupportBeam:
                this.handlePrismSupportBeamSound(event);
                break;
            case EventType.AresBountyAward:
                this.handleAresBountyAwardEvent(event);
                break;
            case EventType.AresSilosNeeded:
                this.handleAresSilosNeededMessage(event);
                break;
            case EventType.TriggerText: {
                // Phobos action 503 formats an integer, not a CSF label named "0" or "-1".
                if (typeof event.integerValue === "number" && Number.isInteger(event.integerValue) &&
                    event.integerValue >= -2147483648 && event.integerValue <= 2147483647) {
                    this.messageList.addSystemMessage(String(event.integerValue), this.player ?? "grey");
                    break;
                }
                // Scenario action 11 names a CSF entry. Use the active profile's translations.
                const label = typeof event.label === "string" ? event.label.trim() : "";
                if (label) this.messageList.addSystemMessage(this.strings.get(label), this.player ?? "grey");
                break;
            }
            case EventType.TriggerEva:
                // Trigger/script "play speech" actions (including Ares
                // restored triggers) reference an EVA dialog name; route it
                // through the side-appropriate EVA voice table.
                // Owner-scoped events are presentation for that player's HUD
                // only; every lockstep client simulates the same event stream.
                if (event.soundId && (event.owner === undefined || event.owner === this.player)) {
                    const soundIds: readonly string[] = event.soundIds ?? [event.soundId];
                    if (soundIds.length > 1) {
                        this.eva.playSequence(soundIds, event.queue);
                    }
                    else {
                        this.eva.play(event.soundId, event.queue);
                    }
                }
                break;
            case EventType.TriggerSoundFx:
                if (event.soundId && event.tile) {
                    this.worldSound.playEffect(
                        event.soundId,
                        Coords.tile3dToWorld(event.tile.rx, event.tile.ry, event.tile.z ?? 0),
                    );
                }
                break;
            case EventType.InflictDamage:
                this.handleDamageSound(event);
                break;
            case EventType.AresEmpStateChange: {
                // F03: only the true legacy pulse's actual applied transition,
                // not the generic timer, canonical EMP or a restored snapshot.
                const target = event.target;
                if (event.npatchLegacyCue === true && target?.isVehicle?.() &&
                    target.zone === ZoneType.Ground && !target.rules?.naval &&
                    !target.robotControlTrait && !target.aresPoweredByTrait &&
                    !target.operatorTrait && target.empTrait?.isDeactivated?.() === event.underEMP) {
                    const cue = resolveNpatchPowerCue(this.game, target, event.underEMP ? "ActivateSound" : "DeactivateSound");
                    if (cue) this.worldSound.playEffect(cue, target, target.owner);
                }
                break;
            }
            case EventType.NpatchRobotPowerCue: {
                const target = event.target;
                if (target?.isVehicle?.() && target.zone === ZoneType.Ground && !target.rules?.naval &&
                    target.robotControlTrait?.isOffline?.() === event.offline &&
                    !target.empTrait?.isUnderEMP?.() && !target.aresPoweredByTrait &&
                    !target.operatorTrait && !target.magnetizedTrait?.isActive?.() &&
                    !target.parasiteableTrait?.isParalyzed?.()) {
                    const cue = resolveNpatchPowerCue(this.game, target, event.offline ? "DeactivateSound" : "ActivateSound");
                    if (cue) this.worldSound.playEffect(cue, target, target.owner);
                }
                break;
            }
            case EventType.NpatchMindCleared: {
                const sound = this.game.rules.audioVisual.mindClearedSound;
                if (sound && this.game.rules.npatchEdition === "extended-169" && this.player && !this.player.isObserver &&
                    (event.controllerOwner === this.player || event.subjectOwner === this.player)) {
                    this.sound.play(sound, ChannelType.Effect);
                }
                break;
            }
            case EventType.ObjectCloakChange:
                this.handleObjectCloakChangeSound(event);
                break;
            case EventType.RadarEvent:
                this.handleRadarEventSound(event);
                break;
            case EventType.SuperWeaponReady:
                this.handleSuperWeaponReadySound(event);
                break;
            case EventType.SuperWeaponActivate:
                this.handleSuperWeaponActivateSound(event);
                break;
            case EventType.AresSuperWeaponEffect:
                this.handleAresSuperWeaponEffectSound(event);
                break;
            case EventType.AresSuperWeaponMessage:
                this.handleAresSuperWeaponMessageEvent(event);
                break;
            case EventType.LightningStormManifest:
                this.handleLightningStormManifestSound(event);
                break;
            case EventType.WarheadDetonate:
                this.handleWarheadDetonateSound(event);
                break;
            case EventType.ObjectDestroy:
                this.handleObjectDestroySound(event);
                const destroyedLoop = this.weaponLoopHandles.get(event.target);
                if (destroyedLoop) {
                    destroyedLoop.handle.stop();
                    this.weaponLoopHandles.delete(event.target);
                }
                break;
            case EventType.BuildStatusChange:
                // #169 B73: begin retiring the firing report when the cannon
                // enters pack-down, not at eventual removal or the next
                // presentation timer. Only its own active loop is affected.
                if (this.game.rules?.npatchEdition === "extended-169" &&
                    event.status === BuildStatus.BuildDown &&
                    event.target?.isBuilding?.() && event.target.rules?.isGattling) {
                    const loop = this.weaponLoopHandles.get(event.target);
                    if (loop) {
                        loop.handle.stop();
                        this.weaponLoopHandles.delete(event.target);
                    }
                }
                break;
            case EventType.ObjectSell:
                this.handlePhobosObjectSellSound(event);
                break;
            case EventType.ObjectSpawn:
                this.handleObjectSpawnSound(event);
                break;
            case EventType.BuildingPlace:
                this.handleBuildingPlaceSound(event);
                break;
            case EventType.PlayerDefeated:
                this.handlePlayerDefeatedSound(event);
                break;
            case EventType.UnitPromote:
                this.handleUnitPromoteSound(event);
                break;
            case EventType.CratePickup:
                this.handleCratePickupSound(event);
                break;
            case EventType.FactoryProduceUnit:
                if (this.handlePhobosCreatedVoice(event)) break;
                this.handleNpatchCloningSound(event);
                if (event.unit?.owner === this.player) {
                    this.eva.play('EVA_UnitReady');
                }
                break;
            case EventType.BuildingCapture:
                this.handleBuildingCaptureEvent(event);
                break;
            case EventType.PowerLow:
                if (event.target === this.player) {
                    this.eva.play('EVA_LowPower');
                }
                break;
            default:
                break;
        }
    }
    /**
     * Called by CombatantUi whenever the buildable set may have changed;
     * announces newly unlocked tech.
     */
    handleAvailableObjectsUpdate(availableObjects: any[]): void {
        const names = new Set<string>(availableObjects.map((obj: any) => obj.name));
        const previous = this.lastAvailableNames;
        this.lastAvailableNames = names;
        if (!previous) {
            return;
        }
        for (const name of names) {
            if (!previous.has(name)) {
                this.eva.play('EVA_NewConstructionOptions');
                break;
            }
        }
    }
    /** Called by CombatantUi on production queue updates. */
    handleProductionQueueUpdate(queue: any): void {
        const previousStatus = this.lastQueueStatuses.get(queue.type);
        this.lastQueueStatuses.set(queue.type, queue.status);
        if (previousStatus === queue.status) {
            return;
        }
        if (queue.status === QueueStatus.Ready &&
            (queue.type === QueueType.Structures || queue.type === QueueType.Armory)) {
            this.eva.play('EVA_ConstructionComplete');
        }
        else if (queue.status === QueueStatus.OnHold) {
            this.eva.play('EVA_OnHold');
        }
    }
    private handleWeaponFireSound(event: any): void {
        const weapon = event.weapon;
        const gameObject = event.gameObject;
        if (!weapon.rules.report?.length) {
            return;
        }
        const volume = weapon.warhead.rules.electricAssault ? 0.25 : 1;
        const soundIndex = Math.floor(Math.random() * weapon.rules.report.length);
        const soundName = weapon.rules.report[soundIndex];
        let isLoop = this.loopingReportCache.get(soundName);
        if (isLoop === undefined) {
            const spec = this.sound.getSoundSpec?.(soundName);
            isLoop = !!spec && (spec.control.has(SoundControl.Loop) || spec.control.has(SoundControl.Ambient));
            this.loopingReportCache.set(soundName, isLoop);
        }
        if (!isLoop) {
            this.worldSound.playEffect(soundName, gameObject.position.worldPosition, gameObject.owner, volume);
            return;
        }
        // Looping report (gattling GattlingGunAttackLoop*): keep exactly one
        // loop per shooter instead of stacking a new infinite loop per shot.
        const existing = this.weaponLoopHandles.get(gameObject);
        if (existing) {
            if (existing.handle.isPlaying() && weapon.rules.report.includes(existing.soundName)) {
                return; // same gattling stage still firing: let the loop run
            }
            existing.handle.stop(); // stage changed: retire the old loop (plays its decay tail)
            this.weaponLoopHandles.delete(gameObject);
        }
        // Refuse to open more loops than can physically be audible.
        if (this.weaponLoopHandles.size >= SoundHandler.MAX_WEAPON_LOOPS) {
            return;
        }
        // Pass the game object itself so the loop follows the shooter and is
        // auto-stopped by WorldSound.handleObjectRemoved on death/removal.
        const handle = this.worldSound.playEffect(soundName, gameObject, gameObject.owner, volume);
        if (handle) {
            this.weaponLoopHandles.set(gameObject, { handle, soundName });
        }
    }
    /**
     * Antares `Message.Capture` and `LostEvaEvent`: when a building changes
     * hands, the losing side hears the authored EVA event and the capturing
     * side sees the authored message.
     *
     * Antares plays the EVA for the house that lost the building and prints
     * the capture message for the house that took it.
     */
    private handleBuildingCaptureEvent(event: any): void {
        const building = event?.target;
        if (!building?.isBuilding?.()) {
            return;
        }
        const newOwner = building.owner;
        const oldOwner = event?.oldOwner;
        const rules = building.rules?.aresBuilding;
        if (!rules) {
            return;
        }
        if (oldOwner && oldOwner === this.player) {
            if (rules.lostEvaEvent) {
                this.eva.play(rules.lostEvaEvent);
            }
            if (rules.messageLost) {
                this.messageList.addSystemMessage(rules.messageLost, this.player);
            }
        }
        if (newOwner && newOwner === this.player) {
            if (rules.messageCapture) {
                this.messageList.addSystemMessage(rules.messageCapture, this.player);
            }
        }
    }
    private handleAresBountyAwardEvent(event: any): void {
        // Ares Bounty.Display surfaces the signed credit award as a combat
        // message. Retail shows floating text at the victim; the shared HUD
        // message channel is this engine's equivalent presentation path.
        // Awards keep the killer's house color, matching the shared-world
        // presentation of superweapon messages.
        const amount = event.amount as number;
        if (!amount) return;
        const killerColor: string | { color: { asHexString(): string } } =
            event.player?.color ?? event.player ?? 'grey';
        const label = amount > 0 ? 'TXT_BOUNTY_RECEIVED' : 'TXT_BOUNTY_LOST';
        const text = this.strings.has?.(label)
            ? this.strings.get(label, String(Math.abs(amount)))
            : `${amount > 0 ? '+' : ''}${amount}`;
        this.messageList.addSystemMessage(text, killerColor);
    }
    /**
     * Antares `Message.SilosNeeded`.
     *
     * The house is told about its missing Silo through the shared HUD
     * message channel and the standard EVA line.
     */
    private handleAresSilosNeededMessage(event: any): void {
        if (event.owner !== this.player) return;
        if (event.message) {
            this.messageList.addSystemMessage(event.message, this.player ?? 'grey');
        }
        this.eva.play('EVA_SilosNeeded');
    }
    private handleAresIvanBombAttachSound(event: any): void {        if (!event.soundName || !event.target?.position?.worldPosition) return;
        this.worldSound.playEffect(
            event.soundName,
            event.target.position.worldPosition,
            event.player,
        );
    }
    private handlePrismSupportBeamSound(event: any): void {
        const soundName = event.profile?.report?.[0];
        if (!soundName || !event.source?.position?.worldPosition) return;
        this.worldSound.playEffect(soundName, event.source, event.source.owner);
    }
    /** Stop looping weapon reports whose shooter is gone or disengaged. */
    private updateWeaponLoops(): void {
        for (const [gameObject, loop] of this.weaponLoopHandles) {
            if (!loop.handle.isPlaying()) {
                this.weaponLoopHandles.delete(gameObject);
                continue;
            }
            // Mirror GattlingTrait's engagement predicate.
            const attackTrait = gameObject.attackTrait;
            const currentTask = gameObject.unitOrderTrait?.getCurrentTask?.();
            const engaged = !gameObject.isDestroyed &&
                !gameObject.isCrashing &&
                !!attackTrait &&
                !attackTrait.isDisabled() &&
                ((!!currentTask && (currentTask as any)[Symbol.for("ra2.isAttackTask")] === true) ||
                    !attackTrait.isIdle() ||
                    !!attackTrait.opportunityFireTask);
            if (!engaged) {
                loop.handle.stop(); // AudioLoop.stop() plays the spin-down (decay) sound
                this.weaponLoopHandles.delete(gameObject);
            }
        }
    }
    private handleDamageSound(event: any): void {
        if (event.target.isBuilding() && !event.target.wallTrait) {
            const rules = this.game.rules.audioVisual;
            const redThreshold = 100 * rules.conditionRed;
            const yellowThreshold = 100 * rules.conditionYellow;
            // #169 B65: use the actual emitted transition. Reconstructing the
            // previous percentage (current + nominal damage) rounds some
            // exact-half hits above the threshold and misreads clamped lethal
            // damage as another crossing. The damage event already contains
            // both percentages used by the health display.
            const exact = this.game.rules.npatchEdition === "extended-169";
            const health = exact ? event.currentHealth : event.target.healthTrait.health;
            const previous = exact ? event.prevHealth :
                health + (event.damageHitPoints / event.target.healthTrait.maxHitPoints) * 100;
            if ((health <= yellowThreshold && yellowThreshold < previous) ||
                (health <= redThreshold && redThreshold < previous)) {
                this.worldSound.playEffect(SoundKey.BuildingDamageSound, event.target, event.target.owner);
            }
        }
    }
    private handleObjectCloakChangeSound(event: any): void {
        const target = event.target;
        if (!target || !target.cloakableTrait) {
            return;
        }
        const trait = target.cloakableTrait;
        const isCloaked = trait.isCloaked?.() === true;
        // Antares plays the cloak sound when the unit cloaks and the decloak
        // sound when it decloaks. The per-type CloakSound/DecloakSound
        // override the global [AudioVisual] values.
        const audioVisual = this.game.rules.audioVisual;
        const cloakSound = trait.getCloakSound?.() || audioVisual.cloakSound;
        const decloakSound = trait.getDecloakSound?.() || audioVisual.decloakSound || audioVisual.cloakSound;
        const sound = isCloaked ? cloakSound : decloakSound;
        if (!sound) {
            return;
        }
        this.worldSound.playEffect(sound, target, target.owner);
    }
    private handleRadarEventSound(event: any): void {
        if (event.radarEventType === RadarEventType.BaseUnderAttack || event.radarEventType === 'BaseUnderAttack') {
            if (event.target === this.player) {
                this.eva.play('EVA_OurBaseIsUnderAttack');
                this.sound.play(SoundKey.BaseUnderAttackSound, ChannelType.Effect);
            }
            else if (this.player && this.game.alliances.areAllied(this.player, event.target)) {
                this.eva.play('EVA_OurAllyIsUnderAttack');
                this.sound.play(SoundKey.BaseUnderAttackSound, ChannelType.Effect);
            }
        }
        else if (event.radarEventType === RadarEventType.HarvesterUnderAttack || event.radarEventType === 'HarvesterUnderAttack') {
            if (event.target === this.player) {
                this.eva.play('EVA_OreMinerUnderAttack');
            }
        }
        else if ((event.radarEventType === RadarEventType.EnemyObjectSensed || event.radarEventType === 'EnemyObjectSensed') && event.target === this.player) {
            const building = this.game.map.getGroundObjectsOnTile(event.tile).find((object: any) => object.isBuilding() && object.superWeaponTrait);
            const superWeapon = getAvailableBuildingSuperWeapon(building)?.superWeapon;
            const ares = event.metadata?.superWeaponRules?.ares ?? superWeapon?.rules?.ares;
            const customEva = ares
                ? resolveAresSuperWeaponEva(ares, "detected")
                : undefined;
            const eva = customEva !== undefined
                ? customEva ?? undefined
                : detectedSuperWeaponEvaByType.get(superWeapon?.rules?.type);
            if (eva) {
                this.eva.play(eva);
            }
            if (ares) {
                this.showAresSuperWeaponMessage(ares, "detected", event.metadata?.superWeaponOwner ?? superWeapon?.owner);
            }
        }
    }
    private handleSuperWeaponReadySound(event: any): void {
        const owner = event.target?.owner;
        if (owner === this.player) {
            const ares = event.target.rules?.ares;
            const customEva = ares
                ? resolveAresSuperWeaponEva(ares, "ready")
                : undefined;
            const eva = customEva !== undefined
                ? customEva ?? undefined
                : event.target.rules?.type !== undefined
                    ? superWeaponReadyEvaByType.get(event.target.rules.type)
                    : undefined;
            if (eva) {
                this.eva.play(eva);
            }
            if (ares) {
                this.showAresSuperWeaponMessage(ares, "ready", owner, true);
            }
        }
    }
    private handleSuperWeaponActivateSound(event: any): void {
        const ares = event.rules?.ares;
        if (!event.noSfxWarning) {
            const customEva = ares
                ? resolveAresSuperWeaponEva(ares, "activated")
                : undefined;
            const eva = customEva !== undefined
                ? customEva ?? undefined
                : superWeaponActivateEvaByType.get(event.target);
            if (eva) {
                this.eva.play(eva, true);
            }
            const sound = superWeaponActivateSoundByType.get(event.target);
            if (sound) {
                this.worldSound.playEffect(sound, Coords.tile3dToWorld(event.atTile.rx, event.atTile.ry, event.atTile.z), event.owner);
            }
            const activationSound = ares?.swActivationSound;
            if (activationSound && event.atTile) {
                this.worldSound.playEffect(
                    activationSound,
                    Coords.tile3dToWorld(event.atTile.rx, event.atTile.ry, event.atTile.z),
                    event.owner,
                );
            }
        }
        if (ares) {
            this.showAresSuperWeaponMessage(ares, "launch", event.owner);
        }
        const message = superWeaponActivateMessageByType.get(event.target);
        if (message) {
            this.messageList.addSystemMessage(this.strings.get(message), this.player ?? 'grey');
        }
    }
    private handleAresSuperWeaponEffectSound(event: any): void {
        const ares = event.rules?.ares;
        if (ares) {
            this.showAresSuperWeaponMessage(ares, "activate", event.owner);
        }
        if (event.noSfxWarning || !event.atTile) return;
        const sound = ares?.swSound;
        if (!sound) return;
        this.worldSound.playEffect(
            sound,
            Coords.tile3dToWorld(event.atTile.rx, event.atTile.ry, event.atTile.z ?? 0),
            event.owner,
        );
    }
    private showAresSuperWeaponMessage(
        rules: any,
        stage: "detected" | "ready" | "launch" | "activate" | "abort" | "insufficientFunds" | "cannotFire",
        owner: any,
        ownerOnly = false,
    ): void {
        if (ownerOnly && owner !== this.player) return;
        const label = resolveAresSuperWeaponMessage(rules, stage);
        if (!label) return;
        const colorOrPlayer = resolveAresSuperWeaponMessageColor(
            rules,
            owner,
            this.player ?? "grey",
        );
        this.messageList.addSystemMessage(this.strings.get(label), colorOrPlayer);
    }
    private handleAresSuperWeaponMessageEvent(event: any): void {
        // Ares failure messages are addressed to the firing house only.  The
        // simulation event is still shared so non-audio hosts can consume the
        // same authored message without duplicating launch validation.
        if (event.owner !== this.player) return;
        const rules = event.rules?.ares ?? event.rules;
        // The impatient line and the select-target prompt are EVA only: they
        // have no CSF message of their own.
        if (event.stage === "impatient" || event.stage === "selectTarget") {
            const eva = resolveAresSuperWeaponEva(rules, event.stage);
            if (eva) {
                this.eva.play(eva);
            }
            return;
        }
        this.showAresSuperWeaponMessage(rules, event.stage, event.owner, true);
        // Ares pairs the insufficient-funds refusal with an EVA line, so the
        // player is told why the launch did not happen.
        if (event.stage === "insufficientFunds") {
            const eva = resolveAresSuperWeaponEva(rules, "insufficientFunds");
            if (eva) {
                this.eva.play(eva);
            }
        }
    }
    private handleLightningStormManifestSound(event: any): void {
        this.messageList.addSystemMessage(this.strings.get('TXT_LIGHTNING_STORM'), this.player ?? 'grey');
        this.worldSound.playEffect(SoundKey.StormSound, Coords.tile3dToWorld(event.target.rx, event.target.ry, event.target.z));
    }
    private handleWarheadDetonateSound(event: any): void {
        if (event.isLightningStrike) {
            const sounds: readonly string[] | undefined = this.game.rules?.npatchEdition === "extended-169"
                ? event.npatchLightningSounds : undefined;
            // Cosmetic selection never consumes the authoritative game's PRNG.
            const name = sounds?.length
                ? sounds[sounds.length === 1 ? 0 : Math.floor(Math.random() * sounds.length)]
                : SoundKey.LightningSounds;
            this.worldSound.playEffect(name, event.position);
        }
    }
    private handleObjectDestroySound(event: any): void {
        const target = event.target;
        // Antares `DieSound.Override`/`VoiceDie.Override`: the warhead that
        // killed the object may replace its death sound and its death voice.
        // The killing weapon is carried either as the weapon object or as the
        // weapon rules, depending on the call path.
        const killingWeapon = event.attackerInfo?.weapon as any;
        const killingWarhead = killingWeapon?.warhead ?? killingWeapon;
        const extension = killingWarhead?.rules?.aresExtension;
        const dieSoundOverride = extension?.dieSoundOverride;
        const voiceDieOverride = extension?.voiceDieOverride;
        const unitLostSuppress = extension?.unitLostSuppress === true;
        let sound: string | undefined;
        if (target.isTechno()) {
            sound = dieSoundOverride ?? target.rules.dieSound;
            if (!sound && target.isBuilding()) {
                sound = SoundKey.BuildingDieSound as any;
            }
        } else if (this.game.rules?.phobosEdition === "0.4.0.2" &&
            this.game.rules?.npatchEdition === "none" && target.isTerrain() &&
            target.isSpawned === true && target.isDestroyed === true &&
            target.healthTrait?.getHitPoints() === 0 &&
            event.attackerInfo?.ordinaryProjectileImpact === true &&
            event.attackerInfo?.obj?.isTechno?.() === true &&
            Number.isFinite(killingWeapon?.rules?.damage) && killingWeapon.rules.damage > 0 &&
            killingWeapon?.warhead?.rules?.cellSpread === 0 &&
            !killingWeapon.warhead.rules.temporal && !target.rules.isAnimated) {
            // Phobos TerrainTypeExt::PlayDestroyEffects emits a spatial sound
            // at immediate terrain death. Authored crumble/flammable routes
            // are not immediate-death parity; leave them unqualified. Do not
            // create an animation or mutate any game object/state here.
            const ini = target.rules.ini;
            const ordinaryFlag = (key: string) => {
                const raw = ini?.get(key);
                return raw === undefined || (typeof raw === "string" && /^(?:|no|false|0)$/i.test(raw.trim()));
            };
            const cue = ini?.getString("DestroySound")?.trim();
            if (ordinaryFlag("HasCrumblingFrames") && ordinaryFlag("IsFlammable") &&
                cue && !/^(?:none|<none>)$/i.test(cue)) {
                sound = cue;
            }
        }
        if (sound) {
            this.worldSound.playEffect(sound, target.position.worldPosition, target.owner);
        }
        if (voiceDieOverride) {
            this.eva.play(voiceDieOverride);
        }
        // Antares `UnitLost.Suppress`: the "unit lost" line stays silent.
        if (!unitLostSuppress && target.isUnit() && !target.rules.spawned && target.owner === this.player) {
            // Ares `EVA.Lost`: the type names the line it plays when it is
            // lost, instead of the retail "unit lost" line.
            this.eva.play(target.rules.evaLost ?? 'EVA_UnitLost');
        }
    }
    /** #169 B03 restores the ordinary Cloning Vats' authored creation
     * sound, at the actual successful free-clone source. Neither the paid
     * factory nor the AudioVisual default is the source of this cue. */
    private handleNpatchCloningSound(event:any):void {
        if(this.game.rules?.npatchEdition!=="extended-169"||event.paid!==false)return;
        const source=event.cloningSource,unit=event.target;
        if(!source?.isBuilding?.()||source.rules?.cloning!==true||source.factoryTrait?.isCloningVats!==true||
            !source.isSpawned||source.isDestroyed||!unit?.isInfantry?.()||!unit.isSpawned||
            !unit.owner||source.owner!==unit.owner)return;
        const name=source.rules.ini?.getString("CreateUnitSound")?.trim();
        if(!name||/^(?:none|<none>)$/i.test(name))return;
        this.worldSound.playEffect(name,source,source.owner);
    }
    /** Qualified Phobos paid factory delivery, not a generic ObjectSpawn.
     * The actual FactoryProduceUnitEvent carries target; leave the preexisting
     * unqualified/default announcement path alone. */
    private handlePhobosCreatedVoice(event:any):boolean {
        if(this.game.rules?.phobosEdition!=="0.4.0.2"||event.paid!==true)return false;
        const unit=event.target;
        if(!(unit?.isInfantry?.()||unit?.isVehicle?.()))return false;
        const name=unit?.rules?.ini?.getString("VoiceCreated")?.trim();
        if(!name||/^(?:none|<none>)$/i.test(name)||!unit.owner)return false;
        if(this.game.rules.audioVisual?.isVoiceCreatedGlobal||unit.owner===this.player)
            this.sound.play(name,ChannelType.Effect);
        return true;
    }
    /** Phobos sale audio belongs to the selling player, not the map location. */
    private handlePhobosObjectSellSound(event: any): void {
        const target = event.target;
        if (this.game.rules?.phobosEdition !== "0.4.0.2" || !target ||
            target.owner !== this.player || !(target.isBuilding() || target.isVehicle())) return;
        const ini = target.rules.ini;
        const sound = ini?.getString("SellSound")?.trim() || SoundKey.SellSound;
        const eva = ini?.getString("EVA.Sold")?.trim() ||
            (target.isBuilding() ? "EVA_StructureSold" : "EVA_UnitSold");
        this.sound.play(sound, ChannelType.Effect);
        this.eva.play(eva);
    }
    private handleObjectSpawnSound(event: any): void {
        const gameObject = event.gameObject;
        if (gameObject.isTechno() && gameObject.rules.createSound) {
            this.worldSound.playEffect(gameObject.rules.createSound, gameObject, gameObject.owner);
        }
    }
    private handleBuildingPlaceSound(event: any): void {
        const building = event.target;
        this.worldSound.playEffect(building.rules.slamSound || SoundKey.BuildingSlam, building, building.owner);
    }
    private handlePlayerDefeatedSound(event: any): void {
        const player = event.target;
        if (player === this.player && !this.player.isObserver) {
            return;
        }
        if (!player.resigned) {
            const playerName = player.isAi
                ? this.strings.get(aiUiNames.get(player.aiDifficulty) ?? 'GUI:AIDummy')
                : player.name;
            this.eva.play(player !== this.player ? 'EVA_PlayerDefeated' : 'EVA_YouHaveLost');
            this.messageList.addSystemMessage(this.strings.get('TXT_PLAYER_DEFEATED', playerName), player);
        }
    }
    private handleUnitPromoteSound(event: any): void {
        if (event.target.owner === this.player) {
            // Ares promotes the passengers of a transport silently: they
            // change rank, but the transport's owner is the one who earned
            // the promotion, so the passengers get no announcement.
            if (event.silent === true) {
                return;
            }
            const level = event.level ?? event.target.veteranLevel;
            const isElite = level === VeteranLevel.Elite || level === 2;
            // Ares per-type overrides fall back to the global [AudioVisual]
            // sounds, and the EVA override falls back to EVA_UnitPromoted.
            const sound = isElite
                ? (event.target.rules?.promoteEliteSound ?? SoundKey.UpgradeEliteSound)
                : (event.target.rules?.promoteVeteranSound ?? SoundKey.UpgradeVeteranSound);
            this.sound.play(sound, ChannelType.Effect);
            const eva = isElite
                ? event.target.rules?.evaElitePromoted
                : event.target.rules?.evaVeteranPromoted;
            this.eva.play(eva ?? 'EVA_UnitPromoted', true);
        }
    }
    private handleCratePickupSound(event: any): void {
        const crateType = event.target?.type;
        let sound = crateSoundByType.get(crateType);
        if (!sound && crateType === PowerupType.HealBase) {
            sound = this.game.rules.crateRules.healCrateSound;
        }
        const eva = crateEvaByType.get(crateType);
        const isHostilePickup = this.player &&
            !this.player.isObserver &&
            event.player !== this.player &&
            !this.game.alliances.areAllied(event.player, this.player);
        if (isHostilePickup) {
            return;
        }
        if (sound) {
            const position = Coords.tile3dToWorld(event.tile.rx, event.tile.ry, event.tile.z);
            this.worldSound.playEffect(sound, position, event.player);
        }
        if (eva) {
            this.eva.play(eva);
        }
    }
    /** #169 B40. Resolve the winning unit's ordinary direct body order, not
     * whichever selected unit happens to come first. This reads the same
     * selection as the attack task without changing orders or weapon state. */
    private directAttackVoice(unit: any, orderType: OrderType, target: any): string | undefined {
        const rules = unit.rules;
        // #169 B27: direct IFV repair uses an AttackOrder, not the infantry
        // RepairOrder that the feedback switch already handles. Use the
        // actual selected negative-damage slot of a boarded engineer.
        if (this.game.rules?.npatchEdition === "extended-169" && orderType === OrderType.Attack &&
            unit.owner === this.player && unit.isVehicle?.() && unit.zone === ZoneType.Ground &&
            unit.gunnerTrait && target?.obj?.isVehicle?.() && target.obj.zone === ZoneType.Ground) {
            const passenger = unit.transportTrait?.units[0];
            const selected = unit.attackTrait?.selectWeaponVersus(unit, target, this.game);
            if (passenger?.isInfantry?.() && passenger.rules.engineer &&
                Number.isInteger(passenger.rules.ifvMode) &&
                unit.gunnerTrait.getIfvMode?.()?.mode === passenger.rules.ifvMode &&
                selected && selected === unit.primaryWeapon && selected.rules.damage < 0) {
                return rules.ares?.ifv?.voiceIfvRepair ||
                    (unit.name.toUpperCase() === "FV" ? this.game.rules.audioVisual?.voiceIfvRepair : undefined) ||
                    rules.voiceAttack;
            }
        }
        if (this.game.rules?.npatchEdition === "extended-169" && orderType === OrderType.Attack &&
            (rules.voiceSecondaryWeaponAttack || rules.voiceSecondaryEliteWeaponAttack) &&
            unit.owner === this.player && unit.zone === ZoneType.Ground &&
            (unit.isVehicle() || unit.isInfantry()) && !rules.isGattling && !rules.weaponCount &&
            !rules.gunner && !rules.deployFire && !rules.openTopped && !rules.isDesolator &&
            target?.obj?.isTechno() && unit.secondaryWeapon && unit.primaryWeapon !== unit.secondaryWeapon &&
            unit.attackTrait?.selectWeaponVersus(unit, target, this.game) === unit.secondaryWeapon) {
            return (unit.veteranLevel === VeteranLevel.Elite ? rules.voiceSecondaryEliteWeaponAttack : undefined) ||
                rules.voiceSecondaryWeaponAttack || rules.voiceAttack;
        }
        return rules.voiceAttack;
    }
    handleOrderPushed(unit: any, orderType: any, feedbackType: any, target?: any): void {
        const now = Date.now();
        if (!this.lastFeedbackTime || now - this.lastFeedbackTime >= 250) {
            let sound: string | undefined;
            // feedbackType is the numeric OrderFeedbackType enum (the old string
            // cases here never matched, silencing all order acknowledgments).
            switch (feedbackType) {
                case OrderFeedbackType.Attack:
                    sound = this.directAttackVoice(unit, orderType, target);
                    break;
                case OrderFeedbackType.Move:
                    sound = this.game.rules?.phobosEdition === "0.4.0.2" &&
                        orderType === OrderType.Carryall && unit.owner === this.player &&
                        unit.isAircraft?.() && unit.rules.carryall && unit.rules.phobosVoicePickup &&
                        target?.tile && !unit.carryallTrait?.cargo && unit.carryallTrait?.canLift(target.obj)
                        ? unit.rules.phobosVoicePickup : unit.rules.voiceMove;
                    break;
                case OrderFeedbackType.Enter:
                    sound = unit.rules.voiceEnter || unit.rules.voiceMove;
                    break;
                case OrderFeedbackType.Capture:
                    sound = unit.rules.voiceCapture || unit.rules.voiceSpecialAttack;
                    break;
                case OrderFeedbackType.SpecialAttack:
                    sound = unit.rules.voiceSpecialAttack || unit.rules.voiceAttack;
                    break;
                case OrderFeedbackType.Repair:
                    // Ares VoiceIFVRepair takes precedence over VoiceAttack
                    // when an IFV is ordered to repair something; otherwise
                    // fall back to VoiceAttack as documented.
                    sound = unit.rules.ares?.ifv?.voiceIfvRepair ??
                        unit.rules.voiceAttack;
                    break;
            }
            if (sound) {
                this.sound.play(sound, ChannelType.Effect);
                this.lastFeedbackTime = now;
            }
        }
    }
    handleSelectionChangeEvent(event: any): void {
        if (event.selection.length && event.selection[0].owner === this.player) {
            const now = Date.now();
            const canPlayFeedback = !this.lastFeedbackTime || now - this.lastFeedbackTime >= 250;
            if (canPlayFeedback) {
                this.lastFeedbackTime = now;
                event.selection.forEach((unit: any) => {
                    if (unit.rules.voiceSelect) {
                        this.sound.play(unit.rules.voiceSelect, ChannelType.Effect);
                    }
                });
            }
        }
    }
}
