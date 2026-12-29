// Independent authored map timer triggers: each difficulty enables exactly
// one local objective flag before the shared, player-driven relay victory.
export function difficultyMaskMap(map: string): string {
    return map.replace("[Tags]","[Tags]\nETAG=0,easy,E\nNTAG=0,normal,N\nHTAG=0,hard,H")
        .replace("[Triggers]","[Triggers]\nE=Lead,<none>,easy,0,1,0,0,0\nN=Lead,<none>,normal,0,0,1,0,0\nH=Lead,<none>,hard,0,0,0,1,0")
        .replace("[Events]","[Events]\nE=1,13,0,1\nN=1,13,0,1\nH=1,13,0,1")
        .replace("[Actions]","[Actions]\nE=1,56,0,30,0,0,0,0,0\nN=1,56,0,31,0,0,0,0,0\nH=1,56,0,32,0,0,0,0,0");
}
export const difficultyFlags=(game:any)=>[30,31,32].map(i=>game.triggers.getLocalVariable(i));
