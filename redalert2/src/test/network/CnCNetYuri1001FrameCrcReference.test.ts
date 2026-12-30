import { expect, test } from 'bun:test';
import {
    foldYuri1001ObservedFrameCrc,
    MAX_YURI1001_CRC_WORDS,
    YURI1001_FRAME_CRC_PROFILE,
    type Yuri1001FrameCrcObservation,
} from '../../network/cncnet/CnCNetYuri1001FrameCrcReference';

function empty() {
    return {infantry:[],units:[],buildings:[],houseMapClear:[],displayLayers:[],logicObjects:[]};
}
const vector = (): Yuri1001FrameCrcObservation => ({
    profile:YURI1001_FRAME_CRC_PROFILE,
    basis:'authored-vector',
    frame:12,
    contributions:{
        infantry:[0x80000000],units:[2],buildings:[0xffffffff],houseMapClear:[1,0],
        displayLayers:[7],logicObjects:[3],
    },
    foldedScenarioDrawBits:0x80000000,
});

test('independent literal arithmetic and group order; actual full 32-bit folded word, not replay low bits', () => {
    const a = vector();
    const before = JSON.stringify(a);
    const result = foldYuri1001ObservedFrameCrc(a);
    expect(result).toEqual({
        kind:'offline-source-reference',frame:12,phase:'native-multiplayer-post-logic-pre-orders',
        crcBits:0x800000d2, foldedWordCount:8, foldedScenarioDrawBits:0x80000000,
        groupEnds:[
            {group:'infantry',words:1,crcBits:0x80000000},
            {group:'units',words:1,crcBits:3},
            {group:'buildings',words:1,crcBits:5},
            {group:'houseMapClear',words:2,crcBits:22},
            {group:'displayLayers',words:1,crcBits:51},
            {group:'logicObjects',words:1,crcBits:105},
        ],
    });
    expect(JSON.stringify(a)).toBe(before);
    expect(foldYuri1001ObservedFrameCrc(a)).toEqual(result);
    expect(foldYuri1001ObservedFrameCrc({
        ...a,contributions:{...empty()},foldedScenarioDrawBits:0xffffffff,
    })).toMatchObject({crcBits:0xffffffff,foldedWordCount:1});
    const changed = foldYuri1001ObservedFrameCrc({
        ...a,contributions:{...a.contributions,units:[0xffffffff],buildings:[2]},
    });
    expect(changed.crcBits).not.toBe(result.crcBits);
    expect(foldYuri1001ObservedFrameCrc({...a,foldedScenarioDrawBits:0}).crcBits).toBe(210);
});

test('independent modular BigInt overflow/carry vector includes only the supplied folded draw', () => {
    const input: Yuri1001FrameCrcObservation = {
        ...vector(),contributions:{
            infantry:[0xffffffff,0xffffffff,0x12345678],units:[0x80000001,0x7fffffff],
            buildings:[0xaaaaaaaa,0x7b],houseMapClear:[0,1,1],
            displayLayers:[0x87654321,0xaaaaaaaa],logicObjects:[0x00010203,0xfedcba98],
        },foldedScenarioDrawBits:0x0badc0de,
    };
    // Explicit ordering, separate arithmetic: double the previous modulo 2^32
    // word then add its previous high bit and the new word.
    const c=input.contributions;
    const words=[...c.infantry,...c.units,...c.buildings,...c.houseMapClear,
        ...c.displayLayers,...c.logicObjects,input.foldedScenarioDrawBits];
    let witness=0n;
    for (const w of words) witness=BigInt.asUintN(32,2n*witness+(witness>=0x80000000n?1n:0n)+BigInt(w));
    const actual=foldYuri1001ObservedFrameCrc(input);
    expect(actual.crcBits).toBe(Number(witness));
    expect(actual.foldedWordCount).toBe(words.length);
    // There is deliberately no output RNG state or implicit Fill_Sync_State draw.
    expect('rngState' in actual).toBe(false);
});

test('explicit exact phase, word/draw witness, all ordered groups and bounded raw32 inputs only', () => {
    const a=vector();
    const {logicObjects:unused,...missing}=a.contributions;
    for (const row of [
        null, {}, { ...a,basis:'native-parity-proven' },
        { ...a,profile:{...a.profile,sourceCommit:'unverified'} },
        { ...a,profile:{...a.profile,targetBuild:'patched-CnCNet-guess'} },
        { ...a,profile:{...a.profile,phase:'singleplayer-post-orders'} },
        { ...a,profile:{...a.profile,wordBoundary:'project-FNV'} },
        { ...a,profile:{...a.profile,drawBoundary:'sync-diagnostic-second-draw'} },
        { ...a,frame:-1 },{ ...a,frame:0x80000000 },{ ...a,frame:3.5 },
        { ...a,foldedScenarioDrawBits:undefined },{ ...a,foldedScenarioDrawBits:-1 },
        { ...a,foldedScenarioDrawBits:0x100000000 },{ ...a,foldedScenarioDrawBits:'12' },
        { ...a,contributions:missing },{ ...a,contributions:{...a.contributions,aircraft:[1]} },
        { ...a,contributions:{...a.contributions,houseMapClear:[2]} },
        { ...a,contributions:{...a.contributions,logicObjects:[NaN]} },
        { ...a,contributions:{...a.contributions,logicObjects:[-1]} },
        { ...a,contributions:{...a.contributions,displayLayers:[0x100000000]} },
        { ...a,contributions:{...a.contributions,displayLayers:[1.5]} },
        { ...a,contributions:{...a.contributions,infantry:Array(1)} },
        { ...a,contributions:{...empty(),infantry:Array(MAX_YURI1001_CRC_WORDS).fill(0)} },
    ]) expect(() => foldYuri1001ObservedFrameCrc(row)).toThrow();
});
