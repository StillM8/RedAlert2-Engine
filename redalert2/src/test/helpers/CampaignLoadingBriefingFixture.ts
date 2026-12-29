import { DataStream } from "@/data/DataStream";
import { MapFile } from "@/data/MapFile";
import { VirtualFile } from "@/data/vfs/VirtualFile";
import { MemArchive } from "@/data/vfs/MemArchive";
import { VirtualFileSystem } from "@/data/vfs/VirtualFileSystem";
import { CampaignCatalogService } from "@/campaign/CampaignService";
import { solidOverlayPack } from "./AuthoredRelayContent";
import { createCampaignLaunch } from "@/campaign/CampaignSession";
import { campaignLaunchToGameOptions, resolveNextCampaignLaunch } from "@/campaign/CampaignLaunch";

export const firstBrief = "First mission: inspect the supply yard.\nProceed to <checkpoint>.";
export const secondBrief = "Second mission: establish the checkpoint.";
export const fallbackBrief = "Fixture country background text.";
export const fixturePlayer = {name:"Fixture Player",countryId:0,colorId:0,teamId:-1,startPos:0};
const missionIni = `[first.map]
Briefing=Fixture:General
LSLoadBriefing=Fixture:First
[second.map]
Briefing=NOSTR:${secondBrief}
[inline.map]
LSLoadBriefing=Meet the team by the bridge.
[empty.map]
LSLoadBriefing=
Briefing=Fixture:General
[fallback.map]
LSLoadBriefing=Fixture:Unknown
Briefing=NOSTR:Use the authored general mission briefing.
[missing.map]
LSLoadBriefing=Fixture:Unknown
[long.map]
LSLoadBriefing=NOSTR:${"Inspect a supply crate and report its contents. ".repeat(60)}`;
const battleIni = "[Battles]\n1=ONE\n2=TWO\n[ONE]\nScenario=first.map\nNextScenario=second.map\nSide=0\n[TWO]\nScenario=second.map\nSide=0\n";

// Independent authored CSF data, not retail strings. The real CsfFile parser
// consumes a standard little-endian header, labels and inverted UTF-16LE text.
function csf(values: Record<string,string>): Uint8Array {
    const data:number[]=[];
    const word=(n:number)=>data.push(n&255,(n>>>8)&255,(n>>>16)&255,(n>>>24)&255);
    const bytes=(s:string)=>data.push(...new TextEncoder().encode(s));
    const entries=Object.entries(values);
    bytes(" FSC");word(3);word(entries.length);word(entries.length);word(0);word(1);
    for(const [label,value] of entries){
        bytes(" LBL");word(1);word(label.length);bytes(label);bytes(" RTS");word(value.length);
        for(let i=0;i<value.length;i++){const n=value.charCodeAt(i);data.push((~n)&255,(~(n>>8))&255);}
    }
    return Uint8Array.from(data);
}
export function briefingVfs(includeMission=true) {
    const archive=new MemArchive();
    const add=(name:string,data:string|Uint8Array)=>archive.addFile(new VirtualFile(new DataStream(typeof data==="string"?new TextEncoder().encode(data):data),name));
    add("battle.ini",battleIni);
    if(includeMission)add("mission.ini",missionIni);
    add("ra2.csf",csf({"Fixture:First":firstBrief,"Fixture:General":"General mission briefing text, not the load brief."}));
    const vfs=new VirtualFileSystem(undefined,{info(){},warn(){},error(){}});
    vfs.addArchive(archive,"fixture-campaign");
    return vfs;
}
export const briefingCases = [
    {name:"first",scenario:"first.map",expected:firstBrief,campaign:true},
    {name:"next",scenario:"second.map",expected:secondBrief,campaign:true},
    {name:"stale-entry",scenario:"second.map",expected:secondBrief,campaign:true},
    {name:"inline",scenario:"inline.map",expected:"Meet the team by the bridge.",campaign:true},
    {name:"empty",scenario:"empty.map",expected:"",campaign:true},
    {name:"general-fallback",scenario:"fallback.map",expected:"Use the authored general mission briefing.",campaign:true},
    {name:"missing-label",scenario:"missing.map",expected:undefined,campaign:true},
    {name:"missing-section",scenario:"unknown.map",expected:undefined,campaign:true},
    {name:"skirmish",scenario:"first.map",expected:undefined,campaign:false},
    {name:"cncnet",scenario:"first.map",expected:undefined,campaign:true},
    {name:"network",scenario:"first.map",expected:undefined,campaign:true},
    {name:"saved-matching",scenario:"second.map",expected:secondBrief,campaign:true},
    {name:"saved-stale",scenario:"unknown.map",expected:undefined,campaign:true},
    {name:"replay",scenario:"first.map",expected:firstBrief,campaign:true},
    {name:"long",scenario:"long.map",expected:"Inspect a supply crate and report its contents. ".repeat(60).trim(),campaign:true},
] as const;
export type BriefingCase=typeof briefingCases[number];
export function prepareBriefingFixture(c:BriefingCase){
    const vfs=briefingVfs(),catalog=new CampaignCatalogService(vfs,"ra2").load();
    const launch=createCampaignLaunch(catalog.campaigns[0])!;
    const next=resolveNextCampaignLaunch(launch,catalog)!;
    if(!next||next.mapFile!=="second.map")throw Error("Real next mission route not resolved");
    // A saved matching next launch retains its parsed briefing even if the
    // optional presentation source is unavailable. A stale nested definition
    // must not show the preceding mission's briefing for another scenario.
    const selected=c.name==="next"||c.name==="saved-matching"?next:launch;
    const opts:any=c.campaign?campaignLaunchToGameOptions(selected,{mapName:c.scenario,mapTitle:"Fixture "+c.scenario,humanPlayers:[fixturePlayer]}):
        {mapName:c.scenario,mapTitle:"Fixture skirmish",humanPlayers:[fixturePlayer]};
    if(c.name==="cncnet")opts.cncNetSession={};
    const mapFile=new MapFile().fromString(`[Basic]
MultiplayerOnly=${c.campaign?"no":"yes"}
${c.campaign?"Player=Blue":""}
[Map]
Size=0,0,32,32
LocalSize=2,3,27,26
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=25025
`);
    return {opts,mapFile,vfs:c.name.startsWith("saved-")?briefingVfs(false):vfs,singlePlayer:c.name!=="network"};
}
