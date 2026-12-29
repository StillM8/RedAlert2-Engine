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
async function recording(raw = nativeHouseSampleBytes) {
    return yrRecording(withRecordedPackage(await readFile(fixtureIni, 'utf8')), generatedMap, {
        frames: 60, tail: deflateRawSync(raw),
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
