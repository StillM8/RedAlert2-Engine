/** Read-only opt-in gate for owner-supplied, verified CnCNet default reference
 * INIs and owned retail source archive. Never runs a launcher, resolves an INI
 * path, writes a game file, or connects to a service. Only prints evidence. */
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { MixFile } from '../src/data/MixFile';
import { DataStream } from '../src/data/DataStream';
import { projectForcedSpawnSettings, projectSimpleMapCode, serializeMapProjection, installedLegacyTiming, readSimpleEffectiveIni } from '../src/network/cncnet/CnCNetEffectiveSetup';
import { compareCnCNetLaunches, inspectCnCNetLaunch, compareLocalGeneratedMaps, checkLocalOriginalMap } from '../src/network/cncnet/CnCNetLaunchCheck';
import assert from "node:assert/strict";
const expect = (v:unknown) => ({toBe:(x:unknown)=>assert.equal(v,x),toEqual:(x:unknown)=>assert.deepEqual(v,x),toBeUndefined:()=>assert.equal(v,undefined),toContain:(x:unknown)=>assert.ok(Array.isArray(v)&&v.includes(x)),not:{toContain:(x:unknown)=>assert.ok(Array.isArray(v)&&!v.includes(x))}});

const [referenceRoot, retailRoot, attestation] = process.argv.slice(2);
if (!referenceRoot || !retailRoot || attestation !== '--battle-and-global-files-absent-on-installed-source')
    throw new Error('Usage: bun scripts/qualify-cncnet-installed-reference.ts REFERENCE_DIRECTORY OWNED_RETAIL_DIRECTORY --battle-and-global-files-absent-on-installed-source');
async function bounded(path: string, max: number) {
    const s = await stat(path);
    if (!s.isFile() || s.size > max) throw new Error('Unexpected reference input size.');
    const bytes = await readFile(path);
    if (bytes.length !== s.size) throw new Error('Input changed while reading.');
    return bytes;
}
const sha = (value: Uint8Array, algorithm = 'sha256') => createHash(algorithm).update(value).digest('hex');
const manifest = JSON.parse((await bounded(join(referenceRoot,'reference-manifest.json'),128*1024)).toString());
const versionProof = JSON.parse((await bounded(join(referenceRoot,'client-version-proof.json'),16*1024)).toString());
if (versionProof.fileVersion !== '2.12.10.0' ||
    !String(versionProof.productVersion).includes('01c8f48e5842b98cc51dd5ab1d1cf3a11c2a598d') ||
    !manifest.installed_builds?.some((x:any) => x.filename === 'gamemd-spawn.exe' && x.fileVersion === '1.36-CnCNet-patch-326e828'))
    throw new Error('This qualification is scoped to the documented XNA and spawner builds.');
async function ref(name: string) {
    // Explicit fixed files chosen by the caller, not filenames obtained from a map.
    const entry = manifest.files?.find((x:any) => x.path === name);
    const b = await bounded(join(referenceRoot,name), 2*1024*1024);
    if (!entry || b.length !== entry.bytes || sha(b) !== entry.sha256)
        throw new Error('Reference input does not match manifest.');
    return new TextDecoder('utf-8',{fatal:true}).decode(b);
}
const [gameOptions,catalog,navalCode] = await Promise.all([
    ref('Resources/GameOptions.ini'), ref('INI/MPMaps.ini'), ref('INI/Map Code/Naval War.ini'),
]);
const archive = new MixFile(new DataStream(await bounded(join(retailRoot,'multimd.mix'),64*1024*1024)), {strictIndex:true});
const stock = archive.openFile('xmp21s2.map'), base = stock.readAsString(), original = stock.getBytes();
const originalDigest = sha(original,'sha1');
const mapId = "Maps\\Yuri's Revenge\\xmp21s2";
if (readSimpleEffectiveIni(catalog).get(mapId.toLowerCase())?.get('extraininame'))
    throw new Error('Installed map requires additional map code outside this gate.');
