import {priorStockTeamWaitIdentity} from "../helpers/StockTeamFullWaitIdentity";
import {expect,test} from "bun:test";
import {Engine,EngineType,composeContentIdentity} from "@/engine/Engine";
import { blockedExitIdentityBefore, blockedExitIdentityAfter } from "../helpers/BlockedInfantryExitIdentity";
import { powerWeaponIdentityBefore, powerWeaponIdentityAfter, powerWeaponMarkerOmissions, powerWeaponMarkers } from "../helpers/PowerWeaponIdentity";
import { temporalWarpPowerMarker, temporalWarpPowerIdentityBefore, temporalWarpPowerIdentityAfter, temporalWarpPowerMarkerOmissions } from "../helpers/TemporalWarpPowerIdentity";
import { aresSimpleDeployDirMarker, aresSimpleDeployDirIdentityBefore, aresSimpleDeployDirIdentityAfter, aresSimpleDeployDirMarkerOmissions } from "../helpers/AresSimpleDeployDirIdentity";
import {GAME_PROFILES} from "@/engine/GameProfile";
import {IniSourceLoader} from "@/engine/IniSourceLoader";
import {MemArchive} from "@/data/vfs/MemArchive";
import {VirtualFile} from "@/data/vfs/VirtualFile";
import {VirtualFileSystem} from "@/data/vfs/VirtualFileSystem";
import {ResourceLayer} from "@/data/vfs/ResourceLayer";
import {Crc32} from "@/data/Crc32";
import {binaryStringToUint8Array} from "@/util/string";
import {b91ShipPaidUnionIdentityCases} from "../helpers/B91ShipPaidUnionIdentity";
import {ordinaryAiConyardPackIdentityBefore,ordinaryAiConyardPackIdentityAfter,ordinaryAiConyardPackV2IdentityBefore,ordinaryAiConyardPackV2IdentityAfter,ordinaryAiConyardPackAircraftParentIdentity,ordinaryAiConyardPackAircraftUnionIdentity} from "../helpers/OrdinaryAiConyardPackIdentity";
import {b95CrateShipUnionIdentityCases} from "../helpers/B95CrateShipUnionIdentity";
import { stockTeamTransportIdentityBefore, stockTeamTransportIdentityAfter } from "../helpers/StockTeamTransportIdentity";
import { stockTeamInfantryDeployIdentityBefore, stockTeamInfantryDeployIdentityAfter } from "../helpers/StockTeamInfantryDeployIdentity";
import { stockTeamWaypointLoopIdentityBefore, stockTeamWaypointLoopIdentityAfter } from "../helpers/StockTeamWaypointLoopIdentity";
import { stockTeamTimedGuardIdentityBefore, stockTeamTimedGuardIdentityAfter } from "../helpers/StockTeamTimedGuardIdentity";

