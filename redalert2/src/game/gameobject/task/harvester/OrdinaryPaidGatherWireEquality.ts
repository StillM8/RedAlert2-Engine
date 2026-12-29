/** Exact scoped checkpoint comparison. Live captures may contain own
 * optional undefined properties that the Replay wire omits. Unlike bare
 * JSON.stringify equality, a nonfinite number cannot masquerade as null,
 * an array cannot be sparse, and arbitrary toJSON/accessors/functions cannot
 * supply an alternate wire image. This is not a new general snapshot codec. */
const byteLengthGetter=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(Uint8Array.prototype),"length")?.get;
const indexKey=(key:string)=>/^(0|[1-9][0-9]*)$/.test(key);
/** Inspect every own descriptor before consulting the genuine intrinsic.
 * A caller can define its own length/byteLength/iterator/accessor on a
 * real Uint8Array. Never read these properties through untrusted input. */
function checkedByteArrayLength(value:object):number{
    if(Object.getPrototypeOf(value)!==Uint8Array.prototype||!byteLengthGetter)
        throw Error("Invalid ordinary paid initial ore gather byte sequence");
    const keys=Reflect.ownKeys(value);
    for(const key of keys){
        const d=Object.getOwnPropertyDescriptor(value,key);
        if(typeof key!=="string"||!indexKey(key)||!d||!d.enumerable||!("value" in d)||
            !Number.isInteger(d.value)||d.value<0||d.value>255)
            throw Error("Invalid ordinary paid initial ore gather byte sequence field");
    }
    const length=byteLengthGetter.call(value);
    if(!Number.isSafeInteger(length)||length<0||keys.length!==length||
        keys.some(key=>Number(key)>=length))
        throw Error("Invalid ordinary paid initial ore gather byte sequence length");
    return length;
}
/** Only the actual verified nine recorded bytes are copied to the decoder.
 * This does not call the incoming array's length/getters/iterator. */
export function copyOrdinaryPaidGatherRecordBytes(value:unknown):Uint8Array{
    if(!value||typeof value!=="object")throw Error("Invalid ordinary paid initial ore gather recorded bytes");
    const length=checkedByteArrayLength(value);
    if(length!==9)throw Error("Invalid ordinary paid initial ore gather recorded operand length");
    const copy=new Uint8Array(length);
    for(let i=0;i<length;i++)copy[i]=Object.getOwnPropertyDescriptor(value,String(i))!.value;
    return copy;
}
function arrayLength(value:object):number{
    const d=Object.getOwnPropertyDescriptor(value,"length");
    if(!d||!("value" in d)||!Number.isSafeInteger(d.value)||d.value<0)
        throw Error("Invalid ordinary paid initial ore gather array length");
    return d.value;
}
export function sameOrdinaryPaidGatherWire(saved:unknown,live:unknown):boolean{
    const incomingPath=new WeakSet<object>(),livePath=new WeakSet<object>();
    const plain=(v:object)=>Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null;
    const data=(o:object,key:PropertyKey)=>Object.getOwnPropertyDescriptor(o,key);
    const keys=(o:object):string[]|undefined=>{
        const all=Reflect.ownKeys(o);
        if(all.some(k=>typeof k!=="string"))return;
        return all as string[];
    };
    function equal(a:any,b:any,depth:number):boolean{
        if(depth>128)return false;
        if(a===null||b===null)return a===b;
        if(typeof a==="number"||typeof b==="number")
            return typeof a==="number"&&typeof b==="number"&&Number.isFinite(a)&&Number.isFinite(b)&&a===b;
        if(typeof a!=="object"||typeof b!=="object")
            return a===b&&(typeof a==="string"||typeof a==="boolean"||a===undefined);
        if(incomingPath.has(a)||livePath.has(b))return false;
        incomingPath.add(a);livePath.add(b);
        try{
            const bBytes=b instanceof Uint8Array&&Object.getPrototypeOf(b)===Uint8Array.prototype;
            const aBytes=a instanceof Uint8Array&&Object.getPrototypeOf(a)===Uint8Array.prototype;
            const bArray=Array.isArray(b)&&Object.getPrototypeOf(b)===Array.prototype;
            const aArray=Array.isArray(a)&&Object.getPrototypeOf(a)===Array.prototype;
            if(bArray||bBytes){
                if(!(aArray||(bBytes&&aBytes)))return false;
                const aLength=aArray?arrayLength(a):checkedByteArrayLength(a),bLength=bArray?arrayLength(b):checkedByteArrayLength(b);
                if(aLength!==bLength)return false;
                const ak=keys(a),bk=keys(b);
                if(!ak||!bk||ak.length!==aLength+(aArray?1:0)||bk.length!==bLength+(bArray?1:0))return false;
                for(let i=0;i<bLength;i++){
                    const av=data(a,String(i)),bv=data(b,String(i));
                    if(!av||!bv||!("value" in av)||!("value" in bv)||!av.enumerable||!bv.enumerable||
                        // No sparse/undefined array entries in this qualified state.
                        av.value===undefined||bv.value===undefined||!equal(av.value,bv.value,depth+1))return false;
                }
                return true;
            }
            if(!plain(a)||!plain(b))return false;
            const ak=keys(a),bk=keys(b);
            if(!ak||!bk)return false;
            // Preserve exact canonical order of actual wire properties.
            // A live optional undefined field may be omitted but cannot
            // authorize an extra input field or reordered semantic payload.
            const aw=ak.filter(k=>data(a,k)?.value!==undefined),bw=bk.filter(k=>data(b,k)?.value!==undefined);
            if(aw.length!==bw.length||aw.some((key,i)=>key!==bw[i]))return false;
            for(const k of ak){
                const av=data(a,k),bv=data(b,k);
                if(!av||!bv||!("value" in av)||!("value" in bv)||!av.enumerable||!bv.enumerable||
                    !equal(av.value,bv.value,depth+1))return false;
            }
            for(const k of bk){
                const bv=data(b,k),av=data(a,k);
                if(!bv||!("value" in bv)||!bv.enumerable||(!av&&bv.value!==undefined))return false;
            }
            return true;
        }finally{incomingPath.delete(a);livePath.delete(b);}
    }
    try{return equal(saved,live,0);}catch{return false;}
}

