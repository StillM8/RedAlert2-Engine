// Authored global set / clear plus local-only marker on real courier
// selection; the next map consumes each independently.
export function earnCampaignObjectives(map:string):string {
    return map.replace(/^(PRIMARY=)5,(.+)$/m,(_,key,old)=>key+"10,"+old+
        ",28,0,7,0,0,0,0,0,29,0,8,0,0,0,0,0,56,0,33,0,0,0,0,0,28,0,49,0,0,0,0,0,28,0,50,0,0,0,0,0")
        .replace(/^(ALTERNATE=)5,(.+)$/m,(_,key,old)=>key+"10,"+old+
        ",28,0,7,0,0,0,0,0,29,0,8,0,0,0,0,0,56,0,33,0,0,0,0,0,28,0,49,0,0,0,0,0,28,0,50,0,0,0,0,0")
        // The engine commits remaining actions of a firing after its win
        // event. Score must read the final committed slot, not the early event.
        .replace(/^(VICTORY=)1,([12],0,Lead,.+)$/m,(_,key,old)=>key+"2,"+old+",28,0,9,0,0,0,0,0");
}
export function consumeCampaignObjectives(map:string):string {
    return map.replace("[Tags]","[Tags]\nGT=0,global set,GS\nCT=0,global clear,GC\nLT=0,local clear,LC")
        .replace("[Triggers]","[Triggers]\nGS=Lead,<none>,global set,0,1,1,1,0\nGC=Lead,<none>,global cleared,0,1,1,1,0\nLC=Lead,<none>,local cleared,0,1,1,1,0")
        .replace("[Events]","[Events]\nGS=1,27,0,7\nGC=1,28,0,8\nLC=1,37,0,33")
        .replace("[Actions]","[Actions]\nGS=1,56,0,30,0,0,0,0,0\nGC=1,56,0,31,0,0,0,0,0\nLC=1,56,0,32,0,0,0,0,0");
}
export const objectiveState=(g:any)=>({globals:[7,8,49,50].map(i=>g.triggers.getGlobalVariable(i)),
    locals:[30,31,32,33].map(i=>g.triggers.getLocalVariable(i)),tick:g.currentTick,hash:g.getHash()});
