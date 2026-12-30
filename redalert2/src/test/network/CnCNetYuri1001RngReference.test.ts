import { expect, test } from 'bun:test';
import {
    createYuri1001RngReference,
    drawYuri1001Range,
    drawYuri1001Raw,
    MAX_YURI1001_RANGE_ATTEMPTS,
    YURI1001_RNG_PROFILE,
    yuri1001SeedBitsFromSigned,
    type Yuri1001RngState,
} from '../../network/cncnet/CnCNetYuri1001RngReference';

// Independent mathematical BigInt oracle with explicit 32-bit modular lanes.
// The literal vectors below were computed separately before these tests;
// neither this oracle nor those vectors are captured native observations.
const U32 = (n: bigint) => BigInt.asUintN(32, n);
const S32 = (n: bigint) => BigInt.asIntN(32, n);
const PUBLISHED_ROUND_FACTS = [
    [0xbaa96887n, 0x4b0f3b58n], [0x1e17d32cn, 0xe874f0c3n],
    [0x03bcdc3cn, 0x6955c5a6n], [0x0f33d1b2n, 0x55a7ca46n],
] as const;
function seedWordOracle(seed: bigint, ordinal: bigint) {
    let limbs: readonly [bigint, bigint] = [S32(seed), S32(ordinal)];
    for (const [first, second] of PUBLISHED_ROUND_FACTS) {
        const t = S32(limbs[1] ^ first);
        const lower = U32(t) % 65536n;
        const upper = t >> 16n;
        const sum = S32(lower ** 2n - upper ** 2n - 1n);
        const signedSwapBits = S32((sum >> 16n) | (sum * 65536n));
        const right = S32(limbs[0] ^ S32((signedSwapBits ^ second) + lower * upper));
        limbs = [limbs[1], right];
    }
    return Number(U32(limbs[1]));
}
const authored = (mixed: Partial<Yuri1001RngState> = {}): Yuri1001RngState => ({
    ...YURI1001_RNG_PROFILE,
    basis: 'supplied-table-lock-witness',
    seedBits: 0,
    next1: 0,
    next2: 103,
    locked: false,
    words: Array(250).fill(0),
    ...mixed,
});
function table(entries: ReadonlyArray<readonly [number, number]>) {
    const words = Array<number>(250).fill(0);
    for (const [i,v] of entries) words[i] = v;
    return words;
}

test('all 250 constructor words match separate BigInt modular arithmetic and pinned literal seed vectors', () => {
    const indexes = [0,1,2,103,104,147,249];
    const vectors = [
        [0x00000000,
            [0xad2eaa18,0x667051bb,0xbeb8385d,0xe468c6eb,0x0c5b04ed,0x3b0b726e,0xd72e1536],
            [0x49466cf3,0x6a2b5556,0x9089e025,0x9cefdb3b,0x06c7fb77]],
        [0x00000001,
            [0xf45fe0a3,0x7ed75a0c,0xa700c8ce,0x8ce88e76,0x598a2ea2,0x25a3ce25,0x6f621e19],
            [0x78b76ed5,0x275d74ae,0xda63b931,0xacebbad2,0xe74254d1]],
        [0xffffffff,
            [0xd2ec7d7c,0x51fdbbce,0x5e389c78,0x2b5c2340,0xb90ff38f,0x53fb2dc2,0xe19c64d7],
            [0xf9b05e3c,0xe8f24841,0x66815a3f,0x3b17004b,0x40f2b4d8]],
        [0x12345678,
            [0xa69a029a,0xa0e49567,0xd08ab78e,0x4edfe4a3,0x0f090faa,0x60336ee5,0xb6f075b3],
            [0xe845e639,0xafed9acd,0xeb78b7cc,0xad9583e1,0xe416b6f4]],
        [0x80000000,
            [0x0f0b2d83,0x903379e4,0x16a48576,0xa9d0a657,0xa0d9d984,0x7c7f4eb1,0x46f61aaa],
            [0xa6db8bd4,0x30eaa060,0xd1807508,0x1964aa7e,0xa7c4e28b]],
    ] as const;
    for (const [seed, selected, literalDraws] of vectors) {
        const initial = createYuri1001RngReference(YURI1001_RNG_PROFILE, seed);
        const expected = Array.from({length: 250}, (_, i) => seedWordOracle(BigInt(seed), BigInt(i)));
        expect(initial.words).toEqual(expected);
        expect(indexes.map(i => initial.words[i])).toEqual(selected);
        expect(initial).toMatchObject({basis:'seeded-reference',seedBits:seed,next1:0,next2:103,locked:false});
        let state = initial;
        const produced: number[] = [];
        for (const literal of literalDraws) {
            const result = drawYuri1001Raw(state);
            produced.push(result.bits);
            const expectedBits = Number(U32(BigInt(expected[state.next1]) ^ BigInt(expected[state.next2])));
            expected[state.next1] = expectedBits;
            expect(result.bits).toBe(expectedBits);
            expect(result.value).toBe(Number(S32(BigInt(literal))));
            expect(result.state.words).toEqual(expected);
            expect(result.stateAdvances).toBe(1);
            state = result.state;
        }
        expect(produced).toEqual(literalDraws);
        expect([state.next1,state.next2]).toEqual([5,108]);
        expect([initial.next1,initial.next2]).toEqual([0,103]);
        expect(Object.isFrozen(initial.words)).toBe(true);
    }
});