/** Check raw scoped input BEFORE the structural parsers may read nested
 * properties. No getters, custom serialization, sparse arrays, cycles or
 * nonfinite numbers, even when one would stringify identically to live null. */
export function assertOrdinaryPaidGatherWire(value:unknown):void{
    const path=new WeakSet<object>();
    function visit(v:unknown,depth:number):void{
        if(depth>128)throw Error("Invalid ordinary paid initial ore gather wire depth");
        if(v===null||v===undefined||typeof v==="string"||typeof v==="boolean")return;
        if(typeof v==="number"){
            if(!Number.isFinite(v))throw Error("Invalid ordinary paid initial ore gather nonfinite number");
            return;
        }
        if(typeof v!=="object")throw Error("Invalid ordinary paid initial ore gather non-data value");
        if(path.has(v))throw Error("Invalid ordinary paid initial ore gather cycle");
        const array=Array.isArray(v),bytes=v instanceof Uint8Array&&Object.getPrototypeOf(v)===Uint8Array.prototype,
            proto=Object.getPrototypeOf(v);
        if(array?proto!==Array.prototype:!bytes&&proto!==Object.prototype&&proto!==null)
            throw Error("Invalid ordinary paid initial ore gather non-wire object");
        for(let q:object|null=v;q;q=Object.getPrototypeOf(q))
            if(Object.getOwnPropertyDescriptor(q,"toJSON"))throw Error("Invalid ordinary paid initial ore gather serialization hook");
        path.add(v);
        try{
            const all=Reflect.ownKeys(v),length=array?arrayLength(v):
                bytes?checkedByteArrayLength(v):undefined;
            if(length!==undefined&&all.length!==length+(array?1:0))
                throw Error("Invalid ordinary paid initial ore gather sparse sequence");
            for(const key of all){
                if(array&&key==="length")continue;
                const d=Object.getOwnPropertyDescriptor(v,key);
                if(typeof key!=="string"||!d||!d.enumerable||!("value" in d))
                    throw Error("Invalid ordinary paid initial ore gather non-data field");
                if(length!==undefined&&(!/^(0|[1-9][0-9]*)$/.test(key)||Number(key)>=length||d.value===undefined))
                    throw Error("Invalid ordinary paid initial ore gather sequence entry");
                visit(d.value,depth+1);
            }
        }finally{path.delete(v);}
    }
    visit(value,0);
}
