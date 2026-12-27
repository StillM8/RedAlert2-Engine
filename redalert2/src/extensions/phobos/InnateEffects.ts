import type {IniFile} from "@/data/IniFile";
import type {IniSection} from "@/data/IniSection";
import {NotifyTick} from "@/game/gameobject/trait/interface/NotifyTick";

type Definition={name:string;duration:number;firepower:number;armor:number;allow:string[];deny:string[];iron?:boolean;force?:boolean;cumulative:boolean;maxCount:number;groups:string[];powered:boolean};
type EffectInvoker={id:number;isDestroyed?:boolean;isDisposed?:boolean;isTechno?():boolean};
type Slot=Definition&{initial:number;delay:number;recreation?:number;source?:string;invoker?:EffectInvoker|null};
const liveInvoker=(value:EffectInvoker|null|undefined):EffectInvoker|null=>
    value&&!value.isDestroyed&&!value.isDisposed?value:null;
type Timer={name:string;duration:number;initial:number;delay:number;refresh:boolean;initialized:boolean;removed:boolean;detached?:boolean;lastOverride?:number;online?:boolean};
type ExternalRule={source:string;attach:{def:Definition;override:number}[];remove:{def:Definition;min:number;max:number}[];
    refreshAll:boolean;refreshOnAttach:boolean;sameSourceOnly:boolean;removeGroups:string[];removeMins:number[];removeMaxs:number[]};
type PowerHost={isBuilding?():boolean;poweredTrait?:{isPoweredOn():boolean}};
/** Read existing simulation deactivation and local building-power services.
 * Do not equate ordinary weapon/movement disable flags with deactivation. */
function effectOnline(unit:any):boolean{
    if(unit.empTrait?.isUnderEMP?.()===true||unit.empTrait?.isDeactivated?.()===true||
        unit.robotControlTrait?.isOffline?.()===true||unit.aresPoweredByTrait?.isOffline?.()===true||
        unit.operatorTrait?.isOffline?.()===true)return false;
    return !unit.isBuilding?.()||unit.poweredTrait?.isPoweredOn()===true;
}
type EffectSubject={isTechno():boolean;phobosInnateEffectTrait?:InnateEffectTrait};
export type NamedWeaponEligibility=(target:EffectSubject,firer:EffectSubject,warhead:string)=>boolean;
type WeaponRequirements={types:Definition[];groups:Definition[];mins:number[];maxs:number[]};
export type EffectProtection="none"|"iron"|"force";
const integer=(n:number)=>Number.isInteger(n)&&n>=-2147483648&&n<=2147483647;
const names=(section:IniSection,key:string)=>section.getArray(key).map(x=>x.trim()).filter(Boolean);
function factor(s:IniSection,key:string):number{
    const value=s.getString(key).trim();
    return value===""?1:/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?%?$/i.test(value)?
        Number(value.replace(/%$/,""))/(value.endsWith("%")?100:1):NaN;
}
function ints(section:IniSection,key:string):number[]{
    return names(section,key).map(x=>{const n=Number(x);if(!/^[+-]?\d+$/.test(x)||!integer(n))throw Error("Invalid Phobos integer: "+key);return n;});
}
const at=(ns:number[],i:number,d:number)=>ns.length?ns[Math.min(i,ns.length-1)]:d;

