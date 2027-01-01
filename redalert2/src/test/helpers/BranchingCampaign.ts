import type { YrAreaArmorProfile } from "@/game/rules/YrOrdinaryAreaArmorPolicy";
import type { NpatchEdition } from "@/extensions/npatch/Edition";
import type { PhobosEdition } from "@/extensions/phobos/MissionVariables";
// A complete, independently authored mission. The map has two friendly couriers:
// selecting either lights a four-second beacon, then a scripted win selects the
// corresponding continuation. Only the terrain image is a fixture; game, units,
// trigger reader, turn manager, action executors, saves and mission routing are real.
import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { TerrainType } from "@/engine/type/TerrainType";
import { GameFactory } from "@/game/GameFactory";
import { BoxedVar } from "@/util/BoxedVar";
import { UnitSelectionHandler } from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { Replay } from "@/network/gamestate/Replay";
import { captureExtensionState, restoreExtensionState } from "@/game/state/ExtensionStateSnapshot";
import { captureWorldState, restoreWorldState } from "@/game/state/WorldStateSnapshot";
import { rules, art, solidOverlayPack } from "./AuthoredRelayContent";
import { parseCampaignIni } from "@/campaign/CampaignIniParser";
import { createCampaignLaunch } from "@/campaign/CampaignSession";
import { campaignLaunchToGameScreenParams } from "@/campaign/CampaignLaunch";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { ActionsApi } from "@/game/api/ActionsApi";
import { ReplayRecorder } from "@/network/gamestate/ReplayRecorder";
import { GameStatus } from "@/game/Game";

export const routes = {
    primary: "ridge.map", alternate: "river.map", intro: "beacon.map",
};
export const campaignCatalog = parseCampaignIni({ battle: [{ fileName: "battlemd.ini", ini: new IniFile(
    "[Battles]\n1=BEACON\n2=RIDGE\n3=RIVER\n[BEACON]\nScenario=beacon.map\nNextScenario=ridge.map\nAltNextScenario=river.map\nSide=0\n[RIDGE]\nScenario=ridge.map\nSide=0\n[RIVER]\nScenario=river.map\nSide=0\n"
) }], battleClients: [], mission: [], mapSelection: [], ui: [] });

const ops = (...actions: [number, string | number][]) =>
    [actions.length, ...actions.flatMap(([id,p2]) => [id, 0, p2, 0, 0, 0, 0, 0])].join(",");
