import { expect, test } from "bun:test";
import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { ObjectType } from "@/engine/type/ObjectType";
import { BuildStatus } from "@/game/gameobject/Building";
import { QueueType, QueueStatus } from "@/game/player/production/ProductionQueue";
import { CampaignSelectionScreen } from "@/gui/screen/mainMenu/campaign/CampaignSelectionScreen";
import { PreferredHostOpts } from "@/gui/screen/mainMenu/lobby/PreferredHostOpts";
import { applyCampaignLaunchToParams } from "@/campaign/CampaignLaunch";
import { startBranchingCampaign, campaignCatalog } from "@/test/helpers/BranchingCampaign";
import { startAuthoredNpatchSkirmish } from "@/test/helpers/AuthoredNpatchSkirmish";
import { rules, art, solidOverlayPack } from "@/test/helpers/AuthoredRelayContent";
import { Replay } from "@/network/gamestate/Replay";
import type { NpatchEdition } from "@/extensions/npatch/Edition";

const overlay = new IniFile(`[General]
BuildSpeed=0.08
BuildupTime=0.05
MaximumQueuedObjects=5
[DEPOT]
ConstructionYard=yes
Factory=BuildingType
BaseNormal=yes
Power=100
Sight=12
[BuildingTypes]
1=FIELD
2=PLAINFIELD
3=LOCKEDFIELD
[LOCKEDFIELD]
Strength=300
Owner=Indigo,Ochre
TechLevel=-1
Cost=90
Prerequisite=DEPOT
BuildCat=Tech
SuperWeapon=Signal
[FIELD]
Strength=300
Owner=Indigo,Ochre
TechLevel=1
BuildCat=Tech
Cost=120
Prerequisite=DEPOT
Adjacent=8
BaseNormal=yes
Power=0
SuperWeapon=Signal
[PLAINFIELD]
Strength=300
Owner=Indigo,Ochre
TechLevel=1
BuildCat=Tech
Cost=90
Prerequisite=DEPOT
Adjacent=8
BaseNormal=yes
Power=0
SuperWeapon=GuardSignal
[SuperWeaponTypes]
1=Signal
2=GuardSignal
[Signal]
Type=PsychicReveal
IsPowered=no
DisableableFromShell=yes
RechargeTime=0.01
SW.FireIntoShroud=yes
[GuardSignal]
Type=PsychicReveal
IsPowered=no
DisableableFromShell=no
RechargeTime=0.01
SW.FireIntoShroud=yes`);
const artOverlay = new IniFile("[FIELD]\nFoundation=1x1\n[PLAINFIELD]\nFoundation=1x1\n[LOCKEDFIELD]\nFoundation=1x1");
const addCampaign = (map: string) => map
    .replace("Credits=10", "Credits=2000\nTechLevel=10")
    .replace("[Structures]", "[Structures]\n1=Lead,DEPOT,256,18,18,0,None,0,0,1,Lead,0,0,0,0,0")
    .replace("[Tags]", "[Tags]\nPRODTAG=0,Start production,PROD")
    .replace("[Triggers]", "[Triggers]\nPROD=Lead,<none>,Enable production,0,1,1,1,0")
    .replace("[Events]", "[Events]\nPROD=1,8,0,0")
    .replace("[Actions]", "[Actions]\nPROD=1,3,0,Lead,0,0,0,0,0");

async function launchFromMenu() {
    const calls: any[] = [];
    const screen = new CampaignSelectionScreen({get:k=>k,has:()=>false}, {render:()=>[{}]},
        {goToScreen:(type,params)=>calls.push({type,params})}, undefined, {catalog:campaignCatalog});
    screen.setController({toggleMainVideo(){},setMainComponent(){},setSidebarButtons(){},showSidebarButtons(){}} as any);
    await screen.onEnter({});
    screen.setDifficulty("hard");
    screen.launchSelected();
    return calls[0].params;
}
function skirmish(edition: NpatchEdition) {
    const map = new MapFile().fromString(`[Basic]
Name=Offline option control
MultiplayerOnly=yes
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
[Structures]
0=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,26,25,0,None,0,0,1,Guard,0,0,0,0,0
2=Blue,FIELD,256,20,19,0,None,0,0,1,Guard,0,0,0,0,0
3=Blue,PLAINFIELD,256,21,19,0,None,0,0,1,Guard,0,0,0,0,0`);
    const b = startAuthoredNpatchSkirmish(rules.clone().mergeWith(overlay),map,edition,art.clone().mergeWith(artOverlay));
    return {...b, step(n=1){while(n-->0)b.turns.doGameTurn(b.game.currentTick*b.turns.getTurnMillis());},
        dispose(){b.turns.dispose();b.game.dispose();}};
}
function available(b:any, name:string) {
    const r=b.game.rules.getObject(name,ObjectType.Building);
    return b.local.production.isAvailableForProduction(r);
}

