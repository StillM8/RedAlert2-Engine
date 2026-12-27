/** Offline comparison of the values already present in two YRRP v1 recordings.
 * These are only the 16-bit recorded game checksums, not a parity hash
 * for the project, an authenticity check, or a native simulation. */
import { compareNativeSetups,type NativeSetup } from './CnCNetNativeReplay';
import { MAX_FRAME_HASH_SAMPLES,type NativeTimeline } from './CnCNetNativeEvents';
import { nativeSamplePhase,MP_PHASE } from './CnCNetNativeHouseParity';

export interface NativeFrameHashComparison {
    kind:'match'|'different'|'inconclusive';
    compared:number;
    sharedEnd?:number;
    firstUnobservedFrame?:number;
    firstDifference?:{frame:number;first:number;second:number};
    reason?:string;
}
/** Validate that the two observations have the same declared initial state and
 * comparable native sampling phase. Nothing here attempts to authenticate them. */
export function requireComparableNativeHashSetups(a:NativeSetup,b:NativeSetup) {
    if(!a.closedCleanly||!b.closedCleanly)
        throw Error('Choose two cleanly finished native recordings for state-checksum comparison.');
    if(nativeSamplePhase(a)!==MP_PHASE||nativeSamplePhase(b)!==MP_PHASE)
        throw Error('Multiplayer pre-order sample phase is not established in both recordings.');
    const setup=compareNativeSetups(a,b);
    if(setup.different.length||setup.unchecked.length)
        throw Error('Recorded setups differ or are incomplete; no state-checksum comparison: '+
            [...setup.different,...setup.unchecked].join(', ')+'.');
}
const bounded=(v:any,max:number)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
function completeSamples(s:NativeSetup,t:NativeTimeline) {
    const rows=t.stateHashSamples;
    if(!t.clean||!Array.isArray(rows)||rows.length!==t.stateSamples||rows.length>MAX_FRAME_HASH_SAMPLES||
        !bounded(s.frames,0x7fffffff))return false;
    // An entirely empty clean frame stream is not evidence, even if the
    // writer stamped frame zero. It will be reported as inconclusive.
    if(!bounded(t.lastFrame,0x7fffffff)||t.lastFrame!==s.frames)return false;
    let previous=-1;
    for(const row of rows) {
        if(!row||!bounded(row.frame,t.lastFrame!)||row.frame<=previous||!bounded(row.crc,0xffff))return false;
        previous=row.frame;
    }
    return true;
}
/** Compare actual frame numbers, not array offsets or the number of orders.
 * Compare the whole shared interval only if sampled from frame 0 through its
 * end in both recordings. Differing capture end times alone are normal.
 * A partial interval may still give a real observed difference. */
export function compareNativeFrameHashes(a:NativeSetup,ta:NativeTimeline,b:NativeSetup,tb:NativeTimeline):NativeFrameHashComparison {
    requireComparableNativeHashSetups(a,b);
    if(!completeSamples(a,ta)||!completeSamples(b,tb))
        return {kind:'inconclusive',compared:0,reason:'missing, invalid or inconsistent frame/checksum coverage'};
    const sharedEnd=Math.min(ta.lastFrame!,tb.lastFrame!);
    const first=ta.stateHashSamples!,second=tb.stateHashSamples!;
    let i=0,j=0,compared=0,next=0,firstUnobservedFrame:number|undefined;
    let firstDifference:NativeFrameHashComparison['firstDifference'];
    while(i<first.length&&j<second.length) {
        const x=first[i],y=second[j];
        if(x.frame>sharedEnd||y.frame>sharedEnd)break;
        if(x.frame<y.frame){i++;continue;}
        if(y.frame<x.frame){j++;continue;}
        if(x.frame!==next)firstUnobservedFrame??=next;
        next=x.frame+1;
        if(x.crc!==y.crc)firstDifference??={frame:x.frame,first:x.crc,second:y.crc};
        compared++;i++;j++;
    }
    if(next<=sharedEnd)firstUnobservedFrame??=next;
    return {kind:firstDifference?'different':firstUnobservedFrame!==undefined||!compared?'inconclusive':'match',
        sharedEnd,compared,firstUnobservedFrame,firstDifference};
}
const hex=(n:number)=>'0x'+n.toString(16).padStart(4,'0');
export function describeNativeFrameHashComparison(result:NativeFrameHashComparison):string {
    const where=result.sharedEnd!==undefined?' through shared frame '+result.sharedEnd:'';
    const coverage=result.firstUnobservedFrame!==undefined
        ?' First frame without both checksums: '+result.firstUnobservedFrame+'.':'';
    const limit=' Recorded 16-bit values only; matching them is not proof of simulation parity or authenticity.';
    if(result.firstDifference) {
        const d=result.firstDifference;
        return 'First recorded state-checksum difference at frame '+d.frame+': '+hex(d.first)+' vs '+hex(d.second)+
            '. Compared '+result.compared+' shared samples'+where+'.'+coverage+limit;
    }
    if(result.kind==='inconclusive')
        return 'State-checksum comparison inconclusive: '+(result.reason??'incomplete common frame coverage')+
            '. Compared '+result.compared+' shared samples'+where+'.'+coverage+limit;
    return 'Recorded state checksums agree for '+result.compared+' complete shared samples'+where+'.'+limit;
}
