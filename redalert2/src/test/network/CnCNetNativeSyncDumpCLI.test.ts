import { expect, test } from 'bun:test';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { authoredSyncDump } from './fixtures/native-sync-dump';

const cli = fileURLToPath(new URL('../../../scripts/qualify-cncnet-replay.ts', import.meta.url));
async function call(args:string[]) {
    const child=Bun.spawn([process.execPath, cli,...args],{stdout:'pipe',stderr:'pipe'});
    const [stdout,stderr,exitCode]=await Promise.all([
        new Response(child.stdout).text(),new Response(child.stderr).text(),child.exited,
    ]);
    return {stdout,stderr,exitCode};
}
test('local sync text CLI redacts values/identifiers and pair cannot qualify without witness',async()=>{
    const dir=await mkdtemp(join(tmpdir(),'native-sync-fixture-'));
    try{
        const a=join(dir,'fixture-a.txt'),b=join(dir,'fixture-b.txt');
        await writeFile(a,authoredSyncDump());
        await writeFile(b,authoredSyncDump({ringDelta:1,frame:32,seed:19}));
        const inspect=await call(['native-sync-dump',a]);
        expect(inspect.exitCode).toBe(0);
        const summary=JSON.parse(inspect.stdout);
        expect(summary.indexedCrcValues).toBe(256);
        expect(summary.descriptorOccurrences).toBe(2);
        expect(summary.unavailable).toContain('verified-match-map-phase');
        const compare=await call(['native-sync-dump-compare',a,b]);
        expect(compare.exitCode).toBe(1);
        const result=JSON.parse(compare.stdout);
        expect(result.kind).toBe('incomparable');
        expect(result.structural.indexedDiagnosticCrcs.different).toBe(256);
        expect(result.structural.declaredFrameMatches).toBe(false);
        for(const receipt of [inspect,compare]){
            expect(receipt.stderr).toBe('');
            for(const token of [dir,'synthetic-private-house','private-label','fixture-release','authored-build','SYNTH-A','01234567'])
                expect(receipt.stdout).not.toContain(token);
        }
        await writeFile(b,authoredSyncDump().replace(/^CRC\[255\].*\n/m,''));
        const invalid=await call(['native-sync-dump',b]);
        expect(invalid.exitCode).toBe(2);
        expect(invalid.stderr).toContain('256 unique indexed');
        expect(invalid.stderr).not.toContain(dir);
        const missing=await call(['native-sync-dump',join(dir,'absent.txt')]);
        expect(missing.exitCode).toBe(2);
        expect(missing.stderr).not.toContain(dir);
    }finally{await rm(dir,{recursive:true,force:true});}
},30_000);
