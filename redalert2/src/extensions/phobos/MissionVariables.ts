/** Explicit data contract, never inferred from a DLL, mod name or map operands. */
export type PhobosEdition = "none" | "0.4.0.2";
export const resolvePhobosEdition = (extensions: readonly string[]): PhobosEdition =>
    extensions.includes("phobos-0.4.0.2") ? "0.4.0.2" : "none";
export const isPhobosVariableEvent = (id:number) => Number.isInteger(id) && id >= 500 && id <= 535;
export const isPhobosVariableAction = (id:number) => Number.isInteger(id) && id>=501 && id<=504;
export function int32(value: unknown): number | undefined {
    if (typeof value === "string" && /^[+-]?\d+$/.test(value.trim())) value = Number(value.trim());
    return typeof value === "number" && Number.isInteger(value) && value >= -2147483648 && value <= 2147483647 ? value : undefined;
}
type Source = { getSection?(name:string): { entries: Map<string,unknown> } | undefined };
export type PhobosVariableSnapshot = {version:1; local:[number,number][]; global:[number,number][]};

function declarations(sources: readonly Source[]): Map<number, number> {
    const result=new Map<number, number>();
    for (const source of sources) {
        for (const [key, raw] of source?.getSection?.("VariableNames")?.entries ?? []) {
            const id=int32(key);
            if(id!==undefined && typeof raw==="string") result.set(id,int32(raw.split(",")[1]??"0")??0);
        }
    }
    return result;
}

/** The two native maps have independent catalogues. Retail GetVariable observes
 * the low byte; the Phobos mapping operations and save retain the full int. */
export class PhobosMissionVariables {
    private readonly local: Map<number,number>;
    private readonly global: Map<number,number>;
    constructor(ruleSources:readonly Source[], mission:Source) {
        this.local=declarations([mission]); this.global=declarations(ruleSources);
    }
    read(global:boolean, id:unknown):number|undefined {
        const i=int32(id); return i===undefined ? undefined : (global?this.global:this.local).get(i);
    }
    write(global:boolean, id:unknown, value:unknown):void {
        const i=int32(id), n=int32(value), map=global?this.global:this.local;
        if(i!==undefined && n!==undefined && map.has(i)) map.set(i,n);
    }
    apply(action:number, params:readonly unknown[]):void {
        const id=int32(params[1]), op=int32(params[2]), operand=int32(params[3]), scope=int32(params[4]);
        if(id===undefined || op===undefined || operand===undefined || scope===undefined || (action!==501 && action!==504)) return;
        const global=scope!==0, a=this.read(global,id), srcScope=action===504 ? int32(params[5]) : 0;
        if(srcScope===undefined || a===undefined) return;
        const b=action===504 ? this.read(srcScope!==0,operand) : operand;
        if(b===undefined) return;
        let n:number;
        switch(op) {
            case 0: n=b; break;
            case 1: n=a+b; break;
            case 2: n=a-b; break;
            case 3: n=a*b; break;
            case 4: if(b===0)return; n=Math.trunc(a/b); break;
            case 5: if(b===0 || (a===-2147483648&&b===-1))return; n=a%b; break;
            case 6: if(b<0 || b>=32)return; n=a << b; break;
            case 7: if(b<0 || b>=32)return; n=a >> b; break;
            // Unlike 501, pinned 504 operation 8 copies the operand.
            case 8: n=action===504 ? b : ~a; break;
            case 9: n=a^b; break;
            case 10: n=a|b; break;
            case 11: n=a&b; break;
            default: return;
        }
        this.write(global,id,n===0?0:n);
    }
    matches(event:number, params:readonly unknown[]):boolean {
        if(!isPhobosVariableEvent(event)) return false;
        const offset=event-500, mode=Math.trunc(offset/12), op=offset%6;
        const a=this.read(offset%12>=6,params[1]), b=mode ? this.read(mode===2,params[2]) : int32(params[2]);
        if(a===undefined || b===undefined) return false;
        return op===0 ? a>b : op===1 ? a<b : op===2 ? a===b : op===3 ? a>=b : op===4 ? a<=b : (a&b)!==0;
    }
    snapshot():PhobosVariableSnapshot {
        const sorted=(map:Map<number,number>)=>[...map].sort(([a],[b])=>a-b);
        return {version:1,local:sorted(this.local),global:sorted(this.global)};
    }
    prepareRestore(raw:unknown):()=>void {
        const s=raw as PhobosVariableSnapshot;
        if(!s || s.version!==1) throw Error("Incompatible Phobos mission variable snapshot");
        const validate=(entries:unknown, known:Map<number,number>)=>{
            if(!Array.isArray(entries)||entries.length!==known.size) throw Error("Invalid Phobos mission variable count");
            const result=new Map<number,number>();
            for(const pair of entries) {
                if(!Array.isArray(pair)||pair.length!==2||typeof pair[0]!=="number"||typeof pair[1]!=="number"||
                    !known.has(pair[0])||result.has(pair[0])||int32(pair[1])===undefined) throw Error("Invalid Phobos mission variable");
                result.set(pair[0],pair[1]);
            }
            return result;
        };
        const local=validate(s.local,this.local),global=validate(s.global,this.global);
        return ()=>{for(const [k,v] of local)this.local.set(k,v);for(const [k,v] of global)this.global.set(k,v);};
    }
}