/** Deliberately independent of Ares' inline, unnamed AttachEffect. */
export class PhobosInnateEffects {
    private definitions=new Map<string,Definition>();
    private declaredGroups=new Map<string,Set<string>>();
    private weaponCache=new Map<string,NamedWeaponEligibility|null>();
    private listDeclared=false;
    private hasPoweredDefinitions=false;
    private unsupportedPowerLogged=new Set<string>();
    readonly diagnostics:string[]=[];
    private cache=new Map<string,Slot[]>();
    private blockedCumulative=new Map<string,Set<string>>();
    private warheads=new Map<string,ExternalRule>();
    private allowedDurations=new Map<string,Set<number>>();
    private removable=new Set<string>();
    warhead(name:string):ExternalRule|undefined{return this.warheads.get(name.toLowerCase());}
    constructor(private ini:IniFile){
        const list=ini.getSection("AttachEffectTypes");if(!list)return;this.listDeclared=true;
        for(const value of list.entries.values()){
            if(typeof value!=="string")continue;
            const name=value.trim(),s=ini.getSection(name),id=name.toLowerCase();
            if(!s||!name||this.definitions.has(id))continue;
            for(const group of names(s,"Groups")){
                const members=this.declaredGroups.get(group)??new Set<string>();members.add(id);this.declaredGroups.set(group,members);
            }
            // Do not activate the unconditional multiplier of a definition
            // whose discard, visuals or other semantics we cannot honor.
            const known=new Set(["duration","penetratesironcurtain","penetratesforceshield","firepowermultiplier","armormultiplier","armormultiplier.allowwarheads","armormultiplier.disallowwarheads","cumulative","cumulative.maxcount","groups","powered","discardon"]);
            if([...s.entries.keys()].some(k=>!known.has(k.toLowerCase()))||
               !["","none"].includes(s.getString("DiscardOn").trim().toLowerCase())){
                this.diagnostics.push(name+": unsupported named-effect fields");continue;
            }
            const raw=s.getString("Duration").trim(),duration=raw===""?0:/^[+-]?\d+$/.test(raw)?Number(raw):NaN;
            const firepower=factor(s,"FirepowerMultiplier"),armor=factor(s,"ArmorMultiplier");
            const rawMax=s.getString("Cumulative.MaxCount").trim(),maxCount=rawMax===""?-1:/^[+-]?\d+$/.test(rawMax)?Number(rawMax):NaN;
            if(!integer(duration)||!integer(maxCount)||!Number.isFinite(firepower)||!Number.isFinite(armor)||armor<=0){
                this.diagnostics.push(name+": invalid effect values");continue;
            }
            const powered=s.getBool("Powered");if(powered)this.hasPoweredDefinitions=true;
            this.definitions.set(id,{name,duration,firepower,armor,cumulative:s.getBool("Cumulative"),maxCount,groups:names(s,"Groups"),powered,iron:s.getBool("PenetratesIronCurtain"),
                force:s.getBool("PenetratesForceShield",s.getBool("PenetratesIronCurtain")),allow:names(s,"ArmorMultiplier.AllowWarheads").map(x=>x.toLowerCase()),
                deny:names(s,"ArmorMultiplier.DisallowWarheads").map(x=>x.toLowerCase())});
        }
        for(const value of ini.getSection("Warheads")?.entries.values()??[]){
            if(typeof value!=="string")continue;const w=ini.getSection(value.trim());if(!w)continue;
            const adds=names(w,"AttachEffect.AttachTypes"),removes=names(w,"AttachEffect.RemoveTypes"),
                removeGroups=names(w,"AttachEffect.RemoveGroups");
            if(!adds.length&&!removes.length&&!removeGroups.length)continue;
            let overrides:number[],mins:number[],maxs:number[];
            try{overrides=ints(w,"AttachEffect.DurationOverrides");mins=ints(w,"AttachEffect.CumulativeRemoveMinCounts");
                maxs=ints(w,"AttachEffect.CumulativeRemoveMaxCounts");}catch(error){this.diagnostics.push(w.name+": "+String(error));continue;}
            const rule:ExternalRule={source:value.trim().toLowerCase(),attach:[],remove:[],removeGroups,removeMins:mins,removeMaxs:maxs,
                refreshAll:w.getBool("AttachEffect.CumulativeRefreshAll"),refreshOnAttach:w.getBool("AttachEffect.CumulativeRefreshAll.OnAttach"),
                sameSourceOnly:w.getBool("AttachEffect.CumulativeRefreshSameSourceOnly",true)};
            for(const [i,k] of adds.entries()){const def=this.definitions.get(k.toLowerCase());
                if(def){const override=at(overrides,i,0);rule.attach.push({def,override});
                    const allowed=this.allowedDurations.get(def.name)??new Set<number>();allowed.add(override||def.duration);this.allowedDurations.set(def.name,allowed);
                }else this.diagnostics.push(w.name+": no supported named effect "+k);}
            for(const [i,k] of removes.entries()){const def=this.definitions.get(k.toLowerCase());if(def){
                rule.remove.push({def,min:at(mins,i,-1),max:at(maxs,i,-1)});this.removable.add(def.name);}}
            if(removeGroups.length)for(const def of this.definitions.values()){
                if(def.groups.some(g=>removeGroups.includes(g)))this.removable.add(def.name);
            }
            if(rule.attach.length||rule.remove.length||removeGroups.length)this.warheads.set(value.trim().toLowerCase(),rule);
        }
    }
    /** Lazily compile registered game weapon criteria from merged authored INI. */
    weapon(name:string):NamedWeaponEligibility|undefined{
        const id=name.toLowerCase();if(this.weaponCache.has(id))return this.weaponCache.get(id)??undefined;
        const s=this.ini.getSection(name);
        const criteria=["AttachEffect.RequiredTypes","AttachEffect.DisallowedTypes","AttachEffect.RequiredGroups","AttachEffect.DisallowedGroups"];
        if(!s||!criteria.some(key=>names(s,key).length)){this.weaponCache.set(id,null);return;}
        const checkFirer=s.getBool("AttachEffect.CheckOnFirer"),ignore=s.getBool("AttachEffect.IgnoreFromSameSource");
        let required:WeaponRequirements,disallowed:WeaponRequirements;
        const resolve=(key:string):WeaponRequirements=>{
            const find=(type:string)=>{
                const def=this.definitions.get(type.toLowerCase());
                if(!def)throw Error("unqualified named effect "+type);return def;
            };
            const prefix="AttachEffect."+key;
            const types=names(s,prefix+"Types").map(find);
            const groupIds=new Set<string>();
            for(const group of names(s,prefix+"Groups"))for(const member of this.declaredGroups.get(group)??[])groupIds.add(member);
            const groups=[...groupIds].map(find),mins=ints(s,prefix+"MinCounts"),maxs=ints(s,prefix+"MaxCounts");
            // Native group expansion is a pointer-ordered set. The all/any
            // result is order-independent unless cumulative bounds vary by
            // expanded position; do not guess a native pointer ordering.
            const varies=(values:number[])=>values.length>0&&new Set(groups.map((_,i)=>at(values,i,0))).size>1;
            if(groups.some(d=>d.cumulative)&&(varies(mins)||varies(maxs)))throw Error("nonuniform cumulative group bounds unsupported");
            // Source provenance currently exists only for cumulative external
            // slots; do not silently treat noncumulative source filters as global.
            if(ignore&&[...types,...groups].some(d=>!d.cumulative))throw Error("noncumulative same-source filter unsupported");
            return {types,groups,mins,maxs};
        };
        try{required=resolve("Required");disallowed=resolve("Disallowed");}
        catch(error){
            this.diagnostics.push(name+": "+String(error));const denied:NamedWeaponEligibility=()=>false;
            this.weaponCache.set(id,denied);return denied;
        }
        const filter:NamedWeaponEligibility=(target,firer,warhead)=>{
            const trait=(checkFirer?firer:target).phobosInnateEffectTrait;
            const matches=(d:Definition,i:number,r:WeaponRequirements):boolean=>{
                const count=trait?.countForWeapon(d.name,ignore,firer,warhead.toLowerCase())??0;
                return count>0&&(!d.cumulative||
                    ((!r.mins.length||count>=at(r.mins,i,0))&&(!r.maxs.length||count<=at(r.maxs,i,0))));
            };
            const all=[...required.types,...required.groups,...disallowed.types,...disallowed.groups];
            if(all.some(d=>trait?.isBlockedForWeapon(d.name)))return false;
            // Each actual type in a required group union is required, not
            // merely one stack from any listed group. Unknown groups are empty.
            return !disallowed.types.some((d,i)=>matches(d,i,disallowed))&&
                !disallowed.groups.some((d,i)=>matches(d,i,disallowed))&&
                required.types.every((d,i)=>matches(d,i,required))&&required.groups.every((d,i)=>matches(d,i,required));
        };
        this.weaponCache.set(id,filter);return filter;
    }
    create(technoName:string,host?:PowerHost):InnateEffectTrait|undefined{
        if(!this.listDeclared)return;
        let slots=this.cache.get(technoName);
        if(!slots){
            const s=this.ini.getSection(technoName);if(!s)return;
            slots=[];const seen=new Set<string>(),refs=names(s,"AttachEffect.AttachTypes");
            const blocked=new Set<string>();this.blockedCumulative.set(technoName,blocked);
            for(const ref of refs){const def=this.definitions.get(ref.toLowerCase());if(def?.cumulative)blocked.add(def.name);}
            if(refs.length){
                let overrides:number[],delays:number[],initial:number[],recreate:number[];
                try {
                    overrides=ints(s,"AttachEffect.DurationOverrides");delays=ints(s,"AttachEffect.Delays");initial=ints(s,"AttachEffect.InitialDelays");recreate=ints(s,"AttachEffect.RecreationDelays");
                } catch(error){
                    this.diagnostics.push(technoName+": "+String(error));this.cache.set(technoName,slots);return;
                }
                for(const [i,ref] of refs.entries()){
                    const id=ref.toLowerCase(),def=this.definitions.get(id);
                    if(!def){this.diagnostics.push(technoName+": no supported named effect "+ref);continue;}
                    if(def.cumulative){this.diagnostics.push(technoName+": cumulative innate effect "+ref+" unsupported");continue;}
                    if(seen.has(id)){this.diagnostics.push(technoName+": duplicate innate effect "+ref+" unsupported");slots=[];break;}
                    seen.add(id);slots.push({...def,duration:at(overrides,i,0)||def.duration,initial:at(initial,i,0),delay:at(delays,i,0),recreation:at(recreate,i,-1)});
                }
            }
            this.cache.set(technoName,slots);
        }
        // Only buildings with the engine's actual online service are
        // qualified. Native IsPowerOnline on other building configurations
        // cannot be inferred from an absent PoweredTrait.
        const unsupportedPowerHost=host?.isBuilding?.()===true&&!host.poweredTrait&&this.hasPoweredDefinitions;
        const report=()=>{
            if(!this.unsupportedPowerLogged.has(technoName)){
                this.unsupportedPowerLogged.add(technoName);
                this.diagnostics.push(technoName+": powered named effects require a building online service");
            }
        };
        const qualified=unsupportedPowerHost?slots.filter(s=>!s.powered):slots;
        if(qualified.length!==slots.length)report();
        return qualified.length||this.warheads.size||unsupportedPowerHost?new InnateEffectTrait(qualified,this.definitions,
            this.allowedDurations,this.removable,this.warheads,this.blockedCumulative.get(technoName),unsupportedPowerHost,report):undefined;
    }
}
export class InnateEffectTrait {
    readonly deterministicStateKey="phobos-innate-effect-v1";
    private times:Timer[];
    private slots:Slot[];
    private readonly innateCount:number;
    constructor(slots:readonly Slot[],private readonly definitions?:ReadonlyMap<string,Definition>,
        private readonly allowedDurations?:ReadonlyMap<string,Set<number>>,private readonly removable?:ReadonlySet<string>,private readonly warheads?:ReadonlyMap<string,ExternalRule>,
        private readonly blockedCumulative?:ReadonlySet<string>,private readonly unsupportedPowerHost=false,
        private readonly reportUnsupportedPower?:()=>void){
        this.slots=[...slots];this.innateCount=slots.length;
        this.times=slots.map(s=>({name:s.name,duration:s.duration,initial:s.initial,delay:0,refresh:false,
            initialized:s.initial<=0,removed:false,...(s.powered?{online:true}:{})}));
    }
    private active(t:Timer):boolean{return !t.removed&&t.initial<=0&&t.delay===0&&t.initialized&&!t.refresh&&t.online!==false;}
    private blockedPower(name:string):boolean{return this.unsupportedPowerHost&&this.definitions?.get(name.toLowerCase())?.powered===true;}
    isBlockedForWeapon(name:string):boolean{
        if(this.blockedPower(name)){this.reportUnsupportedPower?.();return true;}
        return this.blockedCumulative?.has(name)??false;
    }
    countForWeapon(name:string,ignore:boolean,firer:EffectSubject,warhead:string):number{
        return this.times.filter((t,i)=>t.name===name&&this.active(t)&&
            !(ignore&&this.slots[i].source===warhead&&liveInvoker(this.slots[i].invoker)===firer)).length;
    }
    applyWarhead(rule:ExternalRule,protection:EffectProtection,invoker?:EffectInvoker|null):void{
        const currentInvoker=liveInvoker(invoker);
        const refresh=(i:number,override:number)=>{const t=this.times[i];t.duration=override||this.slots[i].duration;t.lastOverride=t.duration;};
        const add=(def:Definition,override:number)=>{
            const duration=override||def.duration;if(duration===0)return;
            this.slots.push({...def,duration,initial:0,delay:-1,...(def.cumulative?{source:rule.source,invoker:currentInvoker}:{})});
            this.times.push({name:def.name,duration,initial:0,delay:0,refresh:false,initialized:true,removed:false,...(def.powered?{online:true}:{})});
        };
        for(const {def,override} of rule.attach){
            if(this.isBlockedForWeapon(def.name)||(protection==="iron"&&!def.iron)||(protection==="force"&&!def.force))continue;
            const matches=this.times.flatMap((t,i)=>t.name===def.name&&!t.removed?[i]:[]);
            if(!def.cumulative){if(matches.length)refresh(matches[0],override);else add(def,override);continue;}
            // Native cap enforcement is conditional on a matching source, not
            // an absolute global ceiling. A new source can exceed the nominal cap.
            const same=matches.filter(i=>!rule.sameSourceOnly||(this.slots[i].source===rule.source&&
                liveInvoker(this.slots[i].invoker)===currentInvoker));
            if(same.length&&def.maxCount>=0&&matches.length>=def.maxCount){
                if(rule.refreshAll){for(const i of same)refresh(i,override);}
                else {
                    const best=same.reduce((a,b)=>this.times[b].duration<this.times[a].duration?b:a);
                    refresh(best,override);
                }
                continue;
            }
            if(rule.refreshAll&&rule.refreshOnAttach)for(const i of same)refresh(i,override);
            add(def,override);
        }
        // Native detonation applies, removes explicit types, then gathers
        // matching groups from the remaining live attachment list. Removal
        // is not gated by penetration; only creation/refresh checks it.
        const remove=(def:Definition,min:number,max:number)=>{
            if(this.isBlockedForWeapon(def.name))return;
            if(def.cumulative&&min>0&&this.times.filter(t=>t.name===def.name&&this.active(t)).length<min)return;
            let removed=0;
            for(let i=0;i<this.times.length;i++){
                const t=this.times[i];if(t.name!==def.name||t.removed)continue;
                if(max>0&&removed>=max)break;
                if(i>=this.innateCount){this.slots.splice(i,1);this.times.splice(i,1);i--;}
                else {const s=this.slots[i];t.duration=0;
                    if((s.recreation??-1)>=0)t.delay=s.recreation!;
                    else {t.removed=true;t.detached=true;}}
                removed++;if(!def.cumulative)break;
            }
        };
        for(const {def,min,max} of rule.remove)remove(def,min,max);
        // DetachByGroups snapshots one type entry per matching attachment,
        // including repeated types. Do not deduplicate or iterate group IDs.
        // DetachTypes restarts the count-list index for this second pass.
        const grouped=this.slots.filter((s,i)=>!this.times[i].removed&&s.groups.some(g=>rule.removeGroups.includes(g)));
        for(const [i,def] of grouped.entries())remove(def,at(rule.removeMins,i,-1),at(rule.removeMaxs,i,-1));
    }
    /** Mirrors both passes in the pinned CalculateArmorMultipliers hook. */
    adjustArmor(damage:number,warhead:string):number {
        if(!Number.isFinite(damage))return damage;
        let scale=1,restricted=false,any=false;
        for(let i=0;i<this.slots.length;i++){
            const s=this.slots[i];if(s.armor===1||!this.active(this.times[i]))continue;
            any=true;if(s.allow.length||s.deny.length)restricted=true;else scale*=s.armor;
        }
        if(!any)return damage;
        if(restricted){
            const id=warhead.toLowerCase();
            for(let i=0;i<this.slots.length;i++){
                const s=this.slots[i];
                if(this.active(this.times[i])&&!s.deny.includes(id)&&(!s.allow.length||s.allow.includes(id)))scale*=s.armor;
            }
        }
        const result=Math.trunc(Math.trunc(damage)/scale);
        // Static conversion of out-of-int-range doubles is not portable;
        // do not turn a malformed multiplier into an infinite hit.
        return integer(result)?result:damage;
    }
    getFirepower():number{
        let n=1;for(const [i,t] of this.times.entries())if(this.active(t))n*=this.slots[i].firepower;
        return n;
    }
    [NotifyTick.onTick](unit:any):void{
        // Preserve source identity through temporary limbo, but release a
        // destroyed invoker from indefinite recipient stacks on the next tick.
        for(const s of this.slots)if(s.cumulative&&s.invoker&&!liveInvoker(s.invoker))s.invoker=null;
        if(!this.times.length||!unit.isSpawned||unit.isDestroyed||unit.warpedOutTrait?.isActive?.())return;
        for(const [i,t] of this.times.entries()){
            if(t.removed)continue;const s=this.slots[i];
            if(t.duration===0&&s.delay<0){t.removed=true;continue;}
            if(t.initial>0){t.initial--;continue;}
            if(!t.initialized&&t.initial===0)t.initialized=true;
            if(t.delay>0){if(--t.delay===0)t.refresh=true;continue;}
            if(t.refresh){t.duration=s.duration;delete t.lastOverride;t.refresh=false;continue;}
            if(t.duration>0)t.duration--;
            if(t.duration===0){
                if(s.delay<0)t.removed=true;
                else if(s.delay>0)t.delay=s.delay;
                else {t.duration=s.duration;delete t.lastOverride;}
                continue;
            }
            // Pinned OnlineCheck is after decrement and all early-return
            // delay/expiry/refresh branches. Offline never pauses these timers.
            if(s.powered)t.online=effectOnline(unit);
        }
        for(let i=this.times.length-1;i>=this.innateCount;i--)if(this.times[i].removed){this.slots.splice(i,1);this.times.splice(i,1);}
    }
    captureState(){return {version:1,times:this.times.map(t=>{const {online,...phase}=t;return online===undefined?phase:{...phase,online};}),...(this.slots.length>this.innateCount?{external:this.slots.slice(this.innateCount).map(s=>({
        name:s.name,original:s.duration,...(s.cumulative?{source:s.source,invoker:liveInvoker(s.invoker)?.id??null}:{})}))}:{})};}
    restoreState(p:any,context?:{resolveObjectById?:(id:number)=>EffectInvoker|undefined}):void{
        if(p?.version!==1||!Array.isArray(p.times)||(p.external!==undefined&&!Array.isArray(p.external)))throw Error("Invalid Phobos effect checkpoint");
        const slots=this.slots.slice(0,this.innateCount),seen=new Set<string>();for(const e of p.external??[]){
            const def=typeof e?.name==="string"?this.definitions?.get(e.name.toLowerCase()):undefined;
            if(!def||def.name!==e.name||this.blockedCumulative?.has(def.name)||this.blockedPower(def.name)||(!def.cumulative&&seen.has(e.name))||
                !integer(e.original)||e.original===0||!this.allowedDurations?.get(e.name)?.has(e.original))throw Error("Invalid external Phobos effect identity");
            const slot:Slot={...def,duration:e.original,initial:0,delay:-1};
            if(def.cumulative){
                if(typeof e.source!=="string"||!this.warheads?.get(e.source)?.attach.some(a=>a.def===def&&(a.override||def.duration)===e.original))
                    throw Error("Invalid cumulative Phobos effect source");
                const invoker=e.invoker===null?null:Number.isSafeInteger(e.invoker)&&e.invoker>=0?context?.resolveObjectById?.(e.invoker):undefined;
                if(e.invoker!==null&&(!liveInvoker(invoker)||invoker?.id!==e.invoker||invoker?.isTechno?.()!==true))
                    throw Error("Unresolved cumulative Phobos effect invoker");
                slot.source=e.source;slot.invoker=invoker??null;
            }else if(e.source!==undefined||e.invoker!==undefined)throw Error("Unexpected noncumulative Phobos effect source");
            seen.add(e.name);slots.push(slot);
        }
        if(p.times.length!==slots.length)throw Error("Invalid Phobos effect count");
        const next=p.times.map((t:any,i:number)=>{
            if(!t||t.name!==slots[i].name||![t.duration,t.initial,t.delay].every(integer)||t.delay<0||
                ![t.refresh,t.initialized,t.removed].every(x=>typeof x==="boolean"))throw Error("Invalid Phobos innate effect phase");
            const s=slots[i],base=t.lastOverride??s.duration;
            if(s.powered?typeof t.online!=="boolean":t.online!==undefined)throw Error("Invalid Phobos powered effect phase");
            if((t.lastOverride!==undefined&&(!integer(t.lastOverride)||(t.lastOverride!==s.duration&&!this.allowedDurations?.get(t.name)?.has(t.lastOverride))))||(t.detached!==undefined&&t.detached!==true)||
                (t.detached&&(!t.removed||i>=this.innateCount||!this.removable?.has(t.name)))||(i<this.innateCount&&seen.has(t.name)&&!t.removed))throw Error("Invalid external Phobos effect phase");
            if((i>=this.innateCount&&t.removed)||(!t.removed&&(base<0?(t.duration!==base&&!(i<this.innateCount&&t.duration===0&&(s.recreation??-1)>=0)):(t.duration<0||t.duration>base))) ||
                (s.initial<=0?t.initial!==s.initial:(t.initial<0||t.initial>s.initial)) ||
                t.delay>Math.max(0,s.delay,s.recreation??-1) || (t.delay>0&&(t.refresh||t.duration!==0)) ||
                (t.refresh&&(t.delay!==0||t.duration!==0)) || (t.removed&&((s.delay>=0&&!t.detached)||t.duration!==0)) ||
                (t.initial>0&&t.initialized)) throw Error("Impossible Phobos innate effect phase");
            return {name:t.name,duration:t.duration,initial:t.initial,delay:t.delay,refresh:t.refresh,initialized:t.initialized,removed:t.removed,...(t.detached?{detached:true}:{}),...(t.lastOverride!==undefined?{lastOverride:t.lastOverride}:{}),...(s.powered?{online:t.online}:{})};
        });this.times=next;this.slots=slots;
    }
    getHash():number{if(!this.times.length)return 0;let h=0;for(const t of this.times){for(const char of t.name)h=(Math.imul(h,31)+char.charCodeAt(0))|0;
        if(t.detached)h=(Math.imul(h,31)+7)|0;if(t.lastOverride!==undefined)h=(Math.imul(h,31)+t.lastOverride)|0;
        if(t.online!==undefined)h=(Math.imul(h,31)+(t.online?1:0))|0;
        for(const x of [t.duration,t.initial,t.delay,+t.refresh,+t.initialized,+t.removed])h=(Math.imul(h,31)+x)|0;}for(let i=this.innateCount;i<this.slots.length;i++){
        const s=this.slots[i];h=(Math.imul(h,31)+s.duration)|0;
        if(s.cumulative){for(const char of s.source!)h=(Math.imul(h,31)+char.charCodeAt(0))|0;
            h=(Math.imul(h,31)+(liveInvoker(s.invoker)?.id??-1))|0;}}
        return h;}
}
