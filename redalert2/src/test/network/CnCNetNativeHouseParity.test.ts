import { expect, test } from 'bun:test';
import { readFile, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';
import { nativeHouseSampleBytes } from '../../../scripts/fixtures/yr-events';
import { yrRecording, generatedMap, withRecordedPackage } from '../../../scripts/fixtures/yr-recording';
import { readNativeRecording } from '../../network/cncnet/CnCNetNativeReplay';
import { readNativeEvents } from '../../network/cncnet/CnCNetNativeEvents';
import { compareNativeHouseObservations, MP_PHASE, nativeSamplePhase, type HouseCandidate } from '../../network/cncnet/CnCNetNativeHouseParity';
import { bindNativeTargets, encodeBoundTarget } from '../../network/cncnet/CnCNetNativeTargetPlan';
import { createQualifiedWorld } from '../helpers/DeterministicRestoreHarness';
import { SellObjectActionFactory } from '../../game/action/factories/SellObjectActionFactory';
import { SellTrait } from '../../game/trait/SellTrait';
import { BuildStatus } from '../../game/gameobject/Building';

const fixtureIni = new URL('./fixtures/cncnet-host.ini', import.meta.url);
const asBlob = (b: Uint8Array) => new Blob([Uint8Array.from(b)]);
async function recording(raw = nativeHouseSampleBytes, frames = 60, clean = true) {
    return yrRecording(withRecordedPackage(await readFile(fixtureIni, 'utf8')), generatedMap, {
        frames, clean, tail: deflateRawSync(raw),
    });
}
async function ref() {
    const source = asBlob(await recording());
    const setup = await readNativeRecording(source);
    const timeline = await readNativeEvents(source, undefined, 'house-samples');
    if (setup.kind !== 'setup' || timeline.kind !== 'timeline') throw new Error('Unexpected format');
    return { source, setup, timeline };
}
async function fixtureCandidate(): Promise<HouseCandidate> {
    const { setup, timeline } = await ref();
    const plan = bindNativeTargets(setup, timeline, {
        format: 'ra2-native-targets-1',
        package: 'YR Synthetic 1.2', map: 'West Relay Fixture', seed: 104,
        houses: [{ stock: 3, engine: 1 }], objects: [{ stock: 66051, engine: 2 }],
    });
    const { game, actors, players } = createQualifiedWorld({
        seed: 104, playerNames: ['First','Second'], objectCount: 2,
    });
    players[0].credits = 8000; players[1].credits = 10000;
    const target = actors[1];
    target.isBuilding = () => true;
    target.isTechno = () => true;
    target.rules = { cost: 400 };
    target.purchaseValue = 400;
    target.buildStatus = BuildStatus.Ready;
    target.warpedOutTrait = { isActive: () => false };
    game.sellTrait = new SellTrait(game, { refundPercent: .5 });
    game.getConstructionWorker = () => ({
        unplace(obj: any, done: () => void) {
            game.getWorld().removeObject(obj);
            obj.owner.removeOwnedObject(obj);
            done();
        },
    }) as any;
    const samples: HouseCandidate['samples'] = [];
    // Explicit offline fixture phases: observe each checkpoint before applying that
    // frame's orders. Actual stock sampling is after LogicClass::AI; this fixture's
    // Game.update advances logic and no other actions alter credits between checkpoints.
    for (let frame = 0; frame <= 60; frame++) {
        expect(game.currentTick).toBe(frame);
        if (frame % 60 === 0) {
            for (let enginePlayer = 0; enginePlayer < 2; enginePlayer++) {
                const player = game.getPlayer(enginePlayer);
                samples.push({frame, enginePlayer, credits: player.credits, defeated: player.defeated});
            }
        }
        for (const o of plan.orders.filter(o => o.scheduledFrame === frame && o.capturedFrame === frame)) {
            const cmd = encodeBoundTarget(o);
            const action = new SellObjectActionFactory(game).create();
            action.player = game.getPlayer(cmd.player);
            action.unserialize(cmd.bytes);
            action.process();
        }
        if (frame < 60) game.update();
    }
    expect(game.getWorld().hasObjectId(2)).toBe(false);
    expect(game.getWorld().hasObjectId(1)).toBe(true);
    return {
        format: 'ra2-native-house-observations-1', phase: MP_PHASE, package: 'YR Synthetic 1.2',
        map: 'West Relay Fixture', build: 'local actual project game (authored fixture)', seed: 104,
        houses: [{stock: 3, engine: 1}, {stock: 2, engine: 0}],
        samples,
    };
}
test('real upstream writer includes before-order native sample values and actual engine refund agrees at frame 60', async () => {
    const { setup, timeline } = await ref();
    expect(nativeSamplePhase(setup)).toBe(MP_PHASE);
    expect(timeline.houseSampleCount).toBe(4);
    expect(timeline.houseSamples?.map(s => [s.frame,s.house,s.values.credits,s.values.buildings,s.values.flags])).toEqual([
        [0,3,10000,1,144],[0,2,8000,0,16],[60,3,10200,0,144],[60,2,8000,0,16],
    ]);
    const candidate = await fixtureCandidate();
    expect(compareNativeHouseObservations(setup,timeline,candidate)).toEqual({compared:4,firstDifference:undefined});
    candidate.samples[3].credits = 10199;
    expect(compareNativeHouseObservations(setup,timeline,candidate)).toMatchObject({
        compared:3, firstDifference:{kind:'state',frame:60,house:3,enginePlayer:1,field:'credits',recorded:10200,candidate:10199},
    });
    candidate.samples.pop();
    expect(compareNativeHouseObservations(setup,timeline,candidate)).toMatchObject({
        compared:3, firstDifference:{kind:'coverage',frame:60,house:3,enginePlayer:1},
    });
});
test('sample comparison refuses missing map/setup phase, clipping and duplicate identities', async () => {
    const { setup, timeline } = await ref(), c = await fixtureCandidate();
    expect(() => compareNativeHouseObservations({...setup,launch:undefined},timeline,c)).toThrow('phase');
    expect(() => compareNativeHouseObservations({...setup,frames:120},timeline,c)).toThrow('60-frame');
    expect(() => compareNativeHouseObservations(setup,{...timeline,houseSamples:timeline.houseSamples?.slice(0,3)},c)).toThrow('complete');
    expect(() => compareNativeHouseObservations(setup,timeline,{...c,houses:[...c.houses,c.houses[0]]})).toThrow('duplicate');
    expect(() => compareNativeHouseObservations(setup,timeline,{...c,samples:[...c.samples,c.samples[0]]})).toThrow('Duplicate');
    const malformed = Buffer.from(nativeHouseSampleBytes);
    // The first block is a tag 6 with length 169, count 2; corrupt count to 33.
    const signature = Buffer.from([6,0xa9,1,2,3,0,0,0]);
    const at = malformed.indexOf(signature);
    expect(at).toBeGreaterThan(0);
    malformed[at+3] = 33;
    await expect(readNativeEvents(asBlob(await recording(malformed)), undefined, 'house-samples')).rejects.toThrow('house sample size');
});
test('actual CLI exports native sample and reports first divergence, refuses different generated map', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'native-house-'));
    try {
        const paths = ['ref.yrrp','candidate.json','spawnmap.ini'].map(n=>join(dir,n));
        const c = await fixtureCandidate();
        await Promise.all([writeFile(paths[0], await recording()),writeFile(paths[1],JSON.stringify(c)),writeFile(paths[2],generatedMap)]);
        const cli = fileURLToPath(new URL('../../../scripts/qualify-cncnet-replay.ts',import.meta.url));
        async function run(args:string[]) {
            const p = Bun.spawn([process.execPath,cli,...args],{stdout:'pipe',stderr:'pipe'});
            return Promise.all([p.exited,new Response(p.stdout).text(),new Response(p.stderr).text()]);
        }
        const [code,out] = await run(['native-house-samples',paths[0]]);
        expect(code).toBe(0);
        expect(JSON.parse(out).samples).toHaveLength(4);
        const [same,sameOut] = await run(['native-house-compare',...paths]);
        expect(same).toBe(0);
        expect(JSON.parse(sameOut).compared).toBe(4);
        c.samples[3].credits = 10100;
        await writeFile(paths[1],JSON.stringify(c));
        const [diff,diffOut] = await run(['native-house-compare',...paths]);
        expect(diff).toBe(1);
        expect(JSON.parse(diffOut).firstDifference.frame).toBe(60);
        await writeFile(paths[2],'different');
        const [bad,partial,error] = await run(['native-house-compare',...paths]);
        expect(bad).toBe(2); expect(partial).toBe(''); expect(error).toContain('Generated map differs');
    } finally { await rm(dir,{recursive:true,force:true}); }
});


