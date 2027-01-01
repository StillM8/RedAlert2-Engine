import { expect,test } from 'bun:test';
import { mkdtemp,writeFile,rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';
import { readNativeIdentities } from '../../network/cncnet/CnCNetNativeIdentities';
import { readNativeEvents } from '../../network/cncnet/CnCNetNativeEvents';
import { yrRecording } from '../../../scripts/fixtures/yr-recording';

// Authored independently of the parser from the pinned packed Windows
// writer declarations. No native binaries, real names, art, or game assets.
const u32=(n:number)=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b;};
const chunk=(tag:string,body:Buffer)=>Buffer.concat([Buffer.from(tag,'ascii'),u32(body.length),body]);
const typeEntry=(id:string,display:string,flags=0)=>{
    const fixed=Buffer.alloc(51),name=Buffer.from(display,'utf16le');
    fixed.write(id,0,'ascii');if(id)fixed.write('PRIVATE-CAMEO',24,'ascii');fixed.writeUInt16LE(name.length/2,49);
    return Buffer.concat([fixed,name,u32(id?900:0),u32(flags)]);
};
const list=(rtti:number,entries:Buffer[])=>Buffer.concat([u32(rtti),u32(entries.length),...entries]);
const typeBody=(lists=[list(7,[typeEntry('PLANT','Authored hidden label'),typeEntry('',''),typeEntry('YARD','Dock',1)]),list(16,[typeEntry('SCOUT','Scout')]),list(40,[typeEntry('SCOUT','Vehicle')]),list(3,[])])=>Buffer.concat([u32(lists.length),...lists]);
const houseRecord=(index:number,name:string,country:string,flags:number)=>{
    const b=Buffer.alloc(282);
    b.writeInt32LE(index,0);b.write(name,4,'utf16le');b.write(country,46,'ascii');
    b.writeInt32LE(5,70);b.writeInt32LE(2,74);b.writeUInt32LE(4,78);b.writeUInt32LE(flags,82);
    // Different-length count arrays verify navigation to the next fixed record.
    return Buffer.concat([b,u32(18),u32(2),u32(66),u32(7),...Array.from({length:17},()=>u32(0))]);
};
const houseBody=(rows=[houseRecord(2,'Synthetic Name A','COUNTRY1',0x90),houseRecord(5,'Synthetic Name B','COUNTRY2',0x10)])=>Buffer.concat([u32(rows.length),...rows]);
const moduleName=Buffer.from('PRIVATE-MODULE','utf16le'),moduleHeader=Buffer.alloc(14);
moduleHeader.writeUInt16LE(moduleName.length/2,12);
const stats=(types=typeBody(),houses=houseBody(),extras:Buffer[]=[chunk('GAME',Buffer.alloc(20)),chunk('MODS',Buffer.concat([u32(1),moduleHeader,moduleName]))])=>Buffer.concat([chunk('TYPE',types),chunk('HOUS',houses),...extras]);
function recording(raw=stats(),checkpoint=false){
    const base=yrRecording('[Settings]\nName=Private Setup Label\n',Buffer.from('[Map]\n'),{frames:0,tail:deflateRawSync(Uint8Array.of(3,0,0,0,0,0))});
    // Written checkpoint range is tested, but its contents must not be read.
    const archive=checkpoint?Buffer.from('opaque checkpoint bytes'):Buffer.alloc(0);
    if(checkpoint){base.writeBigUInt64LE(BigInt(base.length),1060);base.writeUInt32LE(archive.length,1068);}
    const compressed=deflateRawSync(raw);
    base.writeBigUInt64LE(BigInt(base.length+archive.length),1072);base.writeUInt32LE(compressed.length,1080);base.writeUInt32LE(raw.length,1092);
    return Buffer.concat([base,archive,compressed]);
}

