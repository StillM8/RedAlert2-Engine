import { outcomeIdentityMap } from "./CampaignOutcomeIdentity";
// Independently authored no-Win/Lose/ForceEnd mission. Both AI houses
// retain genuine assets, Support is allied with Lead, Guard remains hostile.
export function exhaustionMap(source:string,target:"Lead"|"Guard"|"Support"|"None"="Lead"){
    return outcomeIdentityMap(source,"Support")
        .replace("1=Lead,MECHANIC,256,20,21,1,Guard,0,ALTTAG,0,0,0,0",
            "1=Lead,MECHANIC,256,20,21,1,Guard,0,ALTTAG,0,0,0,0\n2=Support,MECHANIC,256,25,21,1,Guard,0,None,0,0,0,0")
        .replace(/^VICTORY=1,[12],0,Support,0,0,0,0,0$/m,
            target==="None"?"VICTORY=1,56,0,9,0,0,0,0,0":`VICTORY=1,119,0,${target},0,0,0,0,0`)
        .replace("7=BeaconArmed,0","7=BeaconArmed,0\n9=NoOutcome,0");
}
