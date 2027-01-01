import {Crc32} from "@/data/Crc32";

// Preserve the existing exact historical identities after a new global
// campaign script marker. Independently reconstruct the observed new raw
// stream by inserting exactly one marker after the previous script marker.
export function priorStockTeamWaitIdentity(actual:number,writes:Uint8Array[],append:typeof Crc32.prototype.append){
    const decoder=new TextDecoder(),marker="|stock-team-wait-fully-loaded-v1",predecessor="|stock-team-timed-guard-script-v1";
    const ids=writes.flatMap((bytes,i)=>decoder.decode(bytes)===marker?[i]:[]);
    if(ids.length!==1||ids[0]<1||decoder.decode(writes[ids[0]-1])!==predecessor)throw Error("Missing/reordered stock wait team identity marker");
    const priorWrites=writes.filter(bytes=>decoder.decode(bytes)!==marker);
    const old=new Crc32(),projected=new Crc32();
    for(const bytes of priorWrites){
        append.call(old,bytes);append.call(projected,bytes);
        if(decoder.decode(bytes)===predecessor)append.call(projected,new TextEncoder().encode(marker));
    }
    if(projected.get()!==actual||old.get()===actual)throw Error("Independent stock wait CRC projection mismatch");
    return {priorHash:old.get(),priorWrites};
}