export function mapText(outcome: 1 | 2 = 1) {
    return `[Basic]
Name=Relay beacon
NewINIFormat=4
Player=Lead
HomeCell=99
NextScenario=ridge.map
AltNextScenario=river.map
[Map]
Size=0,0,24,24
LocalSize=2,3,19,18
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=19019
1=26026
99=19019
[Houses]
0=Lead
1=Guard
[Lead]
Country=Indigo
PlayerControl=yes
Credits=10
Color=Blue
[Guard]
Country=Ochre
Color=Red
[Structures]
0=Guard,DEPOT,256,22,22,0,None,0,0,1,Guard,0,0,0,0,0
[Infantry]
0=Lead,MECHANIC,256,20,22,1,Guard,0,PRIMARYTAG,0,0,0,0
1=Lead,MECHANIC,256,20,21,1,Guard,0,ALTTAG,0,0,0,0
[VariableNames]
1=AlternateRoute,1
7=BeaconArmed,0
[Tags]
PRIMARYTAG=0,West courier,PRIMARY
ALTTAG=0,East courier,ALTERNATE
TIMERTAG=0,Delay,COUNTDOWN
WINTAG=0,Finish,VICTORY
[Triggers]
PRIMARY=Lead,<none>,Take the ridge,0,1,1,1,0
ALTERNATE=Lead,<none>,Take the river,0,1,1,1,0
COUNTDOWN=Lead,<none>,Light beacon,1,1,1,1,0
VICTORY=Lead,<none>,Confirm route,0,1,1,1,0
[Events]
PRIMARY=1,33,0,0
ALTERNATE=1,33,0,0
COUNTDOWN=2,13,0,4,36,0,7
VICTORY=1,36,0,8
[Actions]
PRIMARY=${ops([29,1],[56,7],[53,"COUNTDOWN"],[54,"ALTERNATE"],[54,"PRIMARY"])}
ALTERNATE=${ops([28,1],[56,7],[53,"COUNTDOWN"],[54,"PRIMARY"],[54,"ALTERNATE"])}
COUNTDOWN=${ops([56,8],[57,7])}
VICTORY=${ops([outcome,"Lead"])}
`;
}
export function startBranchingCampaign(resume?: Replay, opts = campaignLaunchToGameScreenParams(
    createCampaignLaunch(campaignCatalog.campaigns[0], { difficulty: "hard" })!).gameOpts, authoredResult: 1 | 2 = 1,
    transformMap: (source: string) => string = source => source,
    profile?: {edition:PhobosEdition; rulesOverlay?:IniFile; inheritance?:boolean; npatchEdition?:NpatchEdition; artOverlay?:IniFile; yrAreaArmorProfile?:YrAreaArmorProfile},
    isSinglePlayer = true, viewerReplay = false, shippingRoster: boolean | string = viewerReplay) {
    const options = { ...opts, gameSpeed: 5, credits: 0, unitCount: 0, maxSlots: 2,
        shortGame: false, cratesAppear: false, superWeapons: false,
        humanPlayers: shippingRoster ? [{ name:typeof shippingRoster === "string" ? shippingRoster : "Commander", countryId: 0, colorId: 0, startPos: 0, teamId: 0 }] : [],
        aiPlayers: [] };
    const map = new MapFile();
    const inheritance=profile?.edition==="0.4.0.2" && !!profile.inheritance;
    map.setPhobosInheritance(inheritance);
    map.configurePhobosTriggerEdition(profile?.edition ?? "none");
    map.fromString(transformMap(mapText(authoredResult)));
    const terrain = {getTileImage: () => ({ terrainType: TerrainType.Clear, rampType: 0, height: 0 }),
        isCliffTile: () => false, isHighBridgeBoundaryTile: () => false};
    const scopedArt=profile?.artOverlay?art.clone().mergeWith(profile.artOverlay):art;
    const game = GameFactory.create(map as any, terrain, rules.clone().setPhobosInheritance(inheritance), scopedArt, new IniFile(), profile?.rulesOverlay ?? new IniFile(), [],
        71, 1, options as any, {getById(){ throw new Error("Campaign does not use skirmish mode"); }} as any, isSinglePlayer,
        {}, undefined, new BoxedVar(false), new BoxedVar(-1), undefined, "legacy", profile?.npatchEdition ?? "none", profile?.edition ?? "none", undefined, profile?.yrAreaArmorProfile);
    // Exercise the same local-session resolution as the shipping Loader
    // and Screen when an actual launch nickname is supplied.
    const local = shippingRoster && isSinglePlayer && !viewerReplay
        ? game.resolveLocalPlayerForSession(options.humanPlayers[0].name)
        : game.getPlayerByHouseName("Lead");
    game.init(viewerReplay ? undefined : local); game.start();
    const replay = new Replay(); replay.gameOpts = options; replay.name = "Relay beacon";
    if (resume) {
        replay.actionRecords = [...resume.actionRecords];
        replay.eventRecords = [...resume.eventRecords];
        replay.hashCheckpoints = [...resume.hashCheckpoints];
    }
    const factory = new ActionFactory();
    new ActionFactoryReg().register(factory, game, local.name);
    const queue = new ActionQueue();
    const turns = (()=>{try{return new SoloPlayTurnManager(game, local, queue, undefined, new ReplayRecorder(game, replay),
        resume ? {
            records: resume.actionRecords, hashCheckpoints: resume.hashCheckpoints, untilTick: resume.finishedTick!, actionFactory: factory,
            extensionState: resume.extensionState, worldState: resume.worldState,
            restoreExtensionState: state => restoreExtensionState(game, state, { strict:true, pendingSelectionPolicy:"solo-resume", superWeaponWorld:game }),
            restoreWorldState: state => restoreWorldState(game, state, { strict:true,
                createObject:(type,name)=>game.createObject(type,name),
                spawnObject:(obj,tile)=>game.restoreSpawnedObject(obj,tile), unspawnObject:obj=>game.restoreUnspawnedObject(obj) }),
        } : undefined);}catch(error){game.dispose();throw error;}})();
    turns.init();
    return {game, local, replay, queue, turns, actions: new ActionsApi(game as any, factory, queue, local),
        status() {
            return { tick: game.currentTick, armed: game.triggers.getLocalVariable("7"),
                alternate: game.isCampaignGlobalVariableEnabled(1), ended: game.status === GameStatus.Ended,
                victory: game.campaignResult?.victory ?? false, next: game.campaignResult?.nextScenario ?? null };
        },
        select(route: "primary" | "alternate") {
            const unit = game.world.getAllObjects().find((o:any) =>
                o.name === "MECHANIC" && o.tile.ry === (route === "alternate" ? 21 : 22));
            if (!unit) throw new Error("Missing authored courier: "+route);
            const selection = game.getUnitSelection();
            new UnitSelectionHandler(undefined, undefined, local, selection, undefined, 2).selectSingleUnit(unit);
        },
        step(n=1) { for (let i=0;i<n && game.status !== GameStatus.Ended;i++)
            turns.doGameTurn(game.currentTick * turns.getTurnMillis()); },
        checkpoint(recorded = false) {
            // Unit-level qualification without loading the browser renderer. The Chromium gate
            // separately invokes the shipping GameScreen.saveGame against Browser file storage.
            const save = new Replay(); Object.assign(save, {gameOpts:options, name:replay.name,
                extensionState:captureExtensionState(game),worldState:captureWorldState(game)});
            if (recorded) {
                save.actionRecords = [...replay.actionRecords];
                save.eventRecords = [...replay.eventRecords];
                save.hashCheckpoints = [...replay.hashCheckpoints];
            }
            const pending=turns.capturePendingSoloCampaignSelections();
            if (pending) save.extensionState={...save.extensionState as object,pendingSoloCampaignSelections:pending};
            save.finish(game.currentTick); return save.serialize();
        },
        dispose() { turns.dispose(); game.dispose(); },
    };
}