test('explicit table witness: signed result, asymmetric cursor wrap, unchanged other words and lock', () => {
    const initial = authored({
        next1:249, next2:102,
        words:table([[249,0x80000000],[102,1],[0,0xffffffff],[103,0x7fffffff],[200,99]]),
    });
    const before = [...initial.words];
    const a = drawYuri1001Raw(initial);
    expect(a).toMatchObject({bits:0x80000001,value:-2147483647,drawRequests:1,stateAdvances:1});
    expect([a.state.next1,a.state.next2]).toEqual([0,103]);
    expect(a.state.words).toEqual(table([[249,0x80000001],[102,1],[0,0xffffffff],[103,0x7fffffff],[200,99]]));
    const b = drawYuri1001Raw(a.state);
    expect(b).toMatchObject({bits:0x80000000,value:-2147483648});
    expect([b.state.next1,b.state.next2]).toEqual([1,104]);
    expect(b.state.words).toEqual(table([[249,0x80000001],[102,1],[0,0x80000000],[103,0x7fffffff],[200,99]]));
    expect(initial.words).toEqual(before);
    expect(b.state.words).not.toBe(initial.words);
    const otherWrap = drawYuri1001Raw(authored({
        next1:146,next2:249,words:table([[146,0x12],[249,0x34]]),
    }));
    expect(otherWrap.bits).toBe(0x26);
    expect([otherWrap.state.next1,otherWrap.state.next2]).toEqual([147,0]);
    const sameCursor = drawYuri1001Raw(authored({next1:5,next2:5,words:table([[5,0xaabbccdd]])}));
    expect(sameCursor.bits).toBe(0);
    expect(sameCursor.state.words[5]).toBe(0);
    expect([sameCursor.state.next1,sameCursor.state.next2]).toEqual([6,6]);
    const locked = {...initial,locked:true};
    const stopped = drawYuri1001Raw(locked);
    expect(stopped).toMatchObject({bits:0,value:0,drawRequests:1,stateAdvances:0});
    expect(stopped.state).toEqual(locked);
});