test('actual CLI exposes independent recorded native heap and house indexes, opt-in local names only',async()=>{
    const dir=await mkdtemp(join(tmpdir(),'native-id-'));
    try{
        const file=join(dir,'fixture.yrrp'),cli=fileURLToPath(new URL('../../../scripts/qualify-cncnet-replay.ts',import.meta.url));
        await writeFile(file,recording());
        const run=async (...args:string[])=>{
            const p=Bun.spawn([process.execPath,cli,...args],{stdout:'pipe',stderr:'pipe'});
            return Promise.all([p.exited,new Response(p.stdout).text(),new Response(p.stderr).text()]);
        };
        const [status,out,error]=await run('native-identities',file);
        if(status!==0)console.log('CNC-YRRP-IDENTITIES-RED',status,error);
        expect(status).toBe(0);
        const result=JSON.parse(out);
        expect(result.types).toEqual([
            {nativeRtti:7,nativeHeap:0,id:'PLANT'}, {nativeRtti:7,nativeHeap:1,id:null}, {nativeRtti:7,nativeHeap:2,id:'YARD'},
            {nativeRtti:16,nativeHeap:0,id:'SCOUT'}, {nativeRtti:40,nativeHeap:0,id:'SCOUT'},
        ]);
        expect(result.houses).toEqual([{nativeHouse:2,country:'COUNTRY1',flags:144},{nativeHouse:5,country:'COUNTRY2',flags:16}]);
        expect(result.scope).toContain('not project bindings');expect(result.typePhase).toContain('first sample');expect(result.housePhase).toContain('late');
        expect(out).not.toContain('Synthetic Name');expect(out).not.toContain('PRIVATE-CAMEO');expect(out).not.toContain('Authored hidden label');
        expect(out).not.toContain('Private Setup Label');expect(out).not.toContain('PRIVATE-MODULE');
        const [names,withNames]=await run('native-identities',file,'--include-house-names');
        expect(names).toBe(0);expect(JSON.parse(withNames).houses.map((h:any)=>[h.nativeHouse,h.name])).toEqual([[2,'Synthetic Name A'],[5,'Synthetic Name B']]);
        expect((await run('native-events',file))[0]).toBe(0);
        // Unknown identity tags cannot produce partial positive output. The
        // pre-existing event preview still treats the trailer as opaque.
        await writeFile(file,recording(stats(typeBody(),houseBody(),[chunk('JUNK',u32(0))])));
        const wrong=await run('native-identities',file);
        expect(wrong[0]).toBe(2);expect(wrong[1]).toBe('');expect(wrong[2]).toContain('Unknown or duplicate');
        expect((await run('native-events',file))[0]).toBe(0);
    }finally{await rm(dir,{recursive:true,force:true});}
},15000);

const blob=(b:Buffer)=>new Blob([Uint8Array.from(b)]);
test('bounded identity projection reads header and statistics only, including a skipped checkpoint archive',async()=>{
    const data=recording(stats(),true),file=blob(data),reads:[number,number][]=[];
    const result=await readNativeIdentities({size:file.size,slice(start,end){reads.push([start,end]);return file.slice(start,end);}});
    if(result.kind!=='identity-statistics')throw Error('Expected v1');
    expect(result.houses.map(h=>h.nativeHouse)).toEqual([2,5]);
    expect(result.types.map(x=>[x.nativeRtti,x.nativeHeap,x.id])).toContainEqual([7,2,'YARD']);
    const at=Number(data.readBigUInt64LE(1072));
    expect(reads).toEqual([[0,12],[0,1096],[at,data.length]]);
    const eventPreview=await readNativeEvents(file);
    expect(eventPreview.kind).toBe('timeline');
    const version=Buffer.from(data);version.writeUInt32LE(2,4);
    expect(await readNativeIdentities(blob(version))).toEqual({kind:'unknown-version',version:2});
});

test('malformed, bounded or incomplete trailer evidence is refused rather than emitting a partial mapping',async()=>{
    const valid=recording();
    const field=(at:number,n:number)=>{const b=Buffer.from(valid);b.writeUInt32LE(n,at);return b;};
    const offset=(at:number,n:number)=>{const b=Buffer.from(valid);b.writeBigUInt64LE(BigInt(n),at);return b;};
    const compressedTrim=Buffer.from(valid.subarray(0,-1));compressedTrim.writeUInt32LE(valid.readUInt32LE(1080)-1,1080);
    const checkpoint=recording(stats(),true);checkpoint.writeUInt32LE(checkpoint.readUInt32LE(1068)+1,1068);
    const invalid:[Buffer,string][]=[
        [yrRecording(),'No recorded'],[field(1056,0),'cleanly finished'],[offset(1072,1096),'trailer range'],
        [field(1080,0),'trailer range'],[field(1092,0),'trailer range'],[field(1092,8*1024*1024+1),'trailer range'],
        [field(1080,8*1024*1024+1),'trailer range'],[Buffer.concat([valid,Buffer.from('tail')]),'trailer range'],
        [offset(1072,valid.length+1),'trailer range'],[field(1092,valid.readUInt32LE(1092)+1),'DEFLATE'],
        [compressedTrim,'DEFLATE'],[checkpoint,'checkpoint and statistics'],[field(1068,5),'checkpoint and statistics'],
        [recording(stats(typeBody(),houseBody(),[chunk('TYPE',typeBody())])),'Unknown or duplicate'],
        [recording(stats(typeBody(),houseBody(),[chunk('HOUS',houseBody())])),'Unknown or duplicate'],
        [recording(stats(typeBody(),houseBody(),[chunk('JUNK',u32(0))])),'Unknown or duplicate'],
        [recording(chunk('TYPE',typeBody())),'Missing'],[recording(chunk('HOUS',houseBody())),'Missing'],
        [recording(Buffer.concat([stats(),Buffer.from('TYPE'),u32(2)])),'Unknown or duplicate'],
        [recording(Buffer.concat([stats(),Buffer.from('SEAL'),u32(100)])),'Truncated'],
        [recording(stats(typeBody(),houseBody(),[chunk('GAME',Buffer.alloc(19))])),'chunk length'],
        [recording(stats(typeBody(),houseBody(),[chunk('SEAL',u32(9))])),'seal chunk shape'],
        [recording(stats(typeBody(),houseBody(),[chunk('MODS',u32(1))])),'Truncated'],
        [recording(stats(typeBody(),houseBody(),[chunk('MODS',u32(4097))])),'module count'],
    ];
    for(const [bytes,error] of invalid)await expect(readNativeIdentities(blob(bytes))).rejects.toThrow(error);
});