// The pinned writer stamps CleanShutdown and its last *written frame*, not
// the last 60-frame sample. Independently append one literal ordinary frame
// to the existing authored fixture (whose last written frame is 60).
function authoredTailAt(frame: 119 | 120) {
    expect(nativeHouseSampleBytes.at(-1)).toBe(0);
    const frameHeader=(frame-60)*2+1;
    // Both deltas fit one byte. CRC 0x5678, zero events, no blocks, end.
    return Buffer.from([...nativeHouseSampleBytes.subarray(0,-1),frameHeader,0x78,0x56,0,0,0]);
}
async function houseEvidence(raw: Buffer, frames: number, clean=true) {
    const source=asBlob(await recording(raw,frames,clean));
    const setup=await readNativeRecording(source),timeline=await readNativeEvents(source,undefined,'house-samples');
    if(setup.kind!=='setup'||timeline.kind!=='timeline')throw Error('Expected authored v1');
    return {setup,timeline};
}
test('house comparison requires exact clean final written frame while retaining sparse ordinary frame coverage',async()=>{
    const candidate=await fixtureCandidate();
    const genuine=await houseEvidence(authoredTailAt(119),119);
    expect([genuine.timeline.firstFrame,genuine.timeline.lastFrame,genuine.setup.frames]).toEqual([0,119,119]);
    expect(genuine.timeline.houseSamples?.map(row=>row.frame)).toEqual([0,0,60,60]);
    expect(compareNativeHouseObservations(genuine.setup,genuine.timeline,candidate)).toEqual({compared:4,firstDifference:undefined});
    for(const [bytes,headerLast,streamLast] of [
        [nativeHouseSampleBytes,61,60],[nativeHouseSampleBytes,119,60],[authoredTailAt(119),60,119],
    ] as const) {
        const evidence=await houseEvidence(bytes,headerLast);
        expect(evidence.setup.closedCleanly).toBe(true);
        expect(evidence.timeline.clean).toBe(true);
        expect(evidence.timeline.lastFrame).toBe(streamLast);
        expect(evidence.timeline.houseSampleCount).toBe(4);
        // No actual sample mismatch at frame0/60; old code incorrectly
        // returns matching observations despite contradictory clean tail.
        expect(()=>compareNativeHouseObservations(evidence.setup,evidence.timeline,candidate)).toThrow('final written frame');
    }
    const missingSample=await houseEvidence(authoredTailAt(120),120);
    expect(()=>compareNativeHouseObservations(missingSample.setup,missingSample.timeline,candidate)).toThrow('60-frame');
    const incomplete=await houseEvidence(nativeHouseSampleBytes,119,false);
    expect(()=>compareNativeHouseObservations(incomplete.setup,incomplete.timeline,candidate)).toThrow('cleanly');
    await expect(houseEvidence(nativeHouseSampleBytes.subarray(0,-1),119)).rejects.toThrow('Truncated');
    const validLast=await houseEvidence(nativeHouseSampleBytes,60);
    expect(()=>compareNativeHouseObservations({...validLast.setup,frames:0x80000000},{...validLast.timeline,lastFrame:0x80000000},candidate)).toThrow('final written frame');
});
test('actual house CLI refuses claimed clean tail contradicting the decoded stream; genuine sparse tail still compares',async()=>{
    const dir=await mkdtemp(join(tmpdir(),'native-house-tail-'));
    try{
        const paths=['ref.yrrp','candidate.json','spawnmap.ini'].map(n=>join(dir,n));
        const candidate=await fixtureCandidate();
        await Promise.all([writeFile(paths[0],await recording(authoredTailAt(119),119)),writeFile(paths[1],JSON.stringify(candidate)),writeFile(paths[2],generatedMap)]);
        const cli=fileURLToPath(new URL('../../../scripts/qualify-cncnet-replay.ts',import.meta.url));
        async function run(args: string[]){
            const p=Bun.spawn([process.execPath,cli,...args],{stdout:'pipe',stderr:'pipe'});
            return Promise.all([p.exited,new Response(p.stdout).text(),new Response(p.stderr).text()]);
        }
        const [match,out]=await run(['native-house-compare',...paths]);
        expect(match).toBe(0);expect(JSON.parse(out).compared).toBe(4);
        // Same two observed frames and complete samples, but the actual
        // stream ends at 60 while its clean header asserts frame119.
        await writeFile(paths[0],await recording(nativeHouseSampleBytes,119));
        const [sampleStatus,sampleOut]=await run(['native-house-samples',paths[0]]);
        expect(sampleStatus).toBe(0);expect(JSON.parse(sampleOut).samples).toHaveLength(4); // viewer is not parity
        const [bad,partial,error]=await run(['native-house-compare',...paths]);
        if(bad===0)console.log("CNC-HOUSE-TAIL-RED: header last=119, stream last=60, old CLI says",partial.trim());
        expect(bad).toBe(2);expect(partial).toBe('');expect(error).toContain('final written frame');
        await writeFile(paths[0],await recording(nativeHouseSampleBytes.subarray(0,-1),119));
        const [malformed,malformedOut,malformedError]=await run(['native-house-compare',...paths]);
        expect(malformed).toBe(2);expect(malformedOut).toBe('');expect(malformedError).toContain('Truncated');
    }finally{await rm(dir,{recursive:true,force:true});}
},20000);