for (const edition of ["extended-169","none"] as const) {
    test(`${edition}: persisted disabled skirmish option stays disabled in skirmish; menu normalizes campaign overrides`, async()=>{
        const b=skirmish(edition);
        let persisted: string;
        try {
            b.step(10);
            const preferred=new PreferredHostOpts().applyGameOpts(b.game.gameOpts);
            persisted=preferred.serialize();
            expect(new PreferredHostOpts().unserialize(persisted).superWeapons).toBe(false);
            expect(available(b,"FIELD")).toBe(false);
            expect(available(b,"PLAINFIELD")).toBe(true);
            expect(b.local.superWeaponsTrait.has("Signal")).toBe(false);
            expect(b.local.superWeaponsTrait.has("GuardSignal")).toBe(true);
            b.actions.queueForProduction(QueueType.Structures,ObjectType.Building,"FIELD",1);
            b.step(2);
            expect(b.local.production.getQueue(QueueType.Structures).currentSize).toBe(0);
        } finally { b.dispose(); }
        const launch=await launchFromMenu();
        expect(launch.gameOpts.superWeapons).toBe(true);
        const stale=new PreferredHostOpts().unserialize(persisted!);
        const adapted=applyCampaignLaunchToParams({...launch,gameOpts:{...launch.gameOpts,superWeapons:stale.superWeapons}});
        expect(adapted.gameOpts.superWeapons).toBe(true);
        expect(stale.superWeapons).toBe(false);
        expect(new PreferredHostOpts().unserialize(persisted!).superWeapons).toBe(false);
    });
    test(`${edition}: stale false in actual campaign runtime cannot suppress provider's paid production and restore`, async()=>{
        const launch=await launchFromMenu();
        // Simulates legacy replay or an alternate caller that bypasses normalization.
        const stale={...launch.gameOpts,superWeapons:false};
        const b=startBranchingCampaign(undefined,stale,1,addCampaign,{edition:"none",npatchEdition:edition,rulesOverlay:overlay,artOverlay});
        let cold: ReturnType<typeof startBranchingCampaign> | undefined;
        try {
            b.step(5);
            expect(b.game.campaignMode).toBe(true);
            expect(stale.superWeapons).toBe(false);
            expect(b.local.production.productionEnabled).toBe(true);
            expect(available(b,"FIELD")).toBe(true);
            expect(available(b,"PLAINFIELD")).toBe(true);
            expect(b.local.superWeaponsTrait.has("Signal")).toBe(false);
            expect(available(b,"LOCKEDFIELD")).toBe(false); // authored TechLevel veto remains
            const before=b.local.credits;
            const q=b.local.production.getQueue(QueueType.Structures);
            b.actions.queueForProduction(QueueType.Structures,ObjectType.Building,"FIELD",1);
            for(let i=0;i<200&&q.status!==QueueStatus.Ready;i++)b.step();
            expect(q.status).toBe(QueueStatus.Ready);
            expect(before-b.local.credits).toBe(120);
            const worker=b.game.getConstructionWorker(b.local);
            const sites=[];
            for(let x=16;x<27;x++)for(let y=16;y<26;y++){
                const site=b.game.map.tiles.getByMapCoords(x,y);
                if(site&&worker.canPlaceAt("FIELD",site,{normalizedTile:true}))sites.push(site);
            }
            expect(sites.length).toBeGreaterThan(0);
            b.actions.placeBuilding("FIELD",sites[0].rx,sites[0].ry);
            const provider=()=>b.local.getOwnedObjects().find(o=>o.name==="FIELD") as any;
            for(let i=0;i<900&&provider()?.buildStatus!==BuildStatus.Ready;i++)b.step();
            expect(provider()?.buildStatus).toBe(BuildStatus.Ready);
            b.step(12);
            expect(b.local.superWeaponsTrait.has("Signal")).toBe(true);
            const recorded=new Replay();recorded.unserialize(b.checkpoint());
            recorded.actionRecords=[...b.replay.actionRecords];
            expect(recorded.actionRecords).toHaveLength(2);
            const save=new Replay();save.unserialize(recorded.serialize());
            cold=startBranchingCampaign(save,save.gameOpts,1,addCampaign,{edition:"none",npatchEdition:edition,rulesOverlay:overlay,artOverlay});
            cold.step(save.finishedTick);
            expect(cold.game.getHash()).toBe(b.game.getHash());
            expect(available(cold,"LOCKEDFIELD")).toBe(false);
            b.actions.activateSuperWeapon("Signal",{rx:22,ry:22});cold.actions.activateSuperWeapon("Signal",{rx:22,ry:22});
            b.step(2);cold.step(2);
            expect(b.local.superWeaponsTrait.get("Signal").shotsFired).toBe(1);
            expect(cold.game.getHash()).toBe(b.game.getHash());
        } finally { cold?.dispose();b.dispose(); }
    });
}
