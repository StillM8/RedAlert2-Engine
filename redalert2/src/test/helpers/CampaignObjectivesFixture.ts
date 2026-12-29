import { briefingCases, briefingVfs, prepareBriefingFixture } from "./CampaignLoadingBriefingFixture";
import { DataStream } from "@/data/DataStream";
import { MemArchive } from "@/data/vfs/MemArchive";
import { VirtualFile } from "@/data/vfs/VirtualFile";

export const generalText="General mission briefing text, not the load brief.";
export const longText=("Check the depot and <checkpoint>. ".repeat(100)).trim();
export const objectiveCases=[
    {name:"first",fixture:"first",expected:generalText},
    {name:"next",fixture:"next",expected:"Second mission: establish the checkpoint."},
    {name:"stale-entry",fixture:"stale-entry",expected:"Second mission: establish the checkpoint."},
    {name:"loading-only",fixture:"inline",expected:undefined},
    {name:"loading-empty-general-present",fixture:"empty",expected:generalText},
    {name:"missing-general",fixture:"missing-label",expected:undefined},
    {name:"general-only-fallback",fixture:"general-fallback",expected:"Use the authored general mission briefing."},
    {name:"saved-general",fixture:"saved-matching",expected:"Second mission: establish the checkpoint."},
    {name:"saved-stale",fixture:"saved-stale",expected:undefined},
    {name:"long",fixture:"long",expected:longText},
    {name:"general-empty",fixture:"long",expected:undefined},
    {name:"general-unresolved",fixture:"long",expected:undefined},
    {name:"skirmish",fixture:"skirmish",expected:undefined},
    {name:"observer",fixture:"first",expected:undefined},
    {name:"network",fixture:"first",expected:undefined},
    {name:"cncnet",fixture:"first",expected:undefined},
] as const;
export type ObjectiveCase=typeof objectiveCases[number];
export function prepareObjectivesFixture(c:ObjectiveCase) {
    const source=briefingCases.find(b=>b.name===c.fixture)!;
    const f=prepareBriefingFixture(source);
    if(["long","general-empty","general-unresolved"].includes(c.name)) {
        // A new authored mission source with independent actual prose and
        // distinct loading text. No retail content.
        const vfs=briefingVfs(false),archive=new MemArchive();
        archive.addFile(new VirtualFile(new DataStream(new TextEncoder().encode(
            "[long.map]\nBriefing="+(c.name==="long"?"NOSTR:"+longText:c.name==="general-empty"?"":"Fixture:Unresolved")+"\nLSLoadBriefing=NOSTR:Loading-only text."
        )),"mission.ini"));
        vfs.addArchive(archive,"objective-long");f.vfs=vfs;
    }
    if(c.name==="cncnet")f.opts.cncNetSession={};
    return f;
}
