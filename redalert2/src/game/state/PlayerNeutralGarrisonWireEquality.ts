/** Exact wire-value comparison for this narrow replay-backed checkpoint only.
 * Do not stringify untrusted objects: NaN -> null, optional properties,
 * functions, accessors and toJSON would otherwise collapse different states.
 * Parsed snapshots must be data-only plain records/dense arrays. Canonical
 * capture may omit its own undefined optional object properties on the wire. */
function fields(value:object,canonical:boolean):Map<string,unknown>{
    const array=Array.isArray(value),proto=Object.getPrototypeOf(value);
    if(!canonical&&(array?proto!==Array.prototype:proto!==Object.prototype&&proto!==null))
        throw Error("Invalid player neutral garrison non-wire object");
    // Never call a data or inherited toJSON, accessor or custom serializer.
    for(let p:object|null=value;p;p=Object.getPrototypeOf(p))
        if(Object.getOwnPropertyDescriptor(p,"toJSON"))throw Error("Invalid player neutral garrison toJSON");
    const result=new Map<string,unknown>();
    const length=array?Object.getOwnPropertyDescriptor(value,"length")?.value:undefined;
    for(const key of Reflect.ownKeys(value)){
        if(array&&key==="length")continue;
        const d=Object.getOwnPropertyDescriptor(value,key);
        if(typeof key!=="string"||!d||!d.enumerable||!("value" in d))
            throw Error("Invalid player neutral garrison non-data snapshot field");
        if(array&&(!/^(0|[1-9][0-9]*)$/.test(key)||Number(key)>=length))
            throw Error("Invalid player neutral garrison array field");
        result.set(key,d.value);
    }
    if(array&&(result.size!==length||[...result.values()].some(v=>v===undefined)))
        throw Error("Invalid player neutral garrison sparse/undefined array");
    return result;
}
function primitive(value:unknown):boolean{
    if(value===undefined||value===null||typeof value==="string"||typeof value==="boolean")return true;
    if(typeof value==="number"){
        if(!Number.isFinite(value))throw Error("Invalid player neutral garrison nonfinite snapshot number");
        return true;
    }
    if(typeof value!=="object")throw Error("Invalid player neutral garrison non-wire snapshot value");
    return false;
}
/** Before either structural validator or mutator; never execute getters. */
export function assertPlayerNeutralGarrisonWire(value:unknown):void{
    const ancestors=new WeakSet<object>();
    function visit(v:unknown):void{
        if(primitive(v))return;
        const o=v as object;
        if(ancestors.has(o))throw Error("Invalid player neutral garrison cyclic snapshot");
        ancestors.add(o);
        for(const item of fields(o,false).values())visit(item);
        ancestors.delete(o);
    }
    visit(value);
}
export function samePlayerNeutralGarrisonWire(incoming:unknown,canonical:unknown):boolean{
    const left=new WeakSet<object>(),right=new WeakSet<object>();
    function equal(a:unknown,b:unknown):boolean{
        const pa=primitive(a),pb=primitive(b);
        if(pa||pb)return pa&&pb&&a===b;
        const aa=a as object,bb=b as object;
        if(Array.isArray(aa)!==Array.isArray(bb))return false;
        if(left.has(aa)||right.has(bb))throw Error("Invalid player neutral garrison cyclic snapshot");
        left.add(aa);right.add(bb);
        try{
            const fa=fields(aa,false),fb=fields(bb,true);
            for(const key of fa.keys())if(!fb.has(key))return false;
            // Keep the canonical order of non-omitted keys, not a stringify
            // comparison. A canonical undefined object field alone may be
            // missing after Replay serialization; an extra undefined is not.
            const ka=[...fa].filter(([,v])=>v!==undefined).map(([k])=>k),
                kb=[...fb].filter(([,v])=>v!==undefined).map(([k])=>k);
            if(ka.length!==kb.length||ka.some((k,i)=>k!==kb[i]))return false;
            for(const [key,expected] of fb){
                if(!fa.has(key)){if(expected!==undefined)return false;continue;}
                if(!equal(fa.get(key),expected))return false;
            }
            return true;
        }finally{left.delete(aa);right.delete(bb);}
    }
    return equal(incoming,canonical);
}

/** The outer manager input may be a Replay instance. Read its own wire data
 * fields by descriptor; do not invoke inherited or own accessors. */
export function readPlayerNeutralGarrisonOwnData(container:unknown,key:string):unknown{
    if(!container||typeof container!=="object")throw Error("Invalid player neutral garrison resume container");
    const value=Object.getOwnPropertyDescriptor(container,key);
    if(value){
        if(!("value" in value))throw Error("Invalid player neutral garrison resume accessor "+key);
        return value.value;
    }
    for(let p=Object.getPrototypeOf(container);p;p=Object.getPrototypeOf(p))
        if(Object.getOwnPropertyDescriptor(p,key))throw Error("Invalid player neutral garrison inherited resume field "+key);
    return undefined;
}

/** Replay action data is an actual Uint8Array, not an envelope JSON array.
 * Before reading even its length, verify exact intrinsic prototype and
 * only own numeric data indices. An own length/byteLength or accessor must
 * never run. Array/record descriptors likewise precede any field reads. */
const typedLength=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(Uint8Array.prototype),"length")?.get;
export function assertPlayerNeutralGarrisonHistoryRecords(value:unknown):asserts value is readonly {
    readonly tick:number;readonly playerId:number;readonly actionType:number;readonly data:Uint8Array;
}[]{
    if(!Array.isArray(value))throw Error("Invalid player neutral garrison history collection");
    const list=fields(value,false);
    for(const record of list.values()){
        if(!record||typeof record!=="object"||Array.isArray(record))
            throw Error("Invalid player neutral garrison history record");
        const row=fields(record,false);
        if(row.size!==4||!row.has("tick")||!row.has("playerId")||!row.has("actionType")||!row.has("data")||
            [row.get("tick"),row.get("playerId"),row.get("actionType")].some(n=>typeof n!=="number"||!Number.isSafeInteger(n)||n<0))
            throw Error("Invalid player neutral garrison history record fields");
        const data=row.get("data");
        if(!data||typeof data!=="object"||Object.getPrototypeOf(data)!==Uint8Array.prototype)
            throw Error("Invalid player neutral garrison history action data");
        for(let p:object|null=data;p;p=Object.getPrototypeOf(p))
            if(Object.getOwnPropertyDescriptor(p,"toJSON"))throw Error("Invalid player neutral garrison history toJSON");
        const keys=Reflect.ownKeys(data);
        for(let i=0;i<keys.length;i++){
            const key=keys[i],d=Object.getOwnPropertyDescriptor(data,key);
            if(key!==String(i)||!d||!d.enumerable||!("value" in d)||
                typeof d.value!=="number"||!Number.isInteger(d.value)||d.value<0||d.value>255)
                throw Error("Invalid player neutral garrison history typed array field");
        }
        // Intrinsic length is evaluated only after the own fields/prototype
        // checks; a plain spoofed typed-array prototype also fails its brand.
        let length:unknown;
        try{length=typedLength?Reflect.apply(typedLength,data,[]):undefined;}
        catch{throw Error("Invalid player neutral garrison history typed array brand");}
        if(length!==keys.length)throw Error("Invalid player neutral garrison history typed array length");
    }
}