test('strict type namespaces, duplicate and null identity entries, house bounds and nested array lengths',async()=>{
    const rest=[list(16,[]),list(40,[]),list(3,[])];
    const badSlot=typeEntry('','');badSlot.writeUInt32LE(1,badSlot.length-4);
    const nameLen=typeEntry('PLANT','');nameLen.writeUInt16LE(129,49);
    const nonAscii=typeEntry('PLANT','');nonAscii[0]=0xff;
    const badType:[Buffer,string][]=[
        [typeBody([list(7,[typeEntry('A','')]),...rest.slice(1)]),'four pinned'],
        [typeBody([list(8,[]),...rest]),'namespace'],[typeBody([list(16,[]),...rest]),'namespace'],
        [typeBody([Buffer.concat([u32(7),u32(4097)]),...rest]),'namespace or count'],
        [typeBody([list(7,[typeEntry('A',''),typeEntry('a','')]),...rest]),'Duplicate'],
        [typeBody([list(7,[badSlot]),...rest]),'empty slot'],[typeBody([list(7,[nonAscii]),...rest]),'identity token'],
        [typeBody([list(7,[nameLen]),...rest]),'display name'],[typeBody().subarray(0,-1),'Truncated'],
        [typeBody([list(7,[typeEntry('','')]),...rest]),'No usable'],
    ];
    for(const [bytes,error] of badType)await expect(readNativeIdentities(blob(recording(stats(bytes))))).rejects.toThrow(error);
    const h=houseRecord(7,'Name','COUNTRY',16),badCount=Buffer.from(h);badCount.writeUInt32LE(17,282);
    const badArray=Buffer.from(h);badArray.writeUInt32LE(4097,286);
    const badTerm=Buffer.from(h);badTerm.writeUInt16LE(65,44);
    const badUnicode=Buffer.from(h);badUnicode.writeUInt16LE(0xd800,4);
    const badHouse:[Buffer,string][]=[
        [houseBody([]),'house identity count'],[u32(33),'house identity count'],
        [houseBody([houseRecord(7,'A','C',16),houseRecord(7,'B','C',16)]),'duplicate'],
        [houseBody([houseRecord(-1,'A','C',16)]),'house identity'],[houseBody([houseRecord(32,'A','C',16)]),'house identity'],
        [houseBody([houseRecord(5,'A','C',256)]),'house identity'],[houseBody([houseRecord(5,'A','',16)]),'house identity'],
        [houseBody([badCount]),'array count'],[houseBody([badArray]),'Oversized'],[houseBody([badTerm]),'termination'],
        [houseBody([badUnicode]),'encoded data'],[houseBody().subarray(0,-1),'Truncated'],
    ];
    for(const [bytes,error] of badHouse)await expect(readNativeIdentities(blob(recording(stats(typeBody(),bytes))))).rejects.toThrow(error);
    const unicode=await readNativeIdentities(blob(recording(stats(typeBody(),houseBody([houseRecord(31,'名 α','C',16)])))),true);
    if(unicode.kind!=='identity-statistics')throw Error('Expected v1');
    expect(unicode.houses).toEqual([{nativeHouse:31,country:'C',flags:16,name:'名 α'}]);
});
