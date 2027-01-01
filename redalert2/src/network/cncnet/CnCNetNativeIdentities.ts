/** Read-only native identity observations from the pinned c69d7d7 YRRP v1
 * final statistics section. No automatic project binding or phase equality. */
import { inflateExact, readNativeHeader, type NativeRecordingSource } from './CnCNetNativeReplay';

const MAX_STATISTICS = 8 * 1024 * 1024; // writer's stored and expanded limit
const MAX_TYPES = 4096; // conservative local per-namespace inspection cap
const HOUSE_ARRAYS = 18;
const RTTI = new Set([7, 16, 40, 3]); // BuildingType, InfantryType, UnitType, AircraftType
const TAGS = new Set(['TYPE','HOUS','GAME','MODS','STAT','SEAL']);
export interface NativeTypeIdentity { nativeRtti:number; nativeHeap:number; id:string|null }
export interface NativeHouseIdentity { nativeHouse:number; country:string; flags:number; name?:string|null }

class Cursor {
    at=0;
    readonly view:DataView;
    constructor(readonly bytes:Uint8Array) { this.view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length); }
    take(n:number) {
        if(!Number.isSafeInteger(n)||n<0||n>this.bytes.length-this.at)
            throw Error('Truncated YRRP identity statistics chunk.');
        const start=this.at;this.at+=n;return this.bytes.subarray(start,this.at);
    }
    u32(){const start=this.at;this.take(4);return this.view.getUint32(start,true);}
    u16(){const start=this.at;this.take(2);return this.view.getUint16(start,true);}
    done(){if(this.at!==this.bytes.length)throw Error('Unexpected bytes in YRRP identity statistics chunk.');}
}
// Pinned writer copies fixed narrow IDs and preserves the last NUL. Read
// ASCII identity tokens exactly, not UI labels or guessed local codepages.
function asciiId(bytes:Uint8Array) {
    const n=bytes.indexOf(0);
    if(n<0||bytes.at(-1)!==0||bytes.subarray(0,n).some(b=>b<0x21||b>0x7e))
        throw Error('Invalid or unsupported YRRP native identity token.');
    return n?String.fromCharCode(...bytes.subarray(0,n)):null;
}
function houseName(bytes:Uint8Array) {
    const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.length);
    let end=0;
    while(end<bytes.length&&v.getUint16(end,true)!==0)end+=2;
    if(end===bytes.length||v.getUint16(bytes.length-2,true)!==0)
        throw Error('Invalid YRRP house name termination.');
    const name=new TextDecoder('utf-16le',{fatal:true,ignoreBOM:true}).decode(bytes.subarray(0,end));
    if(/[\x00-\x1f\x7f]/.test(name))throw Error('Invalid YRRP house name.');
    return name||null;
}
function types(body:Uint8Array) {
    const c=new Cursor(body),out:NativeTypeIdentity[]=[],namespaces=new Set<number>();
    if(c.u32()!==RTTI.size)throw Error('Require all four pinned native type namespaces.');
    for(let i=0;i<RTTI.size;i++){
        const rtti=c.u32(),n=c.u32();
        if(!RTTI.has(rtti)||namespaces.has(rtti)||n>MAX_TYPES)
            throw Error('Invalid or duplicate YRRP type namespace or count.');
        namespaces.add(rtti);
        const ids=new Set<string>();
        for(let index=0;index<n;index++){
            const id=asciiId(c.take(24)),cameo=c.take(25),length=c.u16();
            if(length>128)throw Error('Oversized YRRP type display name.');
            c.take(length*2); // not required for identity; no UI label or cameo output
            const cost=c.u32(),flags=c.u32();
            if(flags>7||(!id&&(cameo.some(x=>x!==0)||length||cost||flags)))
                throw Error('Invalid YRRP type entry flags or empty slot.');
            if(id){
                const key=id.toLowerCase();
                if(ids.has(key))throw Error('Duplicate YRRP native type identity in one namespace.');
                ids.add(key);
            }
            // Null array items are written as empty entries. Never compact
            // them or infer a type from the neighbouring heap position.
            out.push({nativeRtti:rtti,nativeHeap:index,id});
        }
    }
    c.done();
    if(!out.some(t=>t.id!==null))throw Error('No usable recorded native type identities.');
    return out;
}
function houses(body:Uint8Array,includeNames:boolean) {
    const c=new Cursor(body),out:NativeHouseIdentity[]=[],seen=new Set<number>(),n=c.u32();
    // The current ordinary mapping and sampled-house projection are bounded
    // to native 0..31. Wider modded rosters remain unsupported here.
    if(n<1||n>32)throw Error('Invalid or unsupported YRRP house identity count.');
    for(let i=0;i<n;i++){
        const row=c.take(282),v=new DataView(row.buffer,row.byteOffset,row.byteLength);
        const nativeHouse=v.getInt32(0,true),name=houseName(row.subarray(4,46));
        const country=asciiId(row.subarray(46,70)),flags=v.getUint32(82,true);
        if(nativeHouse<0||nativeHouse>31||seen.has(nativeHouse)||!country||flags>255)
            throw Error('Invalid or duplicate YRRP native house identity.');
        seen.add(nativeHouse);
        if(c.u32()!==HOUSE_ARRAYS)throw Error('Unexpected YRRP statistics house array count.');
        for(let j=0;j<HOUSE_ARRAYS;j++){
            const count=c.u32();
            if(count>MAX_TYPES)throw Error('Oversized YRRP statistics house array.');
            c.take(count*4); // unrelated end-of-game counts are not interpreted
        }
        out.push({nativeHouse,country,flags,...(includeNames?{name}:{})});
    }
    c.done();return out;
}
export async function readNativeIdentities(file:NativeRecordingSource,includeNames=false,signal?:AbortSignal) {
    const h=await readNativeHeader(file,signal);
    if(h.kind==='unknown-version')return h;
    if(!Number.isSafeInteger(file.size)||(h.view.getUint32(1056,true)&1)===0)
        throw Error('Choose a cleanly finished YRRP recording with identity statistics.');
    const statsAt=h.view.getBigUint64(1072,true),stored=h.view.getUint32(1080,true),raw=h.view.getUint32(1092,true);
    if(!statsAt&&!stored&&!raw)throw Error('No recorded YRRP identity statistics section.');
    if(!stored||!raw||stored>MAX_STATISTICS||raw>MAX_STATISTICS||statsAt<=BigInt(h.end)||
        statsAt+BigInt(stored)!==BigInt(file.size))throw Error('Invalid or oversized YRRP statistics trailer range.');
    const checkpointAt=h.view.getBigUint64(1060,true),checkpointSize=h.view.getUint32(1068,true);
    if((checkpointAt||checkpointSize)&&(!checkpointSize||checkpointAt<=BigInt(h.end)||
        checkpointAt+BigInt(checkpointSize)!==statsAt))throw Error('Invalid or overlapping YRRP checkpoint and statistics ranges.');
    const start=Number(statsAt);
    const bytes=await inflateExact(file.slice(start,start+stored),raw,'YRRP statistics',signal);
    const c=new Cursor(bytes),seen=new Set<string>();
    let typeRows:NativeTypeIdentity[]|undefined,houseRows:NativeHouseIdentity[]|undefined;
    while(c.at<bytes.length){
        signal?.throwIfAborted();
        const tag=String.fromCharCode(...c.take(4)),len=c.u32();
        if(!TAGS.has(tag)||seen.has(tag))throw Error('Unknown or duplicate YRRP statistics chunk.');
        seen.add(tag);
        const body=c.take(len);
        if(tag==='TYPE')typeRows=types(body);
        else if(tag==='HOUS')houseRows=houses(body,includeNames);
        // Other known chunks remain opaque except their basic bounded shape.
        else if((tag==='GAME'&&len!==20)||(tag==='STAT'&&(len<1||len>0x8000)))
            throw Error('Invalid YRRP statistics chunk length.');
        else if(tag==='MODS'){
            // Validate variable record envelopes without decoding names,
            // addresses or build timestamps; they do not identify a house/type.
            const modules=new Cursor(body),count=modules.u32();
            if(count>4096)throw Error('Oversized YRRP statistics module count.');
            for(let i=0;i<count;i++){
                modules.take(12);
                const length=modules.u16();
                if(length>256)throw Error('Oversized YRRP statistics module label.');
                modules.take(length*2);
            }
            modules.done();
        }
        else if(tag==='SEAL'){
            if(len<4||(len-4)%36!==0||new DataView(body.buffer,body.byteOffset,body.byteLength).getUint32(0,true)!==(len-4)/36)
                throw Error('Invalid YRRP statistics seal chunk shape.');
        }
    }
    if(!typeRows||!houseRows)throw Error('Missing YRRP TYPE or HOUS identity statistics chunk.');
    return {kind:'identity-statistics' as const,
        scope:'Recorded native identities only; not project bindings, startup observations, replay authenticity or simulation parity',
        typePhase:'Scenario-loaded type arrays at first sample (or close fallback)',
        housePhase:'Tracked-house late/final snapshot, potentially frozen at statistics packet; not frame zero or passive houses',
        types:typeRows,houses:houseRows};
}