test('range is inclusive masked rejection with actual consumed state; reversed/negative/equal/locked controls', () => {
    const initial = authored({
        words:table([[0,6],[103,1],[1,0x80000002],[104,1]]),
    });
    const before = [...initial.words];
    // 6 xor 1 -> 7 (outside width 4); high-bit word xor 1 -> low three bits 3.
    const expectedState = {...initial,next1:2,next2:105,words:table([[0,7],[103,1],[1,0x80000003],[104,1]])};
    const result = drawYuri1001Range(initial,10,14);
    expect(result).toEqual({
        kind:'offline-source-reference',value:13,bits:13,drawRequests:2,stateAdvances:2,
        rejectedDraws:1,lastRawBits:0x80000003,state:expectedState,
    });
    expect(drawYuri1001Range(initial,14,10)).toEqual(result);
    const negative = drawYuri1001Range(initial,-6,-2);
    expect(negative).toMatchObject({value:-3,bits:0xfffffffd,drawRequests:2,rejectedDraws:1,state:expectedState});
    expect(initial.words).toEqual(before);
    expect(drawYuri1001Range(initial,-2147483648,-2147483648)).toEqual({
        kind:'offline-source-reference',value:-2147483648,bits:0x80000000,
        drawRequests:0,stateAdvances:0,rejectedDraws:0,state:initial,
    });
    const upper = drawYuri1001Range(authored({words:table([[0,3]])}),10,13);
    expect(upper).toMatchObject({value:13,drawRequests:1,rejectedDraws:0,lastRawBits:3});
    const largestSupported = drawYuri1001Range(
        authored({words:table([[0,0x7ffffffe]])}),-1,0x7ffffffd,
    );
    expect(largestSupported).toMatchObject({value:0x7ffffffd,drawRequests:1,stateAdvances:1});
    const locked = {...initial,locked:true};
    expect(drawYuri1001Range(locked,6,-5)).toEqual({
        kind:'offline-source-reference',value:-5,bits:0xfffffffb,drawRequests:1,
        stateAdvances:0,rejectedDraws:0,lastRawBits:0,state:locked,
    });
});

test('strict pin, explicit lock, whole bounded state/seed and transactional range limits', () => {
    const state = authored({words:table([[0,6],[103,1],[1,0x80000002],[104,1]])});
    for (const [signed,bits] of [[-2147483648,0x80000000],[-1,0xffffffff],[0,0],[2147483647,0x7fffffff]])
        expect(yuri1001SeedBitsFromSigned(signed)).toBe(bits);
    for (const value of [-2147483649,2147483648,0.5,'1',null])
        expect(() => yuri1001SeedBitsFromSigned(value)).toThrow();
    for (const value of [-1,0x100000000,0.5,NaN,'1',undefined])
        expect(() => createYuri1001RngReference(YURI1001_RNG_PROFILE,value)).toThrow();
    for (const overrides of [
        {format:'unknown'},{sourceCommit:'other'},{targetBuild:'CnCNet-guess'},{targetMd5:'other'},
        {basis:'native-proof'},{seedBits:-1},{seedBits:0x100000000},{next1:250},{next2:-1},
        {next1:0.5},{locked:undefined},{locked:0},{locked:'false'},
        {words:[]},{words:Array(249).fill(0)},{words:Array(251).fill(0)},
        {words:Array(250)},{words:table([[12,-1]])},{words:table([[12,0x100000000]])},
        {words:table([[12,NaN]])},{words:new Uint32Array(250)},
    ]) expect(() => drawYuri1001Raw({...state,...overrides})).toThrow();
    expect(() => createYuri1001RngReference({...YURI1001_RNG_PROFILE, targetMd5:'unknown'},0)).toThrow();
    for (const [a,b] of [[-0x80000000,0x7fffffff],[-1,0x7ffffffe],[0,0x80000000],[0.5,1],['0',1]])
        expect(() => drawYuri1001Range(state,a,b)).toThrow();
    for (const budget of [0,MAX_YURI1001_RANGE_ATTEMPTS+1,NaN,'1'])
        expect(() => drawYuri1001Range(state,10,14,budget)).toThrow();
    const before = JSON.stringify(state);
    expect(() => drawYuri1001Range(state,10,14,1)).toThrow('bounded rejection budget');
    expect(JSON.stringify(state)).toEqual(before);
    expect(drawYuri1001Range(state,10,14,2).value).toBe(13);
});