test("the combined opted-in profile fingerprints every independent edition/switch marker in canonical order",()=>{
    const e=Engine as any,oldEngine=Engine.getActiveEngine(),oldTheaters=Engine.theaterSettings.get(EngineType.YurisRevenge);
    const append=Crc32.prototype.append;
    let writes:Uint8Array[]=[];
    Crc32.prototype.append=function(bytes:Uint8Array){writes.push(bytes.slice());return append.call(this,bytes);};
    const computeBeforeWait=()=>{
        const start=writes.length,actual=Engine.computeModHash();
        const result=priorStockTeamWaitIdentity(actual,writes.slice(start),append);
        writes=[...writes.slice(0,start),...result.priorWrites];
        return result.priorHash;
    };
    const old=Object.fromEntries(["activeProfile","activeMod","phobosEdition","phobosInclude","phobosInheritance","npatchEdition","modHash","iniSourceLoader","vfs","matchContentEpoch","matchContentPromise","preparedVfsGeneration"].map(k=>[k,e[k]]));
    try{
        Engine.setActiveEngine(EngineType.YurisRevenge);e.activeProfile=GAME_PROFILES.yr;
        const fileArchive=new MemArchive();
        for(const f of ["artmd.ini","aimd.ini","rulesmd.ini",Engine.customRulesFileName,Engine.customArtFileName,Engine.customMpModesFileName,Engine.shroudFileName,...Engine.mixinRulesFileNames.values()])
            fileArchive.addFile(VirtualFile.fromBytes(new Uint8Array(),f));
        const vfs=new VirtualFileSystem(undefined,{info(){},warn(){},error(){}});
        vfs.addArchive(fileArchive,"base",{layer:ResourceLayer.Expansion});e.vfs=vfs;e.iniSourceLoader=new IniSourceLoader(vfs,()=>Engine.getPhobosInheritance(),()=>Engine.getPhobosInclude());
        Engine.theaterSettings.set(EngineType.YurisRevenge,[]);
        const crc=(prefix:Uint8Array[],markers:string[])=>{const c=new Crc32();for(const value of prefix)append.call(c,value);for(const value of [...markers,Engine.getVersion()])append.call(c,binaryStringToUint8Array(value));return c.get();};
        const np="|npatch-v53:extended-169",ph="|phobos-named-effects-v7:impact-money-v2:impact-vision-v1:mind-release-v1:disguise-release-v1:parasite-removal-v1:control-range-v1:default-disguise-v1:no-manual-move-v1:disguise-speed-v1:multi-control-fifo-v1:protection-damage-v1:nonprovocative-v1:damage-decloak-v1:initial-strength-v1:force-weapon-disguised-v1:exclude-factory-bonus-v1:organic-protection-disposition-v1:power-plant-enhancer-v1:factory-plant-filter-v1:ground-dock-repair-v1:own-grinder-filter-v1:campaign-redeploy-v1:campaign-action510-v2:terrain-access-v1:build-limit-group-v2:deploy-ammo-unlock-v1:spawn-veterancy-floor-v1",vars="|phobos-integer-vars-v2:0.4.0.2",inc="|phobos-include-v1",inherit="|phobos-inheritance-v1";
        const delta="|phobos-deploy-ammo-delta-v1",secondaryFallback="|phobos-ordinary-secondary-fallback-v1";
        const stealth="|ares-ordinary-stealth-conditions-v1",targetMasks="|phobos-ordinary-direct-target-masks-v1",airstrike="|phobos-ordinary-airstrike-admission-v1";
        const crew="|ares-ordinary-building-crew-v1",crewV2="|ares-ordinary-building-crew-v2",rearm="|phobos-ordinary-rearm-delay-v1";
        const crush="|ares-ordinary-crush-backlash-rank-layer-v1",cloneHP="|phobos-ordinary-clone-initial-strength-v1";
        const prerequisiteCount="|ares-ordinary-prerequisite-list-count-v1",aiCountryWeight="|ares-ordinary-ai-random-country-weight-v1";
        const historicalActual:number[]=[];const actualOmissions:number[][]=[];const preB88Actual:number[]=[];const b88Omissions:number[][]=[];const preB89Actual:number[]=[];const b89Omissions:number[][]=[];const preB90Actual:number[]=[];const b90Omissions:number[]=[];const privateB89Actual:number[]=[];const privateB90Actual:number[]=[];const limitedB89Omissions:number[]=[];const limitedB90CrushOmissions:number[]=[];
        const cases:[string[],string[]][]=[
            [[],[]],[["npatch","phobos","phobos-include","phobos-inheritance"],[]],
            [["npatch-extended-169"],[np]],[["phobos-0.4.0.2"],[ph,delta,secondaryFallback,targetMasks,airstrike,rearm,vars]],
            [["phobos-0.4.0.2","phobos-include"],[inc,ph,delta,secondaryFallback,targetMasks,airstrike,rearm,vars]],[["phobos-0.4.0.2","phobos-inheritance"],[inherit,ph,delta,secondaryFallback,targetMasks,airstrike,rearm,vars]],
            [["npatch-extended-169","phobos-0.4.0.2","phobos-include","phobos-inheritance"],[np,inc,inherit,ph,vars]],
        ];
        const navalV3="|ordinary-naval-paid-ready-hold-v3",navalV4="|ordinary-naval-paid-ready-hold-v4",navalV5="|ordinary-naval-paid-ready-hold-v5";
        const shipActual:number[]=[],shipVariants:number[][]=[];
        const freeMcvActual:number[]=[],combinedActual:number[]=[],combinedPhobosVariants:number[][]=[];
        const b98Projected:number[]=[],b99Actual:number[]=[],b99NoOre:number[]=[],b99NoTargetV2:number[]=[],b99TargetV1:number[]=[];
        const b100Actual:number[]=[],b100NoCivilian:number[]=[],b100NoOre:number[]=[],b100NoCivilianOrOre:number[]=[];
        const b102Actual:number[]=[],b102NoRadiation:number[]=[];
        const packParentProjected:number[]=[],packParentOmitted:number[]=[],b105Projected:number[]=[],b105NoWheel:number[]=[];
        const currentUnionActual:number[]=[],unionNoPack:number[]=[],unionNoWheel:number[]=[],unionNoBoth:number[]=[];
        const b106Actual:number[]=[],b106NoCloakStop:number[]=[];
        const b108Actual:number[]=[],b108NoRefund:number[]=[];
        const packV2Projected:number[]=[],composedActual:number[]=[],composedNoRefund:number[]=[],composedPriorPack:number[]=[],composedPriorBoth:number[]=[];
        const transportActual:number[]=[],transportOmitted:number[]=[];
        const deployActual:number[]=[],deployOmitted:number[]=[];
        const loopActual:number[]=[],loopOmitted:number[]=[],guardActual:number[]=[],guardOmitted:number[]=[],depotActual:number[]=[],depotOmitted:number[]=[],refineryActual:number[]=[],refineryOmitted:number[]=[],entryActual:number[]=[],entryOmitted:number[]=[],evacuationActual:number[]=[],evacuationOmitted:number[]=[];
        const freeMcvMarker="|phobos-ordinary-free-mcv-threshold-v1";
        const unionActual:number[]=[],unionOmissions:number[][]=[],incomingNavalActual:number[]=[],incomingNavalOmissions:number[][]=[],historicalCrewOmissions:number[]=[];
        const b91Actual:number[]=[],b91OldCrew:number[]=[],b91NoCrew:number[]=[],b91NoCrush:number[]=[],b91NoPrerequisite:number[]=[],b91NoAI:number[]=[];
        const mergedActual:number[]=[],mergedOldCrew:number[]=[],mergedNoCrew:number[]=[],incomingActual:number[]=[],mergedNoCrush:number[]=[],mergedNoPrerequisite:number[]=[];
        const actual=cases.map(([extensions,selected])=>{const markers=["|refinery-occupancy-v1","|secret-lab-plans-v1","|operator-none-v1:building-fire-v1","|factory-exit-geometry-v1","|player-ground-scatter-v1","|mobile-spotlight-v2","|player-ground-scatter-turn-v1","|house-tunnel-networks-v1","|scripted-house-loss-v1","|garrison-negative-assault-v1","|garrison-hostile-assault-v1","|gunner-empty-rearm-v1","|settled-garrison-primary-checkpoint-v1","|money-crate-additive-v1","|transport-destroy-queue-v1","|trigger-reference-case-v1","|attached-animation-regeneration-v1","|positive-superweapon-recharge-frames-v1","|powered-charge-drain-v1","|campaign-shell-isolation-v1","|authored-tag-identity-v1","|authored-infantry-subcell-tag-v1","|campaign-selection-action-v1","|pending-campaign-owner-proof-v1","|authored-campaign-trigger-house-v1","|authored-campaign-map-house-v1","|pending-campaign-infantry-death-proof-v1","|pending-solo-campaign-selection-v1","|assigned-airport-descent-checkpoint-v1","|solo-campaign-ordinary-action-identity-v1","|organic-parasite-rocking-cadence-v1","|solo-campaign-outcome-identity-v1","|solo-campaign-automatic-defeat-v1","|ares-independent-armor-flags-v1","|ares-independent-armor-mode-runtime-v1","|building-survivor-side-v1","|grounded-technician-pilot-v1","|player-ground-transport-approach-v1","|player-ground-garrison-approach-v1","|generated-crate-origin-v2","|map-fake-discovery-v1:chrono-harvester-reservation-v1","|player-engineer-repair-approach-v1","|map-gate-passage-v1","|player-neutral-capture-approach-v2","|self-healing-pulse-v1","|paid-infantry-default-exit-v3","|self-healing-percent-cap-v1","|paid-vehicle-default-moving-exit-v2","|initial-payload-entry-filter-v1","|paid-infantry-default-postclear-exit-v2","|ares-bounty-impact-owner-v1","|paid-vehicle-default-postclear-exit-v1","|ares-harvester-no-refinery-v1","|self-healing-combat-checkpoint-v2","|player-ordinary-approach-movement-witness-v1","|ares-country-ai-powerplants-v1","|ordinary-naval-paid-ready-hold-v3","|ordinary-paid-ore-unload-wait-v1","|ares-low-power-degrade-v3","|ordinary-paid-depot-repair-clock-v1","|ares-ordinary-apply-damage-v2","|ordinary-paid-building-buildup-v1","|ordinary-paid-building-buildup-normal-ai-v1","|stock-team-cell-script-v1","|player-neutral-ground-garrison-approach-v1","|ordinary-paid-ore-gather-wait-v1","|ordinary-easy-neutral-garrison-approach-v2","|stable-regular-world-trait-keys-v1","|ordinary-refinery-staging-recovery-v1","|ordinary-blocked-infantry-exit-retry-v1",...powerWeaponMarkers,temporalWarpPowerMarker,aresSimpleDeployDirMarker,stealth,crew,crush,prerequisiteCount,...selected];Engine.setActiveMod("authored-profile",extensions);writes=[];const observedHash=computeBeforeWait();
            const mergedMarkers=markers.map(m=>m===crew?crewV2:m);
            const b91Markers=mergedMarkers.flatMap(m=>m===prerequisiteCount?[m,aiCountryWeight]:[m]);
            const unionMarkers=b91Markers.map(m=>m===navalV3?navalV4:m);
            const shipMarkers=unionMarkers.map(m=>m===navalV4?navalV5:m);
            const withFreeMcv=(ms:string[])=>ms.flatMap(m=>m===vars?[freeMcvMarker,m]:[m]);
            const combinedMarkers=withFreeMcv(shipMarkers); // historical B95 v1 projection, not a current engine run
            const targetMasksV2="|phobos-ordinary-direct-target-masks-v2";
            const b98Markers=combinedMarkers.map(m=>m===targetMasks?targetMasksV2:m);
            const oreMarker="|ordinary-paid-ore-gather-second-cycle-v1";
            const b99Markers=b98Markers.flatMap(m=>m==="|ordinary-paid-ore-gather-wait-v1"?[m,oreMarker]:[m]);
            const civilianEnemy="|ares-ordinary-civilian-enemy-v1";
            const ordinaryCivilian=!selected.includes(np)&&!selected.includes(vars);
            const b100Markers=b99Markers.flatMap(m=>m===aiCountryWeight&&ordinaryCivilian?[m,civilianEnemy]:[m]);
            const radiationImmunity="|npatch-ordinary-radiation-target-immunity-v1";
            const pureNpatch=selected.includes(np)&&!selected.includes(vars);
            const b102Markers=b100Markers.flatMap(m=>m===np&&pureNpatch?[m,radiationImmunity]:[m]);
            const packAdmission="|ordinary-ai-conyard-pack-admission-v1";
            const packParentMarkers=b102Markers.flatMap(m=>m===civilianEnemy&&ordinaryCivilian?[m,packAdmission]:[m]);
            const wheelTerrain="|phobos-ordinary-wheel-terrain-access-v1";
            const b105Markers=b102Markers.flatMap(m=>m===vars?[wheelTerrain,m]:[m]);
            const incomingUnionMarkers=packParentMarkers.flatMap(m=>m===vars?[wheelTerrain,m]:[m]);
            const wheelCloakStop="|ares-ordinary-wheel-cloakstop-v1";
            const b106Markers=incomingUnionMarkers.flatMap(m=>m===packAdmission&&ordinaryCivilian?[m,wheelCloakStop]:[m]);
            const aircraftCapacityRefund="|ordinary-aircraft-capacity-refund-v1";
            const b108Markers=[...b106Markers,aircraftCapacityRefund];
            const packAdmissionV2="|ordinary-ai-conyard-pack-admission-v2";
            const packV2Markers=b106Markers.map(m=>m===packAdmission?packAdmissionV2:m);
            const composedMarkers=[...packV2Markers,aircraftCapacityRefund];
            const transportMarker="|stock-team-transport-script-v1";
            const transportMarkers=[...composedMarkers,transportMarker];
            const deployMarker="|stock-team-infantry-deploy-script-v1";
            const deployMarkers=[...transportMarkers,deployMarker];
            const loopMarker="|stock-team-waypoint-loop-script-v1";
            const loopMarkers=[...deployMarkers,loopMarker];
            const guardMarker="|stock-team-timed-guard-script-v1";
            const guardMarkers=[...loopMarkers,guardMarker];
            const depotMarker="|ordinary-paid-depot-no-zero-hp-debit-v1";
            const depotMarkers=[...guardMarkers,depotMarker];
            const refineryMarker="|ordinary-refinery-stale-force-target-v1";
            const refineryMarkers=[...depotMarkers,refineryMarker];
            const entryMarker="|ordinary-building-entry-failed-approach-v1";
            const entryMarkers=[...refineryMarkers,entryMarker];
            const evacuationMarker="|ordinary-transport-eighth-evacuation-direction-v1";
            const currentMarkers=[...entryMarkers,evacuationMarker];
            const text=writes.map(bytes=>new TextDecoder().decode(bytes));
            expect(text.filter(value=>value.startsWith("|"))).toEqual(currentMarkers);expect(text.at(-1)).toBe(Engine.getVersion());
            const prefix=writes.slice(0,writes.length-currentMarkers.length-1);
            expect(observedHash).toBe(crc(prefix,currentMarkers));
            const combinedHash=crc(prefix,combinedMarkers);
            const infantryMasks=selected.includes(targetMasks);
            // Retain exact historical B98, B99 and B100 projections;
            // B102 and both single-change parents are historical projections;
            // B106, the aircraft-only B108 and pack-v2-only parent are historical projections; only the composed stream is observed.
            const b98Hash=crc(prefix,b98Markers),b99Hash=crc(prefix,b99Markers),
                noOre=crc(prefix,b99Markers.filter(m=>m!==oreMarker));
            b98Projected.push(b98Hash);b99Actual.push(b99Hash);b99NoOre.push(noOre);
            expect(noOre).toBe(b98Hash);expect(b99Hash).not.toBe(noOre);
            expect(b98Hash===combinedHash).toBe(!infantryMasks);
            expect(b98Hash===crc(prefix,b98Markers.filter(m=>m!==targetMasksV2))).toBe(!infantryMasks);
            const noTargetV2=crc(prefix,b99Markers.filter(m=>m!==targetMasksV2)),
                oldTarget=crc(prefix,b99Markers.map(m=>m===targetMasksV2?targetMasks:m));
            b99NoTargetV2.push(noTargetV2);b99TargetV1.push(oldTarget);
            expect(b99Hash===noTargetV2).toBe(!infantryMasks);
            expect(b99Hash===oldTarget).toBe(!infantryMasks);
            const b100Hash=crc(prefix,b100Markers);
            const noCivilian=crc(prefix,b100Markers.filter(m=>m!==civilianEnemy));
            const currentNoOre=crc(prefix,b100Markers.filter(m=>m!==oreMarker));
            const noCivilianOrOre=crc(prefix,b100Markers.filter(m=>m!==civilianEnemy&&m!==oreMarker));
            b100Actual.push(b100Hash);b100NoCivilian.push(noCivilian);
            b100NoOre.push(currentNoOre);b100NoCivilianOrOre.push(noCivilianOrOre);
            expect(noCivilian).toBe(b99Hash);expect(noCivilianOrOre).toBe(b98Hash);
            expect(b100Hash===b99Hash).toBe(!ordinaryCivilian);
            expect(b100Hash).not.toBe(currentNoOre);
            const noRadiation=crc(prefix,b102Markers.filter(m=>m!==radiationImmunity));
            const b102Hash=crc(prefix,b102Markers), packParentHash=crc(prefix,packParentMarkers),
                b105Hash=crc(prefix,b105Markers);
            const omittedPack=crc(prefix,packParentMarkers.filter(m=>m!==packAdmission));
            const omittedWheel=crc(prefix,b105Markers.filter(m=>m!==wheelTerrain));
            const currentNoPack=crc(prefix,incomingUnionMarkers.filter(m=>m!==packAdmission));
            const currentNoWheel=crc(prefix,incomingUnionMarkers.filter(m=>m!==wheelTerrain));
            const currentNoBoth=crc(prefix,incomingUnionMarkers.filter(m=>m!==packAdmission&&m!==wheelTerrain));
            b102Actual.push(b102Hash);b102NoRadiation.push(noRadiation);
            packParentProjected.push(packParentHash);packParentOmitted.push(omittedPack);
            b105Projected.push(b105Hash);b105NoWheel.push(omittedWheel);
            const incomingUnionHash=crc(prefix,incomingUnionMarkers);
            currentUnionActual.push(incomingUnionHash);unionNoPack.push(currentNoPack);
            unionNoWheel.push(currentNoWheel);unionNoBoth.push(currentNoBoth);
            expect(noRadiation).toBe(b100Hash);
            expect(b102Hash===b100Hash).toBe(!pureNpatch);
            expect(omittedPack).toBe(b102Hash);expect(omittedWheel).toBe(b102Hash);
            const wheelSelected=selected.includes(vars);
            expect(packParentHash===b102Hash).toBe(!ordinaryCivilian);
            expect(b105Hash===b102Hash).toBe(!wheelSelected);
            expect(currentNoPack).toBe(b105Hash);expect(currentNoWheel).toBe(packParentHash);
            expect(currentNoBoth).toBe(b102Hash);
            expect(incomingUnionHash===packParentHash).toBe(!wheelSelected);
            expect(incomingUnionHash===b105Hash).toBe(!ordinaryCivilian);
            const profileIdentity=(hash:number)=>composeContentIdentity(hash.toString(16),"yr","authored-profile",undefined);
            expect(profileIdentity(incomingUnionHash)===profileIdentity(packParentHash)).toBe(!wheelSelected);
            expect(profileIdentity(incomingUnionHash)===profileIdentity(b105Hash)).toBe(!ordinaryCivilian);
            expect(profileIdentity(currentNoPack)).toBe(profileIdentity(b105Hash));
            expect(profileIdentity(currentNoWheel)).toBe(profileIdentity(packParentHash));
            const b106Hash=crc(prefix,b106Markers);
            const noCloakStop=crc(prefix,b106Markers.filter(m=>m!==wheelCloakStop));
            b106Actual.push(b106Hash);b106NoCloakStop.push(noCloakStop);
            expect(noCloakStop).toBe(incomingUnionHash);
            expect(b106Hash===incomingUnionHash).toBe(!ordinaryCivilian);
            expect(profileIdentity(b106Hash)===profileIdentity(incomingUnionHash)).toBe(!ordinaryCivilian);
            const noRefund=crc(prefix,b108Markers.filter(m=>m!==aircraftCapacityRefund)),b108Hash=crc(prefix,b108Markers);
            b108Actual.push(b108Hash);b108NoRefund.push(noRefund);
            expect(noRefund).toBe(b106Hash);
            expect(b108Hash).not.toBe(b106Hash);
            expect(profileIdentity(b108Hash)).not.toBe(profileIdentity(b106Hash));
            // Independently retain both single-policy parents: aircraft is
            // unconditional, whereas only the implicit pack revision differs.
            const packV2Hash=crc(prefix,packV2Markers),composedHash=crc(prefix,composedMarkers),
                mergedNoRefund=crc(prefix,composedMarkers.filter(m=>m!==aircraftCapacityRefund)),
                mergedPriorPack=crc(prefix,composedMarkers.map(m=>m===packAdmissionV2?packAdmission:m)),
                mergedPriorBoth=crc(prefix,composedMarkers.filter(m=>m!==aircraftCapacityRefund).map(m=>m===packAdmissionV2?packAdmission:m));
            const earlierTransport=crc(prefix,transportMarkers);
            const omittedTransport=crc(prefix,transportMarkers.filter(m=>m!==transportMarker));
            const earlierDeploy=crc(prefix,deployMarkers);
            const omittedDeploy=crc(prefix,deployMarkers.filter(m=>m!==deployMarker));
            const earlierLoop=crc(prefix,loopMarkers),omittedLoop=crc(prefix,loopMarkers.filter(m=>m!==loopMarker));
            const priorGuard=crc(prefix,guardMarkers);
            const omittedGuard=crc(prefix,guardMarkers.filter(m=>m!==guardMarker));
            const priorDepot=crc(prefix,depotMarkers);
            const omittedDepot=crc(prefix,depotMarkers.filter(m=>m!==depotMarker));
            const priorRefinery=crc(prefix,refineryMarkers);
            const omittedRefinery=crc(prefix,refineryMarkers.filter(m=>m!==refineryMarker));
            const priorEntry=crc(prefix,entryMarkers);
            const omittedEntry=crc(prefix,entryMarkers.filter(m=>m!==entryMarker));
            const omittedEvacuation=crc(prefix,currentMarkers.filter(m=>m!==evacuationMarker));
            transportActual.push(earlierTransport);transportOmitted.push(omittedTransport);
            deployActual.push(earlierDeploy);deployOmitted.push(omittedDeploy);
            loopActual.push(earlierLoop);loopOmitted.push(omittedLoop);
            guardActual.push(priorGuard);guardOmitted.push(omittedGuard);
            depotActual.push(priorDepot);depotOmitted.push(omittedDepot);
            refineryActual.push(priorRefinery);refineryOmitted.push(omittedRefinery);
            entryActual.push(priorEntry);entryOmitted.push(omittedEntry);
            evacuationActual.push(observedHash);evacuationOmitted.push(omittedEvacuation);
            expect(omittedTransport).toBe(composedHash);
            expect(earlierTransport).not.toBe(composedHash);
            expect(profileIdentity(earlierTransport)).not.toBe(profileIdentity(composedHash));
            expect(omittedDeploy).toBe(earlierTransport);
            expect(earlierDeploy).not.toBe(earlierTransport);
            expect(profileIdentity(earlierDeploy)).not.toBe(profileIdentity(earlierTransport));
            expect(omittedLoop).toBe(earlierDeploy);
            expect(earlierLoop).not.toBe(earlierDeploy);
            expect(profileIdentity(earlierLoop)).not.toBe(profileIdentity(earlierDeploy));
            expect(omittedGuard).toBe(earlierLoop);
            expect(priorGuard).not.toBe(earlierLoop);
            expect(profileIdentity(priorGuard)).not.toBe(profileIdentity(earlierLoop));
            expect(omittedDepot).toBe(priorGuard);
            expect(priorDepot).not.toBe(priorGuard);
            expect(profileIdentity(priorDepot)).not.toBe(profileIdentity(priorGuard));
            expect(omittedRefinery).toBe(priorDepot);
            expect(priorRefinery).not.toBe(priorDepot);
            expect(profileIdentity(priorRefinery)).not.toBe(profileIdentity(priorDepot));
            expect(omittedEntry).toBe(priorRefinery);
            expect(priorEntry).not.toBe(priorRefinery);
            expect(profileIdentity(priorEntry)).not.toBe(profileIdentity(priorRefinery));
            expect(omittedEvacuation).toBe(priorEntry);
            expect(observedHash).not.toBe(priorEntry);
            expect(profileIdentity(observedHash)).not.toBe(profileIdentity(priorEntry));
            packV2Projected.push(packV2Hash);composedActual.push(composedHash);composedNoRefund.push(mergedNoRefund);
            composedPriorPack.push(mergedPriorPack);composedPriorBoth.push(mergedPriorBoth);
            expect(mergedNoRefund).toBe(packV2Hash);
            expect(mergedPriorPack).toBe(b108Hash);
            expect(mergedPriorBoth).toBe(b106Hash);
            expect(composedHash===b108Hash).toBe(!ordinaryCivilian);
            expect(profileIdentity(composedHash)===profileIdentity(b108Hash)).toBe(!ordinaryCivilian);
            expect(composedHash).not.toBe(packV2Hash);
            expect(profileIdentity(composedHash)).not.toBe(profileIdentity(packV2Hash));
            const shipHash=crc(prefix,shipMarkers);
            const freeMcvHash=crc(prefix,withFreeMcv(unionMarkers));
            const phobos=selected.includes(vars);
            expect(combinedHash===shipHash).toBe(!phobos);
            expect(combinedHash).not.toBe(freeMcvHash);
            if(phobos){
                const variants=[navalV4,navalV3,"|ordinary-naval-paid-ready-hold-v2","|ordinary-naval-paid-ready-hold-v1"]
                    .map(old=>crc(prefix,combinedMarkers.map(m=>m===navalV5?old:m))).concat(crc(prefix,combinedMarkers.filter(m=>m!==navalV5)),
                        crc(prefix,combinedMarkers.map(m=>m===crewV2?crew:m)),
                        ...[crewV2,crush,prerequisiteCount,aiCountryWeight].map(marker=>crc(prefix,combinedMarkers.filter(m=>m!==marker))));
                expect(variants[0]).toBe(freeMcvHash);
                for(const previous of [shipHash,...variants])expect(combinedHash).not.toBe(previous);
                combinedPhobosVariants.push([shipHash,...variants]);
            }
            freeMcvActual.push(freeMcvHash);combinedActual.push(combinedHash);
            // Preserve every historical v4/B91/earlier projection below.
            const unionHash=crc(prefix,unionMarkers);
            const shipHistorical=[navalV4,navalV3,"|ordinary-naval-paid-ready-hold-v2","|ordinary-naval-paid-ready-hold-v1"]
                .map(old=>crc(prefix,shipMarkers.map(m=>m===navalV5?old:m))).concat(crc(prefix,shipMarkers.filter(m=>m!==navalV5)),
                    crc(prefix,shipMarkers.map(m=>m===crewV2?crew:m)),
                    ...[crewV2,crush,prerequisiteCount,aiCountryWeight].map(marker=>crc(prefix,shipMarkers.filter(m=>m!==marker))));
            expect(shipHistorical[0]).toBe(unionHash);
            for(const historical of shipHistorical) expect(shipHash).not.toBe(historical);
            shipActual.push(shipHash);shipVariants.push(shipHistorical);
            const currentHash=crc(prefix,b91Markers); // exact historical B91 v3 stream
            const incomingNavalMarkers=unionMarkers.filter(m=>![crush,prerequisiteCount,aiCountryWeight].includes(m));
            const incomingNavalHash=crc(prefix,incomingNavalMarkers);
            const navalVariants=[navalV3,"|ordinary-naval-paid-ready-hold-v2","|ordinary-naval-paid-ready-hold-v1"];
            const navalVariantsFor=(ms:string[])=>navalVariants.map(old=>crc(prefix,ms.map(m=>m===navalV4?old:m))).concat(crc(prefix,ms.filter(m=>m!==navalV4)));
            const incomingVariantHashes=navalVariantsFor(incomingNavalMarkers);
            const combinedVariantHashes=navalVariantsFor(unionMarkers).concat(
                crc(prefix,unionMarkers.map(m=>m===crewV2?crew:m)),
                ...[crewV2,crush,prerequisiteCount,aiCountryWeight].map(marker=>crc(prefix,unionMarkers.filter(m=>m!==marker))));
            unionActual.push(unionHash);unionOmissions.push(combinedVariantHashes);
            incomingNavalActual.push(incomingNavalHash);incomingNavalOmissions.push(incomingVariantHashes);
            historicalCrewOmissions.push(crc(prefix,incomingNavalMarkers.map(m=>m===navalV4?navalV3:m).filter(m=>m!==crewV2)));
            expect(combinedVariantHashes[0]).toBe(currentHash);
            for(const previous of [incomingNavalHash,...combinedVariantHashes]) expect(unionHash).not.toBe(previous);
            for(const previous of incomingVariantHashes) expect(incomingNavalHash).not.toBe(previous);
            const mergedHash=crc(prefix,mergedMarkers); // independent historical merged B90 stream
            b91Actual.push(currentHash);
            const oldCrew=crc(prefix,b91Markers.map(m=>m===crewV2?crew:m));
            const b91Omissions=[crc(prefix,b91Markers.filter(m=>m!==crewV2)),crc(prefix,b91Markers.filter(m=>m!==crush)),crc(prefix,b91Markers.filter(m=>m!==prerequisiteCount)),crc(prefix,b91Markers.filter(m=>m!==aiCountryWeight))];
            b91OldCrew.push(oldCrew);b91NoCrew.push(b91Omissions[0]);b91NoCrush.push(b91Omissions[1]);b91NoPrerequisite.push(b91Omissions[2]);b91NoAI.push(b91Omissions[3]);
            for(const omitted of [oldCrew,...b91Omissions])expect(currentHash).not.toBe(omitted);
            expect(b91Omissions[3]).toBe(mergedHash);
            const hash=crc(prefix,markers); // independent exact historical B90 marker stream
            mergedActual.push(mergedHash);mergedOldCrew.push(hash);
            const noCrew=crc(prefix,mergedMarkers.filter(m=>m!==crewV2));mergedNoCrew.push(noCrew);
            incomingActual.push(crc(prefix,mergedMarkers.filter(m=>m!==crush&&m!==prerequisiteCount)));
            expect(mergedHash).not.toBe(hash);expect(mergedHash).not.toBe(noCrew);
            const noCrush=crc(prefix,mergedMarkers.filter(m=>m!==crush)),noPrerequisite=crc(prefix,mergedMarkers.filter(m=>m!==prerequisiteCount));
            mergedNoCrush.push(noCrush);mergedNoPrerequisite.push(noPrerequisite);
            expect(mergedHash).not.toBe(noCrush);expect(mergedHash).not.toBe(noPrerequisite);expect(mergedHash).not.toBe(incomingActual.at(-1));
            const preB90Markers=markers.filter(marker=>marker!==prerequisiteCount);
            preB90Actual.push(crc(prefix,preB90Markers));
            b90Omissions.push(crc(prefix,markers.filter(marker=>marker!==prerequisiteCount)));
            const preB89Markers=preB90Markers.filter(marker=>marker!==crush);
            const privateMarkers=(ms:string[])=>selected.includes(rearm)?ms.flatMap(m=>m===vars?[cloneHP,m]:[m]):ms;
            const privateB89Markers=privateMarkers(preB90Markers);
            privateB89Actual.push(crc(prefix,privateB89Markers));
            privateB90Actual.push(crc(prefix,privateMarkers(markers)));
            limitedB89Omissions.push(crc(prefix,preB89Markers));
            limitedB90CrushOmissions.push(crc(prefix,markers.filter(m=>m!==crush)));
            preB89Actual.push(crc(prefix,preB89Markers));
            b89Omissions.push([crc(prefix,privateB89Markers.filter(m=>m!==crush)),crc(prefix,privateB89Markers.filter(m=>m!==cloneHP))]);
            const preB88Markers=preB89Markers.filter(marker=>marker!==crew&&marker!==rearm);
            preB88Actual.push(crc(prefix,preB88Markers));
            b88Omissions.push([crc(prefix,preB89Markers.filter(m=>m!==crew)),crc(prefix,preB89Markers.filter(m=>m!==rearm))]);
            const preB87Markers=preB88Markers.filter(marker=>![stealth,targetMasks,airstrike].includes(marker)).map(marker=>marker===np?"|npatch-v52:extended-169":marker);
            historicalActual.push(crc(prefix,preB87Markers));
            actualOmissions.push([crc(prefix,preB88Markers.filter(m=>m!==stealth)),crc(prefix,preB88Markers.filter(m=>m!==targetMasks)),crc(prefix,preB88Markers.filter(m=>m!==airstrike)),crc(prefix,preB88Markers.map(m=>m===np?"|npatch-v52:extended-169":m))]);
            if(extensions.length===0){
                // This independent golden uses eight empty authored INIs and the old marker list;
                // the profile, mod, runtime and engine's compatibility version are unchanged.
                expect(Engine.getVersion()).toBe("0.1");
                expect(prefix.map(bytes=>new TextDecoder().decode(bytes))).toEqual(Array(8).fill("[__ROOT__]\r\n"));
                const preB87Hash=crc(prefix,preB87Markers);
                const preAresMarkers=preB87Markers.filter(marker=>marker!==aresSimpleDeployDirMarker);
                const preWarpMarkers=preAresMarkers.filter(marker=>marker!==temporalWarpPowerMarker);
                const historicalMarkers=preWarpMarkers.filter(marker=>!powerWeaponMarkers.includes(marker));
                const prior=crc(prefix,historicalMarkers.filter(marker=>marker!=="|ordinary-blocked-infantry-exit-retry-v1"));
                const historicalHash=crc(prefix,historicalMarkers);
                // Preserve the exact pre/post blocked-exit revision goldens.
                expect(prior).toBe(0x35abe4ad);expect(historicalHash).toBe(0xd34390bb);
                expect(composeContentIdentity(prior.toString(16),"yr","authored-profile",undefined)).toBe(blockedExitIdentityBefore);
                const preWarpHash=crc(prefix,preWarpMarkers);
                expect(preWarpHash).toBe(0x70dc864a);
                const preAresHash=crc(prefix,preAresMarkers);
                expect(preAresHash).toBe(0xfa0cba56);expect(preB87Hash).toBe(0x8c2c9eab);expect(crc(prefix,preB88Markers)).toBe(0x01242e12);expect(crc(prefix,preB89Markers)).toBe(0x62fce2f8);expect(crc(prefix,preB90Markers)).toBe(0x1d7f9307);expect(hash).toBe(0x6892b72e);
                const previousHash=e.modHash;
                try{
                    e.modHash=historicalHash;expect(Engine.getContentIdentity()).toBe(blockedExitIdentityAfter);
                    expect(Engine.getContentIdentity()).toBe(powerWeaponIdentityBefore);
                    e.modHash=preWarpHash;expect(Engine.getContentIdentity()).toBe(powerWeaponIdentityAfter);
                    expect(Engine.getContentIdentity()).toBe(temporalWarpPowerIdentityBefore);
                    e.modHash=preAresHash;expect(Engine.getContentIdentity()).toBe(temporalWarpPowerIdentityAfter);
                    expect(Engine.getContentIdentity()).toBe(aresSimpleDeployDirIdentityBefore);
                    e.modHash=preB87Hash;expect(Engine.getContentIdentity()).toBe(aresSimpleDeployDirIdentityAfter);
                }finally{e.modHash=previousHash;}
                expect(blockedExitIdentityBefore).not.toBe(blockedExitIdentityAfter);
                expect(powerWeaponIdentityBefore).not.toBe(powerWeaponIdentityAfter);
                for(const [marker,identity] of powerWeaponMarkerOmissions){
                    const omitted=crc(prefix,preWarpMarkers.filter(value=>value!==marker));
                    expect(composeContentIdentity(omitted.toString(16),"yr","authored-profile",undefined)).toBe(identity);
                    expect(identity).not.toBe(powerWeaponIdentityAfter);
                }
                expect(temporalWarpPowerIdentityBefore).not.toBe(temporalWarpPowerIdentityAfter);
                for(const [marker,identity] of temporalWarpPowerMarkerOmissions){
                    const omitted=crc(prefix,preAresMarkers.filter(value=>value!==marker));
                    expect(composeContentIdentity(omitted.toString(16),"yr","authored-profile",undefined)).toBe(identity);
                    expect(identity).not.toBe(temporalWarpPowerIdentityAfter);
                }
                expect(aresSimpleDeployDirIdentityBefore).not.toBe(aresSimpleDeployDirIdentityAfter);
                for(const [marker,identity] of aresSimpleDeployDirMarkerOmissions){
                    const omitted=crc(prefix,preB87Markers.filter(value=>value!==marker));
                    expect(composeContentIdentity(omitted.toString(16),"yr","authored-profile",undefined)).toBe(identity);
                    expect(identity).not.toBe(aresSimpleDeployDirIdentityAfter);
                }
            }
            // Hold the shared revision fixed to isolate each extension delta.
            for(const old of ["|ares-low-power-degrade-v2","|ares-low-power-degrade-v1","|ares-low-power-degrade-threshold-v1"])
                expect(hash).not.toBe(crc(prefix,markers.map(m=>m==="|ares-low-power-degrade-v3"?old:m)));
            expect(hash).not.toBe(crc(prefix,markers.map(m=>m==="|ares-ordinary-apply-damage-v2"?"|ares-ordinary-apply-damage-v1":m)));
            expect(hash).not.toBe(crc(prefix,markers.map(m=>m==="|ordinary-easy-neutral-garrison-approach-v2"?"|ordinary-easy-neutral-garrison-approach-v1":m)));
            for(const marker of ["|refinery-occupancy-v1","|secret-lab-plans-v1","|operator-none-v1:building-fire-v1","|factory-exit-geometry-v1","|player-ground-scatter-v1","|mobile-spotlight-v2","|player-ground-scatter-turn-v1","|house-tunnel-networks-v1","|scripted-house-loss-v1","|garrison-negative-assault-v1","|garrison-hostile-assault-v1","|gunner-empty-rearm-v1","|settled-garrison-primary-checkpoint-v1","|money-crate-additive-v1","|transport-destroy-queue-v1","|trigger-reference-case-v1","|attached-animation-regeneration-v1","|positive-superweapon-recharge-frames-v1","|powered-charge-drain-v1","|campaign-shell-isolation-v1","|authored-tag-identity-v1","|authored-infantry-subcell-tag-v1","|campaign-selection-action-v1","|pending-campaign-owner-proof-v1","|authored-campaign-trigger-house-v1","|authored-campaign-map-house-v1","|pending-campaign-infantry-death-proof-v1","|pending-solo-campaign-selection-v1","|assigned-airport-descent-checkpoint-v1","|solo-campaign-ordinary-action-identity-v1","|organic-parasite-rocking-cadence-v1","|solo-campaign-outcome-identity-v1","|solo-campaign-automatic-defeat-v1","|ares-independent-armor-flags-v1","|ares-independent-armor-mode-runtime-v1","|building-survivor-side-v1","|grounded-technician-pilot-v1","|player-ground-transport-approach-v1","|player-ground-garrison-approach-v1","|generated-crate-origin-v2","|map-fake-discovery-v1:chrono-harvester-reservation-v1","|player-engineer-repair-approach-v1","|map-gate-passage-v1","|player-neutral-capture-approach-v2","|self-healing-pulse-v1","|paid-infantry-default-exit-v3","|self-healing-percent-cap-v1","|paid-vehicle-default-moving-exit-v2","|initial-payload-entry-filter-v1","|paid-infantry-default-postclear-exit-v2","|ares-bounty-impact-owner-v1","|paid-vehicle-default-postclear-exit-v1","|ares-harvester-no-refinery-v1","|self-healing-combat-checkpoint-v2","|player-ordinary-approach-movement-witness-v1","|ares-country-ai-powerplants-v1","|ordinary-naval-paid-ready-hold-v3","|ordinary-paid-ore-unload-wait-v1","|ares-low-power-degrade-v3","|ordinary-paid-depot-repair-clock-v1","|ares-ordinary-apply-damage-v2","|ordinary-paid-building-buildup-v1","|ordinary-paid-building-buildup-normal-ai-v1","|stock-team-cell-script-v1","|player-neutral-ground-garrison-approach-v1","|ordinary-paid-ore-gather-wait-v1","|ordinary-easy-neutral-garrison-approach-v2","|stable-regular-world-trait-keys-v1","|ordinary-refinery-staging-recovery-v1","|ordinary-blocked-infantry-exit-retry-v1",...powerWeaponMarkers,temporalWarpPowerMarker,aresSimpleDeployDirMarker])expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!==marker)));
            expect(hash===crc(prefix,markers.filter(m=>m!==delta))).toBe(!markers.includes(delta));
            expect(hash===crc(prefix,markers.filter(m=>m!==secondaryFallback))).toBe(!markers.includes(secondaryFallback));
            for(let revision=29;revision<=52;revision++)expect(hash===crc(prefix,markers.map(m=>m===np?"|npatch-v"+revision+":extended-169":m))).toBe(!markers.includes(np));
            expect(hash===crc(prefix,markers.map(m=>m===ph?"|phobos-named-effects-v7:impact-money-v2:impact-vision-v1:mind-release-v1:disguise-release-v1:parasite-removal-v1:control-range-v1:default-disguise-v1:no-manual-move-v1:disguise-speed-v1:multi-control-fifo-v1:protection-damage-v1:nonprovocative-v1:damage-decloak-v1:initial-strength-v1:force-weapon-disguised-v1:exclude-factory-bonus-v1:organic-protection-disposition-v1:power-plant-enhancer-v1:factory-plant-filter-v1:ground-dock-repair-v1:own-grinder-filter-v1:campaign-redeploy-v1:campaign-action510-v2:terrain-access-v1:build-limit-group-v1":m))).toBe(!markers.includes(ph));
            expect(hash===crc(prefix,markers.map(m=>m===ph?"|phobos-named-effects-v7:impact-money-v2:impact-vision-v1:mind-release-v1:disguise-release-v1:parasite-removal-v1:control-range-v1:default-disguise-v1:no-manual-move-v1:disguise-speed-v1:multi-control-fifo-v1:protection-damage-v1:nonprovocative-v1:damage-decloak-v1:initial-strength-v1:force-weapon-disguised-v1:exclude-factory-bonus-v1:organic-protection-v1":m))).toBe(!markers.includes(ph));
            expect(hash===crc(prefix,markers.flatMap(m=>m===ph?["|phobos-named-effects-v7:impact-money-v2:impact-vision-v1:mind-release-v1:disguise-release-v1:parasite-removal-v1:control-range-v1:default-disguise-v1:no-manual-move-v1:disguise-speed-v1:multi-control-fifo-v1:protection-damage-v1:nonprovocative-v1:damage-decloak-v1:initial-strength-v1:force-weapon-disguised-v1:exclude-factory-bonus-v1:organic-protection-v1","|owned-build-limit-group-v1","|owned-build-limit-queue-v1"]: [m]))).toBe(!markers.includes(ph));
            expect(hash===crc(prefix,markers.map(m=>m===ph?m.replace(":build-limit-group-v2",""):m))).toBe(!markers.includes(ph));
            expect(hash===crc(prefix,markers.map(m=>m===ph?m.replace(":deploy-ammo-unlock-v1",""):m))).toBe(!markers.includes(ph));
            expect(hash===crc(prefix,markers.map(m=>m===ph?m.replace(":spawn-veterancy-floor-v1",""):m))).toBe(!markers.includes(ph));
            expect(hash===crc(prefix,markers.map(m=>m===np?"|npatch-v35:extended-169":m))).toBe(!markers.includes(np));
            expect(hash===crc(prefix,markers.map(m=>m===np?"|npatch-v34:extended-169":m))).toBe(!markers.includes(np));
            expect(hash===crc(prefix,markers.map(m=>m===ph?m.replace(":terrain-access-v1",""):m))).toBe(!markers.includes(ph));
            expect(hash===crc(prefix,markers.map(m=>m===np?"|npatch-v33:extended-169":m))).toBe(!markers.includes(np));
            expect(hash===crc(prefix,markers.map(m=>m===ph?m.replace(":campaign-action510-v2",""):m))).toBe(!markers.includes(ph));
            expect(hash===crc(prefix,markers.map(m=>m===np?"|npatch-v32:extended-169":m))).toBe(!markers.includes(np));
            expect(hash===crc(prefix,markers.map(m=>m===ph?m.replace(":campaign-redeploy-v1",""):m))).toBe(!markers.includes(ph));
            expect(hash===crc(prefix,markers.map(m=>m===np?"|npatch-v31:extended-169":m))).toBe(!markers.includes(np));
            expect(hash===crc(prefix,markers.map(m=>m===ph?m.replace(":own-grinder-filter-v1",""):m))).toBe(!markers.includes(ph));
            expect(hash===crc(prefix,markers.map(m=>m===ph?m.replace(":ground-dock-repair-v1",""):m))).toBe(!markers.includes(ph));
            expect(hash===crc(prefix,markers.map(m=>m===ph?m.replace(":factory-plant-filter-v1",""):m))).toBe(!markers.includes(ph));
            expect(hash===crc(prefix,markers.map(m=>m===ph?m.replace(":power-plant-enhancer-v1",""):m))).toBe(!markers.includes(ph));
            expect(hash===crc(prefix,markers.map(m=>m===np?"|npatch-v30:extended-169":m))).toBe(!markers.includes(np));
            expect(hash===crc(prefix,markers.map(m=>m===np?"|npatch-v29:extended-169":m))).toBe(!markers.includes(np));
            expect(hash===crc(prefix,markers.map(m=>m===np?"|npatch-v28:extended-169":m))).toBe(!markers.includes(np));
            expect(hash===crc(prefix,markers.map(m=>m===ph?m.replace(":organic-protection-disposition-v1",""):m))).toBe(!markers.includes(ph));
            expect(hash===crc(prefix,markers.map(m=>m===np?"|npatch-v27:extended-169":m))).toBe(!markers.includes(np));
            expect(hash===crc(prefix,markers.map(m=>m===np?"|npatch-v26:extended-169":m))).toBe(!markers.includes(np));
            expect(hash===crc(prefix,markers.map(m=>m===np?"|npatch-v25:extended-169":m))).toBe(!markers.includes(np));
            expect(hash===crc(prefix,markers.map(m=>m===np?"|npatch-v24:extended-169":m))).toBe(!markers.includes(np));
            expect(hash===crc(prefix,markers.map(m=>m===ph?"|phobos-named-effects-v7:impact-money-v2:impact-vision-v1:mind-release-v1:disguise-release-v1:parasite-removal-v1:control-range-v1:default-disguise-v1:no-manual-move-v1:disguise-speed-v1:multi-control-fifo-v1:protection-damage-v1:nonprovocative-v1:damage-decloak-v1:initial-strength-v1:force-weapon-disguised-v1":m))).toBe(!markers.includes(ph));
            expect(hash===crc(prefix,markers.map(m=>m===ph?"|phobos-named-effects-v7:impact-money-v2:impact-vision-v1:mind-release-v1:disguise-release-v1:parasite-removal-v1:control-range-v1:default-disguise-v1:no-manual-move-v1:disguise-speed-v1:multi-control-fifo-v1:protection-damage-v1:nonprovocative-v1:damage-decloak-v1:initial-strength-v1":m))).toBe(!markers.includes(ph));
            expect(hash===crc(prefix,markers.map(m=>m===ph?"|phobos-named-effects-v7:impact-money-v2:impact-vision-v1:mind-release-v1:disguise-release-v1:parasite-removal-v1:control-range-v1:default-disguise-v1:no-manual-move-v1:disguise-speed-v1:multi-control-fifo-v1:protection-damage-v1:nonprovocative-v1:damage-decloak-v1":m))).toBe(!markers.includes(ph));
            expect(hash===crc(prefix,markers.map(m=>m===ph?"|phobos-named-effects-v7:impact-money-v2:impact-vision-v1:mind-release-v1:disguise-release-v1:parasite-removal-v1:control-range-v1:default-disguise-v1:no-manual-move-v1:disguise-speed-v1:multi-control-fifo-v1:protection-damage-v1:nonprovocative-v1":m))).toBe(!markers.includes(ph));
            expect(hash===crc(prefix,markers.map(m=>m===ph?"|phobos-named-effects-v7:impact-money-v2:impact-vision-v1:mind-release-v1:disguise-release-v1:parasite-removal-v1:control-range-v1:default-disguise-v1:no-manual-move-v1:disguise-speed-v1:multi-control-fifo-v1:protection-damage-v1":m))).toBe(!markers.includes(ph));
            expect(hash===crc(prefix,markers.map(m=>m===ph?"|phobos-named-effects-v7:impact-money-v2:impact-vision-v1:mind-release-v1:disguise-release-v1:parasite-removal-v1:control-range-v1:default-disguise-v1:no-manual-move-v1:disguise-speed-v1:multi-control-fifo-v1":m))).toBe(!markers.includes(ph));
            expect(hash===crc(prefix,markers.map(m=>m===ph?"|phobos-named-effects-v7:impact-money-v2:impact-vision-v1:mind-release-v1:disguise-release-v1:parasite-removal-v1:control-range-v1:default-disguise-v1:no-manual-move-v1:disguise-speed-v1":m))).toBe(!markers.includes(ph));
            expect(hash===crc(prefix,markers.map(m=>m===ph?"|phobos-named-effects-v7:impact-money-v2:impact-vision-v1:mind-release-v1:disguise-release-v1:parasite-removal-v1:control-range-v1:default-disguise-v1:no-manual-move-v1":m))).toBe(!markers.includes(ph));
            // A map may author a shared DockUnload override even on a plain profile.
            expect(hash).not.toBe(crc(prefix,selected));
            // Exclude older peers even with otherwise unchanged stock map/profile data.
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|secret-lab-plans-v1")));
            expect(hash).not.toBe(crc(prefix,markers.map(m=>m==="|operator-none-v1:building-fire-v1"?"|operator-none-v1":m)));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|factory-exit-geometry-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|player-ground-scatter-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|mobile-spotlight-v2")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|player-ground-scatter-turn-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|house-tunnel-networks-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|scripted-house-loss-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|garrison-negative-assault-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|garrison-hostile-assault-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|gunner-empty-rearm-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|settled-garrison-primary-checkpoint-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|money-crate-additive-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|player-ground-transport-approach-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|player-ground-garrison-approach-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|generated-crate-origin-v2")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|map-fake-discovery-v1:chrono-harvester-reservation-v1")));
            for(const partial of ["|map-fake-discovery-v1","|chrono-harvester-reservation-v1"]) expect(hash).not.toBe(crc(prefix,markers.map(m=>m==="|map-fake-discovery-v1:chrono-harvester-reservation-v1"?partial:m)));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|player-engineer-repair-approach-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|map-gate-passage-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|player-neutral-capture-approach-v2")));
            expect(hash).not.toBe(crc(prefix,markers.map(m=>m==="|player-neutral-capture-approach-v2"?"|player-neutral-capture-approach-v1":m)));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|self-healing-pulse-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|paid-infantry-default-exit-v3")));
            expect(hash).not.toBe(crc(prefix,markers.map(m=>m==="|paid-infantry-default-exit-v3"?"|paid-infantry-default-exit-v1":m)));
            expect(hash).not.toBe(crc(prefix,markers.map(m=>m==="|paid-infantry-default-exit-v3"?"|paid-infantry-default-exit-v2":m)));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|self-healing-percent-cap-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|paid-vehicle-default-moving-exit-v2")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|initial-payload-entry-filter-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|paid-infantry-default-postclear-exit-v2")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|ares-bounty-impact-owner-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|paid-vehicle-default-postclear-exit-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|ares-harvester-no-refinery-v1")));
            expect(hash).not.toBe(crc(prefix,markers.map(m=>m==="|ordinary-naval-paid-ready-hold-v3"?"|ordinary-naval-paid-ready-hold-v1":m)));
            expect(hash).not.toBe(crc(prefix,markers.map(m=>m==="|ordinary-naval-paid-ready-hold-v3"?"|ordinary-naval-paid-ready-hold-v2":m)));
            return hash;});
        const shipGoldens=[b91ShipPaidUnionIdentityCases[0],...b91ShipPaidUnionIdentityCases];
        expect(shipActual.map(h=>composeContentIdentity(h.toString(16),"yr","authored-profile",undefined))).toEqual(shipGoldens.map(x=>x.current));
        expect(shipVariants.map(ms=>ms.map(h=>composeContentIdentity(h.toString(16),"yr","authored-profile",undefined)))).toEqual(shipGoldens.map(x=>x.incompatible.slice(0,10)));
        // Independent source-extracted zlib CRC over eight empty INIs, the
        // exact Engine marker order and version 0.1. These streams are distinct.
        expect(b98Projected).toEqual([0xffc1688c,0xffc1688c,0xd85235ff,0xb68c5680,0xeb0080ff,0xddaf6b72,0x09b62b2a]);
        expect(b99NoOre).toEqual(b98Projected);
        expect(b100Actual).toEqual([0x41324abd,0x41324abd,0x999238df,0x5d46b68f,0x806b0af5,0x02d91ffc,0xbbab1096]);
        expect(b100NoCivilian).toEqual(b99Actual);
        expect(b102Actual).toEqual([0x41324abd,0x41324abd,0x0ab7181c,0x5d46b68f,0x806b0af5,0x02d91ffc,0xbbab1096]);
        expect(b102NoRadiation).toEqual(b100Actual);
        expect(packParentProjected).toEqual([0x0b9795d3,0x0b9795d3,0x0ab7181c,0x5d46b68f,0x806b0af5,0x02d91ffc,0xbbab1096]);
        expect(packParentOmitted).toEqual(b102Actual);
        expect(b105Projected).toEqual([0x41324abd,0x41324abd,0x0ab7181c,0x0a697145,0xc9a114f1,0x956b2cda,0x35b87170]);
        expect(b105NoWheel).toEqual(b102Actual);
        expect(currentUnionActual).toEqual([0x0b9795d3,0x0b9795d3,0x0ab7181c,0x0a697145,0xc9a114f1,0x956b2cda,0x35b87170]);
        expect(unionNoPack).toEqual(b105Projected);expect(unionNoWheel).toEqual(packParentProjected);
        expect(unionNoBoth).toEqual(b102Actual);
        expect(b106Actual).toEqual([0x272e4b58,0x272e4b58,0x0ab7181c,0x0a697145,0xc9a114f1,0x956b2cda,0x35b87170]);
        expect(b106NoCloakStop).toEqual(currentUnionActual);
        expect(b108Actual).toEqual([0xdca71ed6,0xdca71ed6,0x0dd6d3c8,0x1049c3da,0xc96992bd,0xa511ab76,0x4025195e]);
        expect(b108NoRefund).toEqual(b106Actual);
        // Independently derived zlib CRC over the two single-change parents:
        // remove/reapply final version bytes and append the existing B108 marker.
        expect(packV2Projected).toEqual([0x7d4f7438,0x7d4f7438,0x0ab7181c,0x0a697145,0xc9a114f1,0x956b2cda,0x35b87170]);
        expect(composedActual).toEqual([0x2e063b7a,0x2e063b7a,0x0dd6d3c8,0x1049c3da,0xc96992bd,0xa511ab76,0x4025195e]);
        // Independently reverse/reapply the final 0.1 CRC bytes, append the
        // unconditional transport marker, and preserve every historical vector.
        expect(transportActual).toEqual([0x6fdd76a9,0x6fdd76a9,0x5c4651db,0xf9993d8e,0xfbd3bbf7,0xc333a602,0xeaec02f9]);
        expect(transportOmitted).toEqual(composedActual);
        expect(composeContentIdentity(transportOmitted[0].toString(16),"yr","authored-profile",undefined)).toBe(stockTeamTransportIdentityBefore);
        expect(composeContentIdentity(transportActual[0].toString(16),"yr","authored-profile",undefined)).toBe(stockTeamTransportIdentityAfter);
        // Preserve the previous complete stream and independently reverse/reappend
        // the final 0.1 bytes around the new unconditional deployment marker.
        expect(deployActual).toEqual([0x8290bd48,0x8290bd48,0xf7f7cfa6,0x3105524e,0x150cb890,0x6d3ecc2c,0x1ff3ed22]);
        expect(deployOmitted).toEqual(transportActual);
        expect(composeContentIdentity(deployOmitted[0].toString(16),"yr","authored-profile",undefined)).toBe(stockTeamInfantryDeployIdentityBefore);
        expect(composeContentIdentity(deployActual[0].toString(16),"yr","authored-profile",undefined)).toBe(stockTeamInfantryDeployIdentityAfter);
        // Independent inverse/reappend of the final engine-version CRC bytes
        // around the new marker; all earlier vectors remain exact.
        expect(loopActual).toEqual([0x354a0e95,0x354a0e95,0x00d96a2f,0x9a25cc92,0xa9a90985,0x2e61086f,0x05a8e69a]);
        expect(loopOmitted).toEqual(deployActual);
        expect(composeContentIdentity(loopOmitted[0].toString(16),"yr","authored-profile",undefined)).toBe(stockTeamWaypointLoopIdentityBefore);
        expect(composeContentIdentity(loopActual[0].toString(16),"yr","authored-profile",undefined)).toBe(stockTeamWaypointLoopIdentityAfter);
        // Independent inverse/reappend of old final 0.1 CRC bytes around
        // the new guard marker; every earlier historical vector stays exact.
        expect(guardActual).toEqual([0x5acfe20e,0x5acfe20e,0x13e2d0e6,0x776a0a9d,0xb687ddcc,0x652f3387,0x6aa074e7]);
        expect(guardOmitted).toEqual(loopActual);
        // Independently invert the prior final 0.1 bytes and reapply the
        // unconditional paid-depot debit marker then the same version.
        expect(depotActual).toEqual([0x108a288e,0x108a288e,0xe0969f5a,0xcf146b3b,0xcb0a7fe5,0x123cd5f1,0x5d8414c4]);
        expect(depotOmitted).toEqual(guardActual);
        // Independently invert/reapply the final version around the unconditional refinery marker.
        expect(refineryActual).toEqual([0xfc70178f,0xfc70178f,0x5ce2655d,0xd8bbe65a,0x8967d8bc,0x5cfd90a2,0x87e45ba2]);
        expect(refineryOmitted).toEqual(depotActual);
        // Independently invert the prior final 0.1 CRC bytes and append the generic entry marker.
        expect(entryActual).toEqual([0xb64ea294,0xb64ea294,0xf46dd6fe,0x6eb947e2,0x247868e8,0x355b906d,0x45a5c2d3]);
        expect(entryOmitted).toEqual(refineryActual);
        // Independently invert/reapply the final version around the generic evacuation marker.
        expect(evacuationActual).toEqual([0x5e628883,0x5e628883,0x755560e0,0x27a3b1c1,0x7ce44001,0x3803374f,0xb9bb1b99]);
        expect(evacuationOmitted).toEqual(entryActual);
        expect(composeContentIdentity(guardOmitted[0].toString(16),"yr","authored-profile",undefined)).toBe(stockTeamTimedGuardIdentityBefore);
        expect(composeContentIdentity(guardActual[0].toString(16),"yr","authored-profile",undefined)).toBe(stockTeamTimedGuardIdentityAfter);
        expect(composedNoRefund).toEqual(packV2Projected);
        expect(composedPriorPack).toEqual(b108Actual);
        expect(composedPriorBoth).toEqual(b106Actual);
        expect(composeContentIdentity(b106Actual[0].toString(16),"yr","authored-profile",undefined)).toBe(ordinaryAiConyardPackV2IdentityBefore);
        expect(composeContentIdentity(packV2Projected[0].toString(16),"yr","authored-profile",undefined)).toBe(ordinaryAiConyardPackV2IdentityAfter);
        expect(composeContentIdentity(b108Actual[0].toString(16),"yr","authored-profile",undefined)).toBe(ordinaryAiConyardPackAircraftParentIdentity);
        expect(composeContentIdentity(composedActual[0].toString(16),"yr","authored-profile",undefined)).toBe(ordinaryAiConyardPackAircraftUnionIdentity);
        expect(composeContentIdentity(packParentProjected[0].toString(16),"yr","authored-profile",undefined)).toBe(ordinaryAiConyardPackIdentityAfter);
        expect(composeContentIdentity(currentUnionActual[0].toString(16),"yr","authored-profile",undefined)).toBe(ordinaryAiConyardPackIdentityAfter);
        expect(composeContentIdentity(b102Actual[0].toString(16),"yr","authored-profile",undefined)).toBe(ordinaryAiConyardPackIdentityBefore);
        expect(b100NoOre).toEqual([0xade82666,0xade82666,0xd85235ff,0xb68c5680,0xeb0080ff,0xddaf6b72,0x09b62b2a]);
        expect(b100NoCivilianOrOre).toEqual(b98Projected);
        expect(b99Actual).toEqual([0xc9d6a91c,0xc9d6a91c,0x999238df,0x5d46b68f,0x806b0af5,0x02d91ffc,0xbbab1096]);
        expect(b99NoTargetV2).toEqual([0xc9d6a91c,0xc9d6a91c,0x999238df,0x95ea7971,0x433aad26,0x19dcc97a,0xbbab1096]);
        expect(b99TargetV1).toEqual([0xc9d6a91c,0xc9d6a91c,0x999238df,0xef0305df,0x322eb9a5,0xb09cacac,0xbbab1096]);
        expect(combinedActual).toEqual([0xffc1688c,0xffc1688c,0xd85235ff,0x04c9e5d0,0x594533af,0x6fead822,0x09b62b2a]);
        expect(freeMcvActual).toEqual([0xfc20d534,0xfc20d534,0x34c4db51,0x14b0b684,0x99314d54,0xb0d5729c,0x2fb7c129]);
        expect(combinedActual.slice(3).map(h=>composeContentIdentity(h.toString(16),"yr","authored-profile",undefined))).toEqual(b95CrateShipUnionIdentityCases.map(x=>x.current));
        expect(combinedPhobosVariants.map(ms=>ms.map(h=>composeContentIdentity(h.toString(16),"yr","authored-profile",undefined)))).toEqual(b95CrateShipUnionIdentityCases.map(x=>x.incompatible.slice(0,11)));
        expect(unionActual).toEqual([0xfc20d534,0xfc20d534,0x34c4db51,0x5e83d508,0x8e27e0c6,0x19b5d0e1,0x22436712]);
        expect(unionOmissions).toEqual([[0xf784e51c,0xf46558a4,0xf0479e6c,0x4bcc8df4,0xb6e425d0,0x8aea8bbd,0xcd3b5544,0x33d6f6a8,0xe39f1c26],[0xf784e51c,0xf46558a4,0xf0479e6c,0x4bcc8df4,0xb6e425d0,0x8aea8bbd,0xcd3b5544,0x33d6f6a8,0xe39f1c26],[0xdeb758d8,0x3221b676,0xdceb83c5,0x340661d0,0x296da1dd,0xfde2b09,0xf20be768,0x95607934,0xb2eef60e],[0x2d28e5d7,0x78b6efe5,0x8614f1b3,0x946f49f7,0xc05fd0b,0x38b70c1b,0xdfe0f99e,0xa0c77e55,0x4c06b315],[0x7dd72831,0x1e8c07bb,0xbb617725,0x67349c8,0x85619173,0x9ec24a75,0x5cddae57,0x97e06642,0x4dbe8d0f],[0xadb07b1c,0x91b198e3,0xd5b3bce2,0x1277527f,0x57db5d25,0xfc23feee,0xe0c34c25,0x7ee67ff6,0xf0118b47],[0x825a9bd3,0xb932d248,0xf48a08e5,0x5f4726ae,0x9391007,0xfdf04fc7,0x7f94845d,0x1e4e728c,0x19c53038]]);
        expect(incomingNavalActual).toEqual([0x1df86f5d,0x1df86f5d,0x19dd621,0x57e968cc,0xbb294298,0x20abc8d3,0xbcb95dfd]);
        expect(incomingNavalOmissions).toEqual([[0x70494d16,0xee39f455,0x97d939d1,0xafc3ad5e],[0x70494d16,0xee39f455,0x97d939d1,0xafc3ad5e],[0xf0747d84,0x5cc147e5,0x726f0f07,0x11437f98],[0xb8d19a50,0x5584bff9,0xb90ad743,0x20ba4228],[0xf726b83e,0x64b2f232,0xb7f2a67,0x9962ffcc],[0x80a6978,0x43fa5336,0x9fea1de4,0x6fafea4f],[0xfe2cf6f4,0x6f8b17c1,0x61232df,0x5fb768de]]);
        expect(historicalCrewOmissions).toEqual([0x01242e12,0x01242e12,0xefb456d1,0x326a465b,0xb1c49a67,0x7631ce15,0x21fbd8cb]);
        expect(b91Actual).toEqual([0xf784e51c,0xf784e51c,0xdeb758d8,0x2d28e5d7,0x7dd72831,0xadb07b1c,0x825a9bd3]);
        expect(b91OldCrew).toEqual([0xbd4015f8,0xbd4015f8,0xc31e2254,0x7faecdd4,0x76915984,0xe3def6d8,0xa920ecc6]);
        expect(b91NoCrew).toEqual([0x5a51e102,0x5a51e102,0xa9c70139,0x530ed205,0xf4a78ec7,0x681351c7,0x18097865]);
        expect(b91NoCrush).toEqual([0x535ef5c3,0x535ef5c3,0x241bdeb6,0x254f1dcf,0x773c2955,0x4569b246,0x78f67fd0]);
        expect(b91NoPrerequisite).toEqual([0x91c2c5a9,0x91c2c5a9,0xd5decfbd,0xa400ce8e,0xd60a39a2,0x6a333d23,0xba0cb87c]);
        expect(b91NoAI).toEqual([0x90dd6f05,0x90dd6f05,0xd35319e4,0x50907d93,0xa39b0da4,0x240f115b,0x8acbad5e]);
        expect(mergedActual).toEqual([0x90dd6f05,0x90dd6f05,0xd35319e4,0x50907d93,0xa39b0da4,0x240f115b,0x8acbad5e]);
        expect(mergedNoCrew).toEqual([0x6613bbe6,0x6613bbe6,0xb3dcb1ce,0xa59098d3,0x5f8d9932,0xeeadb4ef,0x2a0ce95b]);
        expect(incomingActual).toEqual([0x70494d16,0x70494d16,0xf0747d84,0xb8d19a50,0xf726b83e,0x80a6978,0xfe2cf6f4]);
        expect(mergedNoCrush).toEqual([0xec92ea56,0xec92ea56,0x4b5300ec,0xb4c84aca,0xeb5969ed,0xc06197e,0xd4517762]);
        expect(mergedNoPrerequisite).toEqual([0xa6f48ea8,0xa6f48ea8,0xc13ffadf,0xbbccee20,0xd7e2d374,0x2cd9c762,0x4601194b]);
        expect(mergedOldCrew).toEqual([0x6892b72e,0x6892b72e,0x815b49a5,0xf746e120,0x362065e0,0xf1e95411,0xfc0f757a]);
        expect(actual[1]).toBe(actual[0]);expect(new Set([actual[0],...actual.slice(2)]).size).toBe(6);
        expect(historicalActual).toEqual([0x8c2c9eab,0x8c2c9eab,0xdc1c3d62,0x4a4781a0,0x820ea92d,0x9c0f8c73,0x67b341c2]);
        expect(preB88Actual).toEqual([0x01242e12,0x01242e12,0xefb456d1,0x3befb276,0x2ec22966,0x4519e3b5,0x21fbd8cb]);
        expect(preB89Actual).toEqual([0x62fce2f8,0x62fce2f8,0xf2aa7aa3,0xf6fbb74c,0x3d65ae9d,0xef9a3739,0x37237d3b]);
        expect(preB90Actual).toEqual([0x1d7f9307,0x1d7f9307,0x74049fa6,0x3deca7f4,0xa1bd7096,0x0fd4387a,0x8246c5b6]);
        expect(privateB89Actual).toEqual([0x1d7f9307,0x1d7f9307,0x74049fa6,0x4a7a8039,0xaf472914,0xe7a11b7f,0x8246c5b6]);
        expect(actual).toEqual([0x6892b72e,0x6892b72e,0x815b49a5,0xf746e120,0x362065e0,0xf1e95411,0xfc0f757a]);
        expect(privateB90Actual).toEqual([0x6892b72e,0x6892b72e,0x815b49a5,0xc31bb7c9,0x7ef877d3,0xf8909e4f,0xfc0f757a]);
        expect(limitedB89Omissions).toEqual([0x62fce2f8,0x62fce2f8,0xf2aa7aa3,0xf6fbb74c,0x3d65ae9d,0xef9a3739,0x37237d3b]);
        expect(limitedB90CrushOmissions).toEqual([0xd35994c3,0xd35994c3,0xef2d8229,0x96b9d2d8,0xdaaeeefa,0x2f910c1d,0x9b242252]);
        expect(b90Omissions).toEqual([0x1d7f9307,0x1d7f9307,0x74049fa6,0x3deca7f4,0xa1bd7096,0x0fd4387a,0x8246c5b6]);
        expect(b89Omissions).toEqual([[0x62fce2f8,0x1d7f9307],[0x62fce2f8,0x1d7f9307],[0xf2aa7aa3,0x74049fa6],[0xf97d0524,0x3deca7f4],[0x52c95ee5,0xa1bd7096],[0xeec92f0c,0x0fd4387a],[0x37237d3b,0x8246c5b6]]);
        expect(b88Omissions).toEqual([[0x01242e12,0x62fce2f8],[0x01242e12,0x62fce2f8],[0xefb456d1,0xf2aa7aa3],[0x326a465b,0xffc87e69],[0xb1c49a67,0x600a7af6],[0x7631ce15,0x04e4a329],[0x21fbd8cb,0x37237d3b]]);
        expect(actualOmissions).toEqual([[0x8c2c9eab,0x01242e12,0x01242e12,0x01242e12],[0x8c2c9eab,0x01242e12,0x01242e12,0x01242e12],[0x5bbaf621,0xefb456d1,0xefb456d1,0x68129d92],[0xe2529a5f,0xabb47348,0x3d427c18,0x3befb276],[0x51f71d77,0xd019d50b,0x46efda5b,0x2ec22966],[0xec553018,0x4ce0e1da,0xda16ee8a,0x4519e3b5],[0xf3263886,0x21fbd8cb,0x21fbd8cb,0xb56ea18f]]);
        Engine.setActiveEngine(EngineType.RedAlert2);expect(Engine.getNpatchEdition()).toBe("none");expect(Engine.getPhobosEdition()).toBe("none");expect(Engine.getPhobosInclude()).toBe(false);expect(Engine.getPhobosInheritance()).toBe(false);
        Engine.setActiveEngine(EngineType.YurisRevenge);Engine.setActiveMod(undefined,cases.at(-1)![0]);writes=[];
        const actualWithMedic=computeBeforeWait(),stockMarker="|yr-ordinary-positive-blast-armor-v1";
        const medicMarker="|yr-ordinary-medic-infantry-target-v1",medicDecoder=new TextDecoder();
        const medicIndex=writes.findIndex(bytes=>medicDecoder.decode(bytes)===medicMarker);
        expect(writes.filter(bytes=>medicDecoder.decode(bytes)===medicMarker)).toHaveLength(1);
        expect(medicDecoder.decode(writes[medicIndex-1])).toBe("|yr-ordinary-prone-infantry-integer-damage-v1");
        writes=writes.filter(bytes=>medicDecoder.decode(bytes)!==medicMarker);
        const beforeMedic=new Crc32(),medicProjection=new Crc32();
        for(const bytes of writes){append.call(beforeMedic,bytes);append.call(medicProjection,bytes);
            if(medicDecoder.decode(bytes)==="|yr-ordinary-prone-infantry-integer-damage-v1")
                append.call(medicProjection,new TextEncoder().encode(medicMarker));}
        const actualWithProne=beforeMedic.get();expect(actualWithProne).toBe(0xa81d14b9);
        expect(medicProjection.get()).toBe(actualWithMedic);expect(actualWithMedic).not.toBe(actualWithProne);
        const proneMarker="|yr-ordinary-prone-infantry-integer-damage-v1",proneDecoder=new TextDecoder();
        const proneIndex=writes.findIndex(bytes=>proneDecoder.decode(bytes)===proneMarker);
        expect(writes.filter(bytes=>proneDecoder.decode(bytes)===proneMarker)).toHaveLength(1);
        expect(proneDecoder.decode(writes[proneIndex-1])).toBe("|yr-ordinary-building-repair-whole-fee-v1");
        writes=writes.filter(bytes=>proneDecoder.decode(bytes)!==proneMarker);
        const beforeProne=new Crc32(),proneProjection=new Crc32();
        for(const bytes of writes){append.call(beforeProne,bytes);append.call(proneProjection,bytes);
            if(proneDecoder.decode(bytes)==="|yr-ordinary-building-repair-whole-fee-v1")
                append.call(proneProjection,new TextEncoder().encode(proneMarker));}
        const actualWithRepair=beforeProne.get();expect(actualWithRepair).toBe(0x7697dc58);
        expect(proneProjection.get()).toBe(actualWithProne);expect(actualWithProne).not.toBe(actualWithRepair);
        const repairFeeMarker="|yr-ordinary-building-repair-whole-fee-v1",feeDecoder=new TextDecoder();
        const feeIndex=writes.findIndex(bytes=>feeDecoder.decode(bytes)===repairFeeMarker);
        expect(writes.filter(bytes=>feeDecoder.decode(bytes)===repairFeeMarker)).toHaveLength(1);
        expect(feeDecoder.decode(writes[feeIndex-1])).toBe("|yr-ordinary-neutral-income-startup-v1");
        writes=writes.filter(bytes=>feeDecoder.decode(bytes)!==repairFeeMarker);
        const beforeRepairFee=new Crc32(),repairFeeProjection=new Crc32();
        for(const bytes of writes){append.call(beforeRepairFee,bytes);append.call(repairFeeProjection,bytes);
            if(feeDecoder.decode(bytes)==="|yr-ordinary-neutral-income-startup-v1")
                append.call(repairFeeProjection,new TextEncoder().encode(repairFeeMarker));}
        const fullStockHash=beforeRepairFee.get();expect(fullStockHash).toBe(0x92acf183);
        expect(repairFeeProjection.get()).toBe(actualWithRepair);expect(actualWithRepair).not.toBe(fullStockHash);
        const incomeMarker="|yr-ordinary-neutral-income-startup-v1",incomeDecoder=new TextDecoder();
        const actualIncomeWrite=writes.findIndex(bytes=>incomeDecoder.decode(bytes)===incomeMarker);
        expect(writes.filter(bytes=>incomeDecoder.decode(bytes)===incomeMarker)).toHaveLength(1);
        expect(incomeDecoder.decode(writes[actualIncomeWrite-1])).toBe("|yr-ordinary-water-unnatural-mode3-v1");
        writes=writes.filter(bytes=>incomeDecoder.decode(bytes)!==incomeMarker);
        const oldStockCrc=new Crc32(),newStockProjection=new Crc32();
        for(const bytes of writes){append.call(oldStockCrc,bytes);append.call(newStockProjection,bytes);
            if(incomeDecoder.decode(bytes)==="|yr-ordinary-water-unnatural-mode3-v1")
                append.call(newStockProjection,new TextEncoder().encode(incomeMarker));}
        const stockHash=oldStockCrc.get();expect(stockHash).toBe(0x4a28a829);
        expect(newStockProjection.get()).toBe(fullStockHash);expect(fullStockHash).not.toBe(stockHash);
        const navalMarker="|yr-ordinary-visible-floatbeach-mode4-v1",repairMarker="|yr-ordinary-naval-full-fee-repair-v1",airMarker="|yr-ordinary-aircraft-rearm-before-repair-v1",resaleMarker="|yr-ordinary-factory-plant-resale-v1",hospitalMarker="|yr-ordinary-hospital-incremental-treatment-v1",mode3Marker="|yr-ordinary-water-unnatural-mode3-v1",decoder=new TextDecoder();
        const stockWrites=writes.map(bytes=>decoder.decode(bytes));
        expect(stockWrites.filter(marker=>marker===stockMarker)).toHaveLength(1);
        expect(stockWrites.filter(marker=>marker===navalMarker)).toHaveLength(1);
        expect(stockWrites.indexOf(navalMarker)).toBe(stockWrites.indexOf(stockMarker)+1);
        expect(stockWrites.filter(marker=>marker===repairMarker)).toHaveLength(1);
        expect(stockWrites.indexOf(repairMarker)).toBe(stockWrites.indexOf(navalMarker)+1);
        for(const [m,prev] of [[airMarker,repairMarker],[resaleMarker,airMarker],[hospitalMarker,resaleMarker],[mode3Marker,hospitalMarker]]){expect(stockWrites.filter(v=>v===m)).toHaveLength(1);expect(stockWrites.indexOf(m)).toBe(stockWrites.indexOf(prev)+1);}
        // Preserve the preceding selected armor-only identity projection and
        // all historical named-mod/guard goldens; only new mounted stock YR
        // gets the additional independently versioned naval correction.
        const depotMarker="|ordinary-paid-depot-no-zero-hp-debit-v1";
        expect(stockWrites.filter(marker=>marker===depotMarker)).toHaveLength(1);
        const refineryMarker="|ordinary-refinery-stale-force-target-v1";
        expect(stockWrites.filter(marker=>marker===refineryMarker)).toHaveLength(1);
        const entryMarker="|ordinary-building-entry-failed-approach-v1";
        expect(stockWrites.filter(marker=>marker===entryMarker)).toHaveLength(1);
        const evacuationMarker="|ordinary-transport-eighth-evacuation-direction-v1";
        expect(stockWrites.filter(marker=>marker===evacuationMarker)).toHaveLength(1);
        expect(stockWrites.at(-5)).toBe(depotMarker);
        expect(stockWrites.at(-4)).toBe(refineryMarker);
        expect(stockWrites.at(-3)).toBe(entryMarker);
        expect(stockWrites.at(-2)).toBe(evacuationMarker);
        const beforeRepair=new Crc32(),externalBeforeGeneric=new Crc32(),armorOnly=new Crc32(),priorStock=new Crc32(),stockBeforeDepot=new Crc32();
        const conditional=[repairMarker,airMarker,resaleMarker,hospitalMarker];
        const historicalStock=Array.from({length:5},()=>new Crc32()),mergedStock=Array.from({length:5},()=>new Crc32()),hospitalProjection=new Crc32();
        const beforeMode3=new Crc32(),mode3Projection=new Crc32();
        const externalWithEntry=new Crc32();
        const armorWithDepot=new Crc32(),neitherWithDepot=new Crc32();
        const stockWithDepot=new Crc32(),armorWithRefinery=new Crc32(),neitherWithRefinery=new Crc32();
        const stockWithRefinery=new Crc32(),armorWithEntry=new Crc32(),neitherWithEntry=new Crc32();
        const stockWithEntry=new Crc32(),armorWithEvacuation=new Crc32(),neitherWithEvacuation=new Crc32();
        for(const bytes of writes.slice()){
            const marker=decoder.decode(bytes);
            if(marker===mode3Marker)continue;
            append.call(beforeMode3,bytes);append.call(mode3Projection,bytes);
            if(marker===hospitalMarker)append.call(mode3Projection,new TextEncoder().encode(mode3Marker));
            for(let i=0;i<5;i++)if(!conditional.slice(i).includes(marker)){append.call(mergedStock[i],bytes);if(marker!==entryMarker&&marker!==evacuationMarker)append.call(historicalStock[i],bytes);}
            if(marker!==hospitalMarker){append.call(hospitalProjection,bytes);if(marker===resaleMarker)append.call(hospitalProjection,new TextEncoder().encode(hospitalMarker));}
            if(marker!==entryMarker&&marker!==evacuationMarker)append.call(externalBeforeGeneric,bytes);
            if(marker!==evacuationMarker)append.call(externalWithEntry,bytes);
            if(conditional.includes(marker))continue;
            append.call(beforeRepair,bytes);
            if(marker!==evacuationMarker){
                append.call(stockWithEntry,bytes);
                if(marker!==entryMarker){
                    append.call(stockWithRefinery,bytes);
                    if(marker!==refineryMarker){
                        append.call(stockWithDepot,bytes);
                        if(marker!==depotMarker)append.call(stockBeforeDepot,bytes);
                        if(marker!==navalMarker&&marker!==depotMarker)append.call(armorOnly,bytes);
                        if(marker!==navalMarker&&marker!==stockMarker&&marker!==depotMarker)append.call(priorStock,bytes);
                        if(marker!==navalMarker)append.call(armorWithDepot,bytes);
                        if(marker!==navalMarker&&marker!==stockMarker)append.call(neitherWithDepot,bytes);
                    }
                    if(marker!==navalMarker)append.call(armorWithRefinery,bytes);
                    if(marker!==navalMarker&&marker!==stockMarker)append.call(neitherWithRefinery,bytes);
                }
                if(marker!==navalMarker)append.call(armorWithEntry,bytes);
                if(marker!==navalMarker&&marker!==stockMarker)append.call(neitherWithEntry,bytes);
            }
            if(marker!==navalMarker)append.call(armorWithEvacuation,bytes);
            if(marker!==navalMarker&&marker!==stockMarker)append.call(neitherWithEvacuation,bytes);
        }
        expect(priorStock.get()).toBe(guardActual[0]);expect(stockBeforeDepot.get()).not.toBe(armorOnly.get());expect(armorOnly.get()).not.toBe(guardActual[0]);
        // Independent zlib reverse/reappend of the historical tail verifies
        // stock armor/naval projections both before and after the new marker.
        expect(stockBeforeDepot.get()).toBe(0x433fed83);
        expect(armorOnly.get()).toBe(0x721993b2);
        expect(stockWithDepot.get()).toBe(0xd981a77a);
        expect(stockWithRefinery.get()).toBe(0x7aa593b6);
        expect(stockWithEntry.get()).toBe(0xc0bd9e1d);
        // Keep exact incoming selected-stock identity and the historical no-repair generic projection.
        expect(externalBeforeGeneric.get()).toBe(0x63a1fc18);
        expect(historicalStock.map(c=>c.get())).toEqual([0x7aa593b6,0xc35a8ddb,0x30598dd3,0xc7cb52be,0x63a1fc18]);
        expect(mergedStock.map(c=>c.get())).toEqual([0x0782778f,0xb38d30a7,0xf9e1ea6c,0x776a633c,0x8e04362e]);
        expect(hospitalProjection.get()).toBe(beforeMode3.get());
        expect(beforeMode3.get()).not.toBe(mergedStock[3].get());
        expect(externalWithEntry.get()).toBe(0x867bac9c);
        expect(beforeRepair.get()).toBe(0x0782778f);
        expect(beforeMode3.get()).toBe(0x8e04362e);
        expect(mode3Projection.get()).toBe(stockHash);
        expect(stockHash).not.toBe(beforeMode3.get());
        expect(armorWithEvacuation.get()).toBe(0x6803ef19);
        expect(neitherWithEvacuation.get()).toBe(evacuationActual[0]);
        expect(armorWithEntry.get()).toBe(0xa50ba6ae);
        expect(neitherWithEntry.get()).toBe(entryActual[0]);
        expect(armorWithRefinery.get()).toBe(0x15d7f457);
        expect(neitherWithRefinery.get()).toBe(refineryActual[0]);
        expect(armorWithDepot.get()).toBe(0x427000ad);
        expect(neitherWithDepot.get()).toBe(depotActual[0]);
        const guardMarker="|stock-team-timed-guard-script-v1",oldStock=new Crc32();
        expect(writes.filter(bytes=>decoder.decode(bytes)===guardMarker)).toHaveLength(1);
        for(const bytes of writes)if(decoder.decode(bytes)!==guardMarker&&decoder.decode(bytes)!==navalMarker&&decoder.decode(bytes)!==repairMarker&&decoder.decode(bytes)!==airMarker&&decoder.decode(bytes)!==resaleMarker&&decoder.decode(bytes)!==hospitalMarker&&decoder.decode(bytes)!==mode3Marker&&decoder.decode(bytes)!==depotMarker&&decoder.decode(bytes)!==refineryMarker&&decoder.decode(bytes)!==entryMarker&&decoder.decode(bytes)!==evacuationMarker)append.call(oldStock,bytes);
        expect(oldStock.get()).not.toBe(armorOnly.get());expect(oldStock.get()).not.toBe(loopActual[0]);
        Engine.setActiveMod("authored-profile");expect(computeBeforeWait()).toBe(evacuationActual[0]);
    }finally{Crc32.prototype.append=append;Engine.setActiveEngine(oldEngine);Object.assign(e,old);if(oldTheaters)Engine.theaterSettings.set(EngineType.YurisRevenge,oldTheaters);else Engine.theaterSettings.delete(EngineType.YurisRevenge);}
});
