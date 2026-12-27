import {expect,test} from "bun:test";
import {resolveAresBountyAward,applyAresBountyAward} from "@/extensions/ares/AresBounty";
const values={enabled:true,display:true,value:75,rookieValue:75,veteranValue:125,eliteValue:250};
function setup(){
    const credited:any={credits:100,country:{givesBounty:true},getOwnedObjectsByType:()=>[]};
    const current:any={credits:30,country:{givesBounty:true},getOwnedObjectsByType:()=>[]};
    const victimHouse:any={credits:0,country:{givesBounty:true}};
    const source:any={id:12,owner:current,isTechno:()=>true,isSpawned:true,isDestroyed:false,isDisposed:false,rules:{aresBounty:values}};
    current.getOwnedObjectById=(id:number)=>id===12?source:undefined;
    const target:any={owner:victimHouse,isTechno:()=>true,rules:{aresBounty:values}};
    const game:any={rules:{general:{bountyEnablers:[]}},
        world:{hasObjectId:(id:number)=>id===12,getObjectById:(id:number)=>id===12?source:undefined},
        areFriendly:(a:any,b:any)=>a.owner===b.owner};
    return {game,credited,current,victimHouse,source,target};
}
test("only an exact live source bound to its new owner changes the bounty payee",()=>{
    const {game,credited,current,source,target}=setup();
    const award=resolveAresBountyAward(game,{obj:source,player:credited},target)!;
    expect(award.player).toBe(current);
    expect(award.source).toBe(source);
    expect(award.displayRecipient).toBe(source);
    expect([credited.credits,current.credits]).toEqual([100,30]);
    expect(applyAresBountyAward(award).appliedAmount).toBe(75);
    expect([credited.credits,current.credits]).toEqual([100,105]);
});
for(const issue of ["dead","disposed","unspawned","no-world","missing-id","wrong-world-identity","missing-owner-registration","wrong-owner-identity","invalid-id"] as const)
test("unresolved or stale "+issue+" preserves credited payee",()=>{
    const {game,credited,current,source,target}=setup();
    switch(issue){
        case "dead": source.isDestroyed=true; break;
        case "disposed": source.isDisposed=true; break;
        case "unspawned": source.isSpawned=false; break;
        case "no-world": delete game.world; break;
        case "missing-id": game.world.hasObjectId=()=>false;break;
        case "wrong-world-identity": game.world.getObjectById=()=>({...source});break;
        case "missing-owner-registration": delete current.getOwnedObjectById;break;
        case "wrong-owner-identity": current.getOwnedObjectById=()=>({...source});break;
        case "invalid-id": source.id=Number.NaN;break;
    }
    const award=resolveAresBountyAward(game,{obj:source,player:credited},target)!;
    expect(award.player).toBe(credited);
    expect(applyAresBountyAward(award).appliedAmount).toBe(75);
    expect([credited.credits,current.credits]).toEqual([175,30]);
});
test("fallback alliance and enabler gates use credited player rather than stale source owner",()=>{
    const {game,credited,current,source,target,victimHouse}=setup();
    source.isDisposed=true;
    game.rules.general.bountyEnablers=["Ledger"];
    credited.getOwnedObjectsByType=()=>[{name:"LEDGER"}];
    game.areFriendly=(a:any,b:any)=>a.owner===current&&b.owner===victimHouse;
    expect(resolveAresBountyAward(game,{obj:source,player:credited},target)?.player).toBe(credited);
    game.areFriendly=(a:any,b:any)=>a.owner===credited&&b.owner===victimHouse;
    expect(resolveAresBountyAward(game,{obj:source,player:credited},target)).toBeUndefined();
    game.areFriendly=()=>false;
    credited.getOwnedObjectsByType=()=>[];
    current.getOwnedObjectsByType=()=>[{name:"Ledger"}];
    expect(resolveAresBountyAward(game,{obj:source,player:credited},target)).toBeUndefined();
    expect([credited.credits,current.credits]).toEqual([100,30]);
});
test("uncredited or absent source still cannot receive bounty",()=>{
    const {game,credited,source,target}=setup();
    expect(resolveAresBountyAward(game,{obj:source},target)).toBeUndefined();
    expect(resolveAresBountyAward(game,{player:credited},target)).toBeUndefined();
});
