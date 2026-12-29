import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {runNestedControllerLinks} from "./NpatchNestedControllerLinks";

/** Two independently reconstructed real acquisition / boarding sequences.
 * World restore displaces and rebinds the actual links; the extension is only
 * permitted to confirm the exact restored two-edge graph. */
export function rebindNestedController(killCraft:boolean) {
 const capture=(g:any)=>JSON.parse(JSON.stringify({world:captureWorldState(g),extension:captureExtensionState(g)}));
 let save:any, hash=0, restored=false, snapshotExact=false, displaced=false, tick=0, movingTick:number|null=null;
 const left:number[]=[],right:number[]=[],rejected:string[]=[];
 const source=runNestedControllerLinks("extended-169",true,killCraft,false,false,{hashes:left,atNested:g=>{
    save=capture(g);hash=g.getHash();tick=g.currentTick;
 },moving:(g,rider)=>{
    const e=captureExtensionState(g);
    if(e.mindControllerStates?.some(entry=>entry.objectId===rider.id))throw Error("Admitted active craft movement");
    const before=g.getHash();
    try{restoreExtensionState(g,save.extension,{strict:true,superWeaponWorld:g});}
    catch{if(g.getHash()!==before)throw Error("Changed active craft on rejection");movingTick=g.currentTick;return;}
    throw Error("Admitted settled marker while craft is moving");
 }});
 const rebound=runNestedControllerLinks("extended-169",true,killCraft,false,false,{hashes:right,atNested:(g,rider,victim,inner,outer)=>{
    const spare=g.world.getAllObjects().find((o:any)=>o.name==="VAN"&&o.isSpawned&&o.owner===inner.owner);
    const record=(s:any)=>s.mindControllerStates.find((e:any)=>e.objectId===rider.id);
    const subj=(s:any)=>s.mindControlStates.find((e:any)=>e.objectId===victim.id);
    if(!spare||record(save.extension)?.heldTransportId!==inner.id||record(save.extension)?.outerLandingCraftId!==outer.id)
        throw Error("Missing actual nested transport checkpoint identities");
    const apply=(e:any)=>restoreExtensionState(g,e,{strict:true,superWeaponWorld:g});
    const refuse=(name:string,e:any)=>{
        const before=g.getHash(); let failed=false;
        try{apply(e);}catch{failed=true;}
        if(!failed||before!==g.getHash())throw Error("Nested graph accepted or mutated: "+name);
        rejected.push(name);
    };
    const edit=(name:string,fn:(s:any)=>void)=>{const s=structuredClone(save.extension);fn(s);refuse(name,s);};
    edit("legacy-no-rider",s=>s.mindControllerStates=[]);
    edit("missing-outer",s=>delete record(s).outerLandingCraftId);
    edit("wrong-outer",s=>record(s).outerLandingCraftId=spare.id);
    edit("wrong-inner",s=>record(s).heldTransportId=spare.id);
    edit("outer-without-inner",s=>delete record(s).heldTransportId);
    edit("self-outer",s=>record(s).outerLandingCraftId=rider.id);
    edit("one-edge-cycle",s=>record(s).outerLandingCraftId=inner.id);
    edit("duplicate-target",s=>record(s).state.targetIds.push(victim.id));
    edit("missing-reciprocal",s=>s.mindControlStates=s.mindControlStates.filter((r:any)=>r.objectId!==victim.id));
    edit("false-original-owner",s=>{subj(s).state.previousOwnerName=rider.owner.name;subj(s).state.previousOwnerPlayerIndex=rider.owner.playerListIndex;});
    edit("wrong-capacity",s=>record(s).state.maxCapacity=2);
    edit("wrong-target-pair",s=>{record(s).state.targetIds=[spare.id];subj(s).objectId=spare.id;s.mindControlStates=s.mindControlStates.filter((e:any)=>e.objectId!==spare.id||e.state.controllerId===rider.id);});
    edit("erase-both-links",s=>{s.mindControllerStates=[];subj(s).state={version:1,permanent:false};});
    edit("unrelated-extension",s=>s.moveStates.push({objectId:rider.id,state:rider.moveTrait.captureState()}));
    spare.transportTrait.units.push(rider);
    try{refuse("duplicate-rider",save.extension);}finally{spare.transportTrait.units.pop();}
    spare.transportTrait.units.push(inner);
    try{refuse("duplicate-inner",save.extension);}finally{spare.transportTrait.units.pop();}
    spare.transportTrait.units.push(outer);
    try{refuse("conflicting-third-edge",save.extension);}finally{spare.transportTrait.units.pop();}
    const owner=inner.owner,foreign=g.getPlayerByName("Amber");
    owner.removeOwnedObject(inner);foreign.addOwnedObject(inner);
    try{refuse("foreign-inner-roster",save.extension);}finally{foreign.removeOwnedObject(inner);owner.addOwnedObject(inner);}
    victim.mindControllableTrait.makePermanent(false);
    displaced=g.getHash()!==hash;
    refuse("world-link-not-reconstructed",save.extension);
    restoreWorldState(g,save.world,{strict:true,unspawnObject:o=>g.restoreUnspawnedObject(o),spawnObject:(o,t)=>g.restoreSpawnedObject(o,t)});
    apply(save.extension);
    restored=g.getHash()===hash;snapshotExact=JSON.stringify(capture(g))===JSON.stringify(save);
 }});
 return {tick,movingTick,displaced,restored,snapshotExact,source,rebound,left,right,rejected};
}
