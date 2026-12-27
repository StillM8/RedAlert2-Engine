// Real authored mission with optional deferred-release AllowWin hold and
// optional friendly third (or hostile named) outcome target.
export function outcomeIdentityMap(source:string,target:"Lead"|"Guard"|"Support"="Lead",hold=false) {
    let map=source.replace(/^(VICTORY=1,[12],0,)Lead,/m,"$1"+target+",");
    if(target==="Support") map=map
        .replace("1=Guard\n[Lead]","1=Guard\n2=Support\n[Lead]")
        .replace("Credits=10\nColor=Blue","Credits=10\nColor=Blue\nAllies=Support")
        .replace("Color=Red\n[Structures]","Color=Red\n[Support]\nCountry=Ochre\nColor=Blue\nAllies=Lead\n[Structures]");
    if(hold) map=map
        .replace("[Tags]","[Tags]\nHOLDTAG=2,Await release,HOLD\nRELEASETAG=0,Release hold,RELEASE")
        .replace("[Triggers]","[Triggers]\nHOLD=Lead,<none>,Hold victory,1,1,1,1,0\nRELEASE=Lead,<none>,Release victory,0,1,1,1,0")
        .replace("[Events]","[Events]\nHOLD=1,13,0,40\nRELEASE=1,13,0,8")
        .replace("[Actions]","[Actions]\nHOLD=1,15,0,0,0,0,0,0,0\nRELEASE=1,70,0,HOLDTAG,0,0,0,0,0");
    return map;
}
