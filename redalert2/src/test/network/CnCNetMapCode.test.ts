import { expect, test } from 'bun:test';
import { MapFile } from '../../data/MapFile';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { projectXnaMapCode, compareXnaMapObjects } from '../../network/cncnet/CnCNetEffectiveSetup';
import { baseMap, layers, expectedObjects, playProjectedMap } from '../helpers/CnCNetMapCodeScenario';
test('all five XNA remap groups reach real map import, actor placement and a player move', () => {
    expect(playProjectedMap()).toEqual({start:[20,22],end:[21,21],tick:90,replaced:4,removed:2,
        aircraft:0,terrains:0,preplaced:['Amber:DEPOT','Amber:MECHANIC','Blue:MECHANIC','Blue:VAN']});
});
test('remaps use ordinal object IDs, update full matched row, cascade, and precede ordinary layer rows', () => {
    const p=projectXnaMapCode('[Units]\n7=FOO,FOO,FOOTAG\n2=Blue,Foo,foo\n1=Red,Old,ZZ\n[Terrain]\n9=FOO',[
        '[ReplaceMapUnits]\nFOO=Temp\nTemp=$&\nOld=\n[Units]\n2=Late,FOO,FOO\n6=Late,Temp,Temp\n[ReplaceMapTerrain]\nfoo=WATER',
    ]);
    expect([...p.map.get('Units')!]).toEqual([['7','$&,$&,$&TAG'],['2','Late,FOO,FOO'],['1',''],['6','Late,Temp,Temp']]);
    expect(p.map.get('Terrain')?.get('9')).toBe('FOO');
    expect(p.map.has('ReplaceMapUnits')).toBe(false);
    expect(p.replaced).toBe(2); expect(p.removed).toBe(1);
    const literal=projectXnaMapCode('[Units]\n0=Blue,FOO,FOOtag\n1=Blue,Foo,FOOtag',
        ['[ReplaceMapUnits]\nFOO=Car']);
    expect(literal.map.get('Units')?.get('1')).toBe('Blue,Foo,FOOtag');
});
test('ordered material comparison rejects changed, omitted and reordered rows; ignores non-object map data by design',()=>{
    const p=projectXnaMapCode(baseMap(),layers);
    expect(compareXnaMapObjects(p.map,expectedObjects+'\n[Basic]\nName=Unrelated')).toEqual({compared:6,firstDifference:null});
    expect(compareXnaMapObjects(p.map,expectedObjects.replace('Blue,VAN','Blue,TANK')).firstDifference).toEqual({group:'Units',row:0});
    expect(compareXnaMapObjects(p.map,expectedObjects.replace('0=\n','')).firstDifference).toEqual({group:'Aircraft',row:0});
    const pair=projectXnaMapCode('[Units]\n3=x,A\n0=x,B',[]);
    expect(compareXnaMapObjects(pair.map,'[Units]\n0=x,B\n3=x,A').firstDifference).toEqual({group:'Units',row:0});
    expect(()=>projectXnaMapCode(baseMap(),['[GameModeIncludes]\nBattle=missing.ini'])).toThrow('not supported');
    expect(()=>projectXnaMapCode(baseMap(),['[INISystem]\nBasedOn=sub.ini'])).toThrow('Inherited');
});
test('real comparison CLI returns success, first difference or unsupported, never a partial success',async()=>{
    const root=await mkdtemp(join(tmpdir(),'ra2-map-remap-'));
    try {
        const inputs=[baseMap(),expectedObjects,...layers], paths=inputs.map((_,i)=>join(root,String(i)+'.ini'));
        await Promise.all(inputs.map((s,i)=>writeFile(paths[i],s)));
        async function run() {
            const p=Bun.spawn([process.execPath,new URL('../../../scripts/qualify-cncnet-replay.ts',import.meta.url).pathname,'map-code-compare',...paths],{stdout:'pipe',stderr:'pipe'});
            return {code:await p.exited,out:await new Response(p.stdout).text(),err:await new Response(p.stderr).text()};
        }
        const yes=await run(); expect(yes.code).toBe(0); expect(JSON.parse(yes.out)).toMatchObject({replaced:4,removed:2,compared:6,firstDifference:null});
        await writeFile(paths[1],expectedObjects.replace('Blue,VAN','Blue,TANK'));
        const no=await run(); expect(no.code).toBe(1); expect(JSON.parse(no.out).firstDifference).toEqual({group:'Units',row:0});
        await writeFile(paths[2],'[ReplaceMapUnknown]\nA=B');
        const bad=await run(); expect(bad.code).toBe(2); expect(bad.out).toBe(''); expect(bad.err).toContain('not supported');
    } finally { await rm(root,{recursive:true,force:true}); }
}, 15_000);
test('inconclusive and ambiguous inputs do not become a match', () => {
    expect(()=>compareXnaMapObjects(projectXnaMapCode('[Map]\nSize=1',[]).map,'[Map]\nSize=2')).toThrow('Neither map');
    expect(()=>projectXnaMapCode('[Units]\n0=x,A',['[units]\n0=x,B'])).toThrow('Noncanonical');
    expect(()=>projectXnaMapCode('[MyRules]\nFlag=1',['[MyRules]\nflag=2'])).toThrow('spelling');
    expect(()=>projectXnaMapCode('[MyRules]\nFlag=1',['[myrules]\nFlag=2'])).toThrow('spelling');
    expect(()=>projectXnaMapCode('[Terrain]\n1='+'A'.repeat(1024),['[ReplaceMapTerrain]\n'+'A'.repeat(1024)+'='+'B'.repeat(1024*1024+1)])).toThrow('too large');
});

test('direct generated map skips precisely removed entries, retaining defined aircraft and terrain', () => {
    const head = baseMap().split('[Aircraft]')[0];
    const map = new MapFile().fromString(head + '[Aircraft]\n0=\n1=Blue,ScoutPlane,256,21,22,0,Guard,None,0,0,0,0,0,0\n' +
        '[Terrain]\n21022=\n23024=TallPine');
    expect(map.aircrafts.map(o=>[o.owner,o.name,o.rx,o.ry])).toEqual([['Blue','ScoutPlane',21,22]]);
    expect(map.terrains.map(o=>[o.name,o.rx,o.ry])).toEqual([['TallPine',24,23]]);
});