// Explicit authored UI input. Never claim this was written by the installed client.
const ui = '[Settings]\nBases=no\nProtocol=2\nFrameSendRate=9\nSuperweapons=yes\nGameMode=99';
const battle = projectForcedSpawnSettings({ui,gameOptions,catalog,mode:'Battle',mapId});
const naval = projectForcedSpawnSettings({ui,gameOptions,catalog,mode:'Naval War',mapId});
const value = (s:typeof battle,key:string) => s.settings.get(key)?.value;
// Independently stated numeric expectations observed in the manifested reference data.
expect(value(battle,'gamemode')).toBe('1');
expect(value(naval,'gamemode')).toBe('8');
expect(value(naval,'protocol')).toBe('0');
expect(value(naval,'framesendrate')).toBe('2');
expect(value(naval,'superweapons')?.toLowerCase()).toBe('false');
expect(value(naval,'bases')?.toLowerCase()).toBe('yes');
expect(battle.modeCodeName).toBe('Battle.ini');
expect(naval.modeCodeName).toBe('Naval War.ini');
const timing = installedLegacyTiming(naval.settings);
expect(timing).toEqual({configuredProtocol:0,internalProtocolVersion:2,frameSendRate:2,initialMaxAhead:12,timingRecalculated:true});
// Reference owner separately checked that Battle.ini + global overlay files were
// absent in the installed tree. We use empty layers only with explicit attestation.
// These are static projections, never original-launcher-produced spawnmap bytes.
const plain = projectSimpleMapCode(base, ['','','']);
const changed = projectSimpleMapCode(base, [navalCode,'','']);
expect(plain.get('apoc')?.get('techlevel')).toBeUndefined();
expect(changed.get('apoc')?.get('techlevel')).toBe('11');
expect(changed.get('map')?.get('size')).toBe(plain.get('map')?.get('size'));
const plainBytes = new TextEncoder().encode(serializeMapProjection(plain)), changedBytes = new TextEncoder().encode(serializeMapProjection(changed));
expect(await compareLocalGeneratedMaps(new Blob([plainBytes]),new Blob([changedBytes]))).toBe(false);
const launch = (mode:'Battle'|'Naval War', s:typeof battle, guest:boolean, withSourceHash:boolean) => {
    // Author local placeholder identities / loopback-only endpoints, not actual installed player info.
    const local = guest ? 'Gold' : 'Indigo', other = guest ? 'Indigo' : 'Gold';
    const settings = [...s.settings].filter(([key]) => !['name','uimapname','uigamemode'].includes(key))
        .map(([k,v])=>k+'='+v.value).join('\n');
    return '[Settings]\nName='+local+'\nScenario=spawnmap.ini\nUIGameMode='+mode+'\nUIMapName=Installed reference map\nPlayerCount=2\nSide='+(guest?'3':'1')+
        '\nMapID='+mapId+'\nIsSpectator=false\nColor='+(guest?'4':'1')+'\nAIPlayers=0\nSeed=104\nGameID=9701\nHost='+(!guest)+'\nPort='+(guest?'48011':'48010')+'\n'+settings+
        (withSourceHash?'\nMapSHA1='+originalDigest:'')+'\n[Tunnel]\nIp=127.0.0.1\nPort=51520\n[Other1]\nName='+other+'\nSide='+(guest?'1':'3')+'\nIsSpectator=false\nColor='+(guest?'1':'4')+'\nPort='+(guest?'48010':'48011');
};
const legacy = compareCnCNetLaunches(inspectCnCNetLaunch(launch('Battle',battle,false,false)),inspectCnCNetLaunch(launch('Battle',battle,true,false)));
expect(legacy.differences).toEqual([]);
expect(legacy.unchecked).toContain('original map digest');
const plainLaunch = inspectCnCNetLaunch(launch('Battle',battle,false,true));
expect(await checkLocalOriginalMap(plainLaunch, new File([Uint8Array.from(original)], 'xmp21s2.map'))).toBe(true);
const pair = compareCnCNetLaunches(plainLaunch,inspectCnCNetLaunch(launch('Naval War',naval,true,true)));
expect(pair.differences).toContain('game mode');
expect(pair.differences).toContain('launch option: gamemode');
expect(pair.differences).not.toContain('original map digest');
console.log(JSON.stringify({
    scope:'static installed-data expectation; not stock launch output or multiplayer proof',
    versions:{client:'2.12.10.0 (01c8f48)',spawner:'1.36 (326e828)'},
    source:{map:'xmp21s2.map (owned original retail archive; no separately confirmed CnCNet loose revision)',bytes:original.length,sha256:sha(original)},
    effective:{battleMode:value(battle,'gamemode'),navalMode:value(naval,'gamemode'),timing,battleApocTechLevel:plain.get('apoc')?.get('techlevel')??null,navalApocTechLevel:changed.get('apoc')?.get('techlevel'),battleProjectionHash:sha(plainBytes),navalProjectionHash:sha(changedBytes),generatedProjectionBytesDiffer:true},
    legacyUnchecked:legacy.unchecked,changedLaunchFields:pair.differences,
},null,2));
