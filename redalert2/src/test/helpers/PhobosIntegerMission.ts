import { startBranchingCampaign } from "./BranchingCampaign";
import { IniFile } from "@/data/IniFile";
import { readPackageProfileDeclaration, resolvePackageProfile } from "@/content/PackageProfile";
import { resolvePhobosEdition } from "@/extensions/phobos/MissionVariables";
import type { Replay } from "@/network/gamestate/Replay";
export function integerMission(token = "phobos-0.4.0.2", resume?:Replay, changeMap:(s:string)=>string = s=>s) {
    const manifest=new IniFile("[General]\nBaseProfile=yr\nExtensions="+token);
    const edition=resolvePhobosEdition(resolvePackageProfile(readPackageProfileDeclaration(manifest.getSection("General"))).extensions);
    const rulesOverlay=new IniFile("[VariableNames]\n7=Shared slot in rules,70000\n11=Wide value,256\n1=Alternate,0");
    const source=(s:string)=>s.replace("7=BeaconArmed,0","7=Shared slot in mission,-3\n17=Observed,0\n18=Postrestore,0\n19=Control,0\n20=Applied,0")
        .replace("[Triggers]","[Triggers]\nOBS=Lead,<none>,Counters,0,1,1,1,0\nPOST=Lead,<none>,Continued,0,1,1,1,0\nCONTROL=Lead,<none>,Missing,0,1,1,1,0")
        .replace("[Tags]","[Tags]\nT1=0,Gate one,OBS\nT2=0,Gate two,POST\nT3=0,Ignore unknown,CONTROL")
        .replace("[Events]","[Events]\nOBS=2,502,2,7,-15,508,2,7,70015\nPOST=1,532,2,7,11\nCONTROL=1,502,2,999,0")
        .replace("[Actions]","[Actions]\nOBS=1,56,0,17,0,0,0,0,A\nPOST=1,56,0,18,0,0,0,0,A\nCONTROL=1,56,0,19,0,0,0,0,A")
        .replace(/^PRIMARY=5,.+$/m,"PRIMARY=3,501,0,7,3,5,0,0,A,504,0,7,2,7,1,0,A,56,0,20,0,0,0,0,A")
        .replace(/^ALTERNATE=5,.+$/m,"ALTERNATE=1,504,0,7,8,11,1,1,A");
    const run=startBranchingCampaign(resume,undefined,1,s=>changeMap(source(s)),{edition,rulesOverlay});
    const read=()=>{const t=run.game.triggers,v=t.phobosVariables;return [
        v?.read(false,7)??null,v?.read(true,7)??null,v?.read(true,11)??null,
        t.getLocalVariable(17),t.getLocalVariable(18),t.getLocalVariable(19),t.getLocalVariable(20),
    ];};
    return {...run,read};
}
